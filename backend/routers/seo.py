"""SEO surfaces: sitemap.xml, robots.txt, JSON-LD, and dynamic server-side OG meta injector."""

import html
import os
from urllib.parse import parse_qs, unquote, urlsplit

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, Response
from pymongo.errors import PyMongoError

from lib.db import db
from lib.publishing import public_page_projection
from lib.seo import STATIC_META, content_path, modified_date, organization_schema, render_metadata, social_image
from lib.settings import get_settings

router = APIRouter(tags=["seo"])

# Served by dedicated SPA routes, so never advertised under /p/{slug}.
SYSTEM_PAGE_SLUGS = frozenset({"home", "member", "activity", "news", "publications", "contact", "terms", "privacy"})

# Cached HTML template with mtime check
_CACHED_INDEX_HTML: str | None = None
_CACHED_INDEX_MTIME: float = 0.0
_CACHED_INDEX_PATH: str | None = None


def find_index_html_path() -> str | None:
    global _CACHED_INDEX_PATH  # noqa: PLW0603
    if _CACHED_INDEX_PATH and os.path.isfile(_CACHED_INDEX_PATH):
        return _CACHED_INDEX_PATH

    candidates = [
        os.environ.get("FRONTEND_INDEX_PATH", ""),
        "/opt/tnl/frontend/dist/index.html",
        "/var/www/tnl/index.html",
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist", "index.html")),
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "frontend", "dist", "index.html")),
    ]
    for c in candidates:
        if c and os.path.isfile(c):
            _CACHED_INDEX_PATH = c
            return c
    return None


def get_base_index_html() -> str:
    global _CACHED_INDEX_HTML, _CACHED_INDEX_MTIME  # noqa: PLW0603
    path = find_index_html_path()
    if not path:
        return "<!doctype html><html><head><title>TNL Laboratory</title></head><body><div id='root'></div></body></html>"

    try:
        mtime = os.path.getmtime(path)
        if _CACHED_INDEX_HTML is None or mtime != _CACHED_INDEX_MTIME:
            with open(path, "r", encoding="utf-8") as f:
                _CACHED_INDEX_HTML = f.read()
            _CACHED_INDEX_MTIME = mtime
        return _CACHED_INDEX_HTML
    except Exception:
        if _CACHED_INDEX_HTML:
            return _CACHED_INDEX_HTML
        return "<!doctype html><html><head><title>TNL Laboratory</title></head><body><div id='root'></div></body></html>"


def site_base() -> str:
    return (os.environ.get("PUBLIC_SITE_URL") or os.environ.get("APP_URL") or "https://labtnl.site").rstrip("/")


@router.head("/seo/render", include_in_schema=False)
@router.get("/seo/render", response_class=HTMLResponse)
async def render_ssr_shell(request: Request, path: str = Query("/", max_length=2048)) -> HTMLResponse:
    """Dynamic server-side Open Graph and meta tag injector for React SPA shell."""
    base = site_base()
    raw_html = get_base_index_html()

    # The proxy forwards the original escaped path and query before internal rewrites.
    original_uri = (request.headers.get("x-original-uri") or path)[:2048]
    requested = urlsplit("/" + original_uri.strip().lstrip("/"))
    clean_path = requested.path.rstrip("/") or "/"
    preview = "preview" in request.query_params or "preview" in parse_qs(requested.query, keep_blank_values=True)
    if clean_path.startswith("/p/"):
        alias_slug = clean_path[len("/p/"):].strip("/")
        if alias_slug in SYSTEM_PAGE_SLUGS:
            clean_path = "/" if alias_slug == "home" else f"/{alias_slug}"
    canonical_path = clean_path
    status_code = 200
    settings = {}
    locale = "id"
    admin_route = clean_path == "/admin" or clean_path.startswith("/admin/")
    noindex = preview or admin_route or clean_path.startswith("/verify/")

    title, desc = STATIC_META["/"][locale]
    image_url = f"{base}/assets/brand/tnl-logo-badge.png"
    og_type = "website"

    try:
        settings = await get_settings()
        locale = "en" if settings.get("language_default") == "en" else "id"
        title, desc = STATIC_META.get(clean_path, STATIC_META["/"])[locale]
        image_url = social_image((settings.get("seo") or {}).get("og_image_url"), base)
        suffix = "Laboratorium Jaringan Telekomunikasi ITS" if locale == "id" else "Telecommunication Network Laboratory ITS"
        extra_jsonld: dict | None = None
        def localized(doc, field):
            if locale == "id":
                return doc.get(field + "_id") or doc.get(field) or ""
            return doc.get(field) or doc.get(field + "_id") or ""

        if clean_path in ("/", ""):
            site_title = localized(settings, "site_title")
            if site_title:
                title = f"{site_title} — Institut Teknologi Sepuluh Nopember"
            seo_cfg = settings.get("seo") or {}
            default_desc = localized(seo_cfg, "default_description")
            if default_desc:
                desc = default_desc

        elif clean_path == "/open-house":
            ev = await db.events.find_one({"slug": "open-house-tnl", "status": "published"})
            if not ev:
                ev = await db.events.find_one({"status": "published", "type": {"$in": ["open_house", "recruitment"]}})
            if ev:
                event_title = localized(ev, "title")
                if event_title:
                    title = f"Pendaftaran {event_title} — {suffix}" if locale == "id" else f"{event_title} Registration — {suffix}"
                desc = localized(ev, "description") or desc
                if ev.get("cover_image"):
                    image_url = ev["cover_image"]
                elif ev.get("poster_urls") and len(ev["poster_urls"]) > 0:
                    image_url = ev["poster_urls"][0]
                if event_title:
                    extra_jsonld = {
                        "@context": "https://schema.org",
                        "@type": "Event",
                        "name": event_title,
                        "description": desc,
                        "url": base + canonical_path,
                        "image": social_image(image_url, base),
                        "organizer": organization_schema(settings, base, locale),
                        **({"startDate": ev["start_date"]} if ev.get("start_date") else {}),
                        **({"endDate": ev["end_date"]} if ev.get("end_date") else {}),
                        **({"location": {"@type": "Place", "name": localized(ev, "location")}} if localized(ev, "location") else {}),
                    }

        elif clean_path.startswith("/news/"):
            slug = unquote(clean_path[len("/news/"):])
            post = await db.posts.find_one({"slug": slug, "status": "published"})
            if post:
                overrides = post.get("seo") or {}
                news_suffix = "Kabar Lab TNL ITS" if locale == "id" else "TNL ITS News"
                title = overrides.get("title") or f"{localized(post, 'title')} — {news_suffix}"
                desc = overrides.get("description") or localized(post, "excerpt") or desc
                image_url = overrides.get("og_image_url") or post.get("cover_url") or image_url
                canonical_path = content_path("/news/", post.get("slug") or slug)
                og_type = "article"
                pub_date = modified_date(post.get("published_at") or post.get("created_at"))
                mod_date = modified_date(post.get("updated_at") or post.get("published_at"))
                extra_jsonld = {
                    "@context": "https://schema.org",
                    "@type": "NewsArticle",
                    "headline": localized(post, "title"),
                    "description": desc,
                    "url": base + canonical_path,
                    "image": social_image(image_url, base),
                    "publisher": organization_schema(settings, base, locale),
                    **({"datePublished": pub_date} if pub_date else {}),
                    **({"dateModified": mod_date} if mod_date else {}),
                    **({"author": {"@type": "Person", "name": post["author"]}} if post.get("author") else {}),
                }
            else:
                status_code = 404
                title = STATIC_META["/news"][locale][0]

        elif clean_path.startswith("/activity/events/") or clean_path.startswith("/announcement/"):
            if clean_path.startswith("/announcement/"):
                is_announcement = True
                slug = unquote(clean_path[len("/announcement/"):]).strip("/")
            else:
                raw_tail = clean_path[len("/activity/events/"):]
                is_announcement = raw_tail.endswith("/announcement")
                slug = unquote(raw_tail[:-len("/announcement")] if is_announcement else raw_tail).strip("/")
            ev = await db.events.find_one({"$or": [{"slug": slug}, {"id": slug}], "status": "published"})
            if ev:
                ev_title = localized(ev, "title")
                if is_announcement:
                    if not ev.get("announcement_enabled"):
                        status_code = 404
                        title = f"{ev_title} — {suffix}"
                        canonical_path = content_path("/activity/events/", ev.get("slug") or ev["id"])
                    else:
                        ann_title = localized(ev, "announcement_title") or ("Pengumuman Seleksi" if locale == "id" else "Selection Announcement")
                        title = f"{ann_title} — {ev_title} — {suffix}"
                        desc = localized(ev, "announcement_intro") or localized(ev, "description") or desc
                        canonical_path = f"{content_path('/activity/events/', ev.get('slug') or ev['id'])}/announcement"
                else:
                    title = f"{ev_title} — {suffix}"
                    desc = localized(ev, "description") or desc
                    canonical_path = content_path("/activity/events/", ev.get("slug") or ev["id"])
                if ev.get("cover_image"):
                    image_url = ev["cover_image"]
                elif ev.get("poster_urls"):
                    image_url = ev["poster_urls"][0]
                if ev_title and not is_announcement:
                    extra_jsonld = {
                        "@context": "https://schema.org",
                        "@type": "Event",
                        "name": ev_title,
                        "description": desc,
                        "url": base + canonical_path,
                        "image": social_image(image_url, base),
                        "organizer": organization_schema(settings, base, locale),
                        **({"startDate": ev["start_date"]} if ev.get("start_date") else {}),
                        **({"endDate": ev["end_date"]} if ev.get("end_date") else {}),
                        **({"location": {"@type": "Place", "name": localized(ev, "location")}} if localized(ev, "location") else {}),
                    }
            else:
                status_code = 404
                title = STATIC_META["/activity"][locale][0]

        elif clean_path in STATIC_META or clean_path.startswith("/verify/") or admin_route:
            if clean_path.startswith("/verify/"):
                title, desc = STATIC_META["/verify"][locale]

        else:
            page_slug = unquote(clean_path[3:]) if clean_path.startswith("/p/") else ""
            page = await db.pages.find_one({"slug": page_slug, "status": "published"}) if page_slug else None
            if page:
                page = public_page_projection(page)
                title = f"{localized(page, 'title')} — {suffix}"
                desc = localized(page, "meta_description") or desc
                canonical_path = content_path("/p/", page["slug"])
            else:
                status_code = 404
    except Exception:
        # A failed content lookup is temporary, not proof that the page is absent.
        status_code = 503

    if status_code == 404:
        title = "Halaman Tidak Ditemukan — TNL ITS" if locale == "id" else "Page Not Found — TNL ITS"
        desc = "Halaman yang Anda cari tidak tersedia." if locale == "id" else "The requested page is not available."
    elif status_code == 503:
        title = "TNL ITS — Sementara Tidak Tersedia" if locale == "id" else "TNL ITS — Temporarily Unavailable"
        desc = "Silakan coba lagi nanti." if locale == "id" else "Please try again later."
    noindex = noindex or status_code != 200
    robots_value = "noindex, nofollow, noarchive" if preview else "noindex, follow" if noindex else "index, follow"
    canonical_url = base + canonical_path
    rendered = render_metadata(
        raw_html, title=title, description=desc, image=social_image(image_url, base),
        canonical=canonical_url, og_type=og_type, robots=robots_value, locale=locale,
        organization=organization_schema(settings, base, locale) if status_code == 200 and not noindex else None,
        extra_jsonld=extra_jsonld if status_code == 200 and not noindex else None,
    )
    headers = {"Cache-Control": "no-cache, no-store, must-revalidate", "X-Robots-Tag": robots_value}
    if status_code == 503:
        headers["Retry-After"] = "60"
    return HTMLResponse(content=rendered, status_code=status_code, headers=headers)


@router.head("/sitemap.xml", include_in_schema=False)
@router.get("/sitemap.xml")
async def sitemap():
    base = site_base()
    urls: list[tuple[str, str | None]] = [
        ("/", None), ("/member", None), ("/activity", None), ("/open-house", None), ("/news", None),
        ("/contact", None), ("/publications", None), ("/verify", None), ("/terms", None), ("/privacy", None),
    ]
    try:
        for post in await db.posts.find({"status": "published"}, {"slug": 1, "published_at": 1, "updated_at": 1}).to_list(1000):
            if post.get("slug"):
                urls.append((content_path("/news/", post["slug"]),
                             modified_date(post.get("updated_at") or post.get("published_at"))))
        for ev in await db.events.find({"status": "published"}, {"slug": 1, "updated_at": 1}).to_list(1000):
            if ev.get("slug"):
                urls.append((content_path("/activity/events/", ev["slug"]), modified_date(ev.get("updated_at"))))
        # System pages are listed above under their own routes; only custom pages live at /p/{slug}.
        for page in await db.pages.find({"status": "published"}, {"slug": 1, "updated_at": 1}).to_list(200):
            slug = page.get("slug")
            if slug and slug not in SYSTEM_PAGE_SLUGS:
                urls.append((content_path("/p/", slug), modified_date(page.get("updated_at"))))
    except PyMongoError:
        raise HTTPException(
            status_code=503,
            detail="Database temporarily unavailable.",
            headers={"Retry-After": "60"},
        ) from None

    body = ['<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    seen: set[str] = set()
    for path, lastmod in urls:
        if path in seen:
            continue
        seen.add(path)
        body.append("  <url>")
        body.append(f"    <loc>{html.escape(base + path)}</loc>")
        if lastmod:
            body.append(f"    <lastmod>{lastmod}</lastmod>")
        body.append("  </url>")
    body.append("</urlset>")
    return Response(content="\n".join(body), media_type="application/xml",
                    headers={"Cache-Control": "public, max-age=600"})


@router.head("/robots.txt", include_in_schema=False)
@router.get("/robots.txt")
async def robots():
    base = site_base()
    try:
        s = await get_settings()
    except PyMongoError:
        raise HTTPException(
            status_code=503,
            detail="Database temporarily unavailable.",
            headers={"Retry-After": "60"},
        ) from None
    lines = ["User-agent: *"]
    if s.get("maintenance_mode"):
        lines.append("Disallow: /")
    else:
        lines += ["Disallow: /admin", "Disallow: /api/admin", "Allow: /"]
    lines.append(f"Sitemap: {base}/sitemap.xml")
    return Response(content="\n".join(lines) + "\n", media_type="text/plain")


@router.get("/jsonld")
async def jsonld(lang: str | None = None):
    """Organization + ItemList JSON-LD, injected by the frontend shell."""
    try:
        s = await get_settings()
    except PyMongoError:
        raise HTTPException(
            status_code=503,
            detail="Database temporarily unavailable.",
            headers={"Retry-After": "60"},
        ) from None
    loc = lang if lang in ("id", "en") else (s.get("language_default") or "id")
    return organization_schema(s, site_base(), locale=loc)
