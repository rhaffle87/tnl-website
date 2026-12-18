"""Indexing regressions using only the isolated test database and HTML fixture."""

import json
from html.parser import HTMLParser
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4
from xml.etree import ElementTree

import pytest

from routers import seo
from lib.seo import render_metadata


class Head(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.tags = []
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))

    def values(self, tag, key, value, attribute="content"):
        return [
            attrs.get(attribute)
            for name, attrs in self.tags
            if name == tag and attrs.get(key) == value
        ]


@pytest.fixture
def seo_template(monkeypatch):
    monkeypatch.setattr(
        seo,
        "get_base_index_html",
        lambda: """<!doctype html><html lang="id"><head>
      <title>Old title</title><meta content="Old description" name="description">
      <meta name="description" content="Duplicate"><link href="https://old.invalid/" rel="canonical">
      <meta content="Old title" property="og:title"><meta name="robots" content="index,follow">
      <script type="module" src="/assets/index-test.js"></script>
      </head><body><div id="root"></div></body></html>""",
    )
    monkeypatch.setenv("PUBLIC_SITE_URL", "https://labtnl.site")


@pytest.fixture
async def seo_records(mock_db):
    suffix = uuid4().hex
    post = {
        "id": "seo-post-" + suffix,
        "slug": "seo-post-" + suffix,
        "status": "published",
        "title": "Public article",
        "excerpt": "Public excerpt",
        "published_at": "2026-12-01T10:00:00Z",
        "updated_at": "2026-12-03T11:00:00Z",
        "seo": {
            "title": r"Research C:\networks",
            "description": "CMS search description",
            "og_image_url": "/media/social.webp",
        },
        "draft": {"title": "PRIVATE DRAFT", "slug": "private-draft"},
    }
    event = {
        "id": "seo-event-" + suffix,
        "slug": "seo-event-" + suffix,
        "status": "published",
        "title": "Public workshop",
        "description": "Workshop details",
        "poster_urls": [],
        "whatsapp_group_url": "https://chat.whatsapp.com/PRIVATE",
        "updated_at": "2026-12-03T12:00:00Z",
        "draft": {"slug": "draft-event-slug"},
    }
    page = {
        "id": "seo-page-" + suffix,
        "slug": "seo-page-" + suffix,
        "status": "published",
        "title": "Public guide",
        "meta_description": "Guide details",
        "blocks": [],
    }
    for collection, doc in [
        (mock_db.posts, post),
        (mock_db.events, event),
        (mock_db.pages, page),
    ]:
        await collection.insert_one(doc.copy())
    yield post, event, page
    for collection, doc in [
        (mock_db.posts, post),
        (mock_db.events, event),
        (mock_db.pages, page),
    ]:
        await collection.delete_one({"id": doc["id"]})


@pytest.mark.parametrize(
    "path",
    [
        "/news/seo-missing-record",
        "/activity/events/seo-missing-record",
        "/p/seo-missing-record",
        "/seo-missing-route",
    ],
)
async def test_missing_public_routes_return_404_shell(async_client, seo_template, path):
    res = await async_client.get("/seo/render", params={"path": path})
    assert res.status_code == 404
    assert "text/html" in res.headers["content-type"]
    assert "noindex" in res.headers["x-robots-tag"]
    assert Head(res.text).values("meta", "name", "robots") == ["noindex, follow"]
    assert (
        "/assets/index-test.js" in res.text
    )  # SPA can still show its helpful 404 screen.


@pytest.mark.parametrize("path", ["/admin", "/admin/login", "/admin/theme", "/admin/reset-password", "/admin/invite/private-token"])
async def test_admin_routes_keep_a_successful_private_spa_shell(async_client, seo_template, path):
    res = await async_client.get("/seo/render", params={"path": path})
    assert res.status_code == 200
    assert "noindex" in res.headers["x-robots-tag"]
    assert Head(res.text).values("meta", "name", "robots") == ["noindex, follow"]
    assert "/assets/index-test.js" in res.text
    assert "private-token" not in Head(res.text).values("meta", "property", "og:title")[0]


async def test_cms_seo_overrides_are_honored_and_metadata_deduplicated(
    async_client, seo_template, seo_records
):
    post, _, _ = seo_records
    res = await async_client.get(
        "/seo/render", params={"path": "/news/" + post["slug"]}
    )
    head = Head(res.text)
    assert res.status_code == 200
    assert head.values("meta", "name", "description") == [post["seo"]["description"]]
    assert head.values("meta", "property", "og:title") == [post["seo"]["title"]]
    assert head.values("meta", "name", "twitter:image") == [
        "https://labtnl.site/media/social.webp"
    ]
    assert len(head.values("link", "rel", "canonical", "href")) == 1
    assert "PRIVATE DRAFT" not in res.text


async def test_event_id_uses_published_slug_as_canonical(
    async_client, seo_template, seo_records
):
    _, event, _ = seo_records
    res = await async_client.get(
        "/seo/render",
        params={"path": "/activity/events/" + event["id"] + "/?utm_source=test"},
    )
    assert res.status_code == 200
    expected = "https://labtnl.site/activity/events/" + event["slug"]
    assert Head(res.text).values("link", "rel", "canonical", "href") == [expected]
    assert Head(res.text).values("meta", "property", "og:type") == ["website"]
    assert "draft-event-slug" not in res.text
    assert "chat.whatsapp.com" not in res.text


async def test_home_canonical_and_initial_organization_jsonld(
    async_client, seo_template
):
    res = await async_client.get("/seo/render", params={"path": "/?utm_source=test"})
    assert Head(res.text).values("link", "rel", "canonical", "href") == [
        "https://labtnl.site/"
    ]
    assert 'type="application/ld+json"' in res.text
    assert 'data-tnl-jsonld="1"' in res.text


async def test_unpublished_event_is_not_indexed(async_client, mock_db, seo_template):
    slug = "seo-draft-" + uuid4().hex
    await mock_db.events.insert_one(
        {"id": slug, "slug": slug, "status": "draft", "title": "PRIVATE EVENT"}
    )
    try:
        res = await async_client.get(
            "/seo/render", params={"path": "/activity/events/" + slug}
        )
        assert res.status_code == 404
        assert "PRIVATE EVENT" not in res.text
    finally:
        await mock_db.events.delete_one({"id": slug})


@pytest.mark.parametrize(
    "collection,path",
    [
        ("events", "/activity/events/unavailable"),
        ("posts", "/news/unavailable"),
        ("pages", "/p/unavailable"),
    ],
)
async def test_database_outage_is_503_rather_than_indexable_fallback(
    async_client, seo_template, monkeypatch, collection, path
):
    # mongomock returns a new collection wrapper on attribute access; patch the router's binding.
    lookup = AsyncMock(side_effect=RuntimeError("private db detail"))
    monkeypatch.setattr(
        seo, "db", SimpleNamespace(**{collection: SimpleNamespace(find_one=lookup)})
    )
    res = await async_client.get("/seo/render", params={"path": path})
    lookup.assert_awaited_once()
    assert res.status_code == 503
    assert res.headers["retry-after"] == "60"
    assert res.headers["x-robots-tag"] == "noindex, follow"
    assert Head(res.text).values("meta", "name", "robots") == ["noindex, follow"]
    assert "private db detail" not in res.text


async def test_certificate_details_are_noindex(async_client, seo_template):
    res = await async_client.get(
        "/seo/render", params={"path": "/verify/PRIVATE-CERTIFICATE-CODE"}
    )
    assert res.status_code == 200
    assert "noindex" in res.headers["x-robots-tag"]
    assert (
        "PRIVATE-CERTIFICATE-CODE"
        not in Head(res.text).values("meta", "property", "og:title")[0]
    )


async def test_sitemap_preserves_iso_lastmod_and_escapes_urls(
    async_client, seo_records, monkeypatch
):
    post, event, _ = seo_records
    monkeypatch.setenv("PUBLIC_SITE_URL", "https://labtnl.site")
    res = await async_client.get("/sitemap.xml")
    root = ElementTree.fromstring(res.text)
    ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    entries = {
        item.findtext("sm:loc", namespaces=ns): item.findtext(
            "sm:lastmod", namespaces=ns
        )
        for item in root.findall("sm:url", ns)
    }
    assert entries["https://labtnl.site/news/" + post["slug"]] == "2026-12-03"
    assert (
        entries["https://labtnl.site/activity/events/" + event["slug"]] == "2026-12-03"
    )
    assert not any("/None" in path for path in entries)


async def test_jsonld_does_not_invent_a_modified_date(async_client):
    res = await async_client.get("/jsonld")
    payload = json.loads(res.content)
    assert payload["@type"] == "ResearchOrganization"
    assert "dateModified" not in payload


@pytest.mark.parametrize(
    "path",
    [
        "/",
        "/member",
        "/activity",
        "/news",
        "/contact",
        "/publications",
        "/verify",
        "/terms",
        "/privacy",
    ],
)
@pytest.mark.parametrize("locale", ["id", "en"])
async def test_initial_static_metadata_uses_configured_language(
    async_client, seo_template, monkeypatch, path, locale
):
    monkeypatch.setattr(
        seo, "get_settings", AsyncMock(return_value={"language_default": locale})
    )
    res = await async_client.get("/seo/render", params={"path": path})
    head = Head(res.text)
    assert res.status_code == 200
    assert head.values("html", "lang", locale, "lang") == [locale]
    assert head.values("meta", "property", "og:locale") == [
        "en_US" if locale == "en" else "id_ID"
    ]
    title = head.values("meta", "property", "og:title")[0]
    assert (
        "Telecommunication Network Laboratory"
        if locale == "en"
        else "Laboratorium Jaringan Telekomunikasi"
    ) in title or path == "/privacy"
    description = head.values("meta", "name", "description")[0]
    assert description and (
        "Laboratorium" not in description if locale == "en" else True
    )


@pytest.mark.parametrize(
    "original_uri",
    ["/?preview", "/p/guide?preview=private-token", "/news/missing?preview="],
)
async def test_original_proxy_preview_is_noindex_without_exposing_token(
    async_client, seo_template, original_uri
):
    res = await async_client.get(
        "/seo/render", params={"path": "/"}, headers={"X-Original-URI": original_uri}
    )
    assert res.headers["x-robots-tag"] == "noindex, nofollow, noarchive"
    assert Head(res.text).values("meta", "name", "robots") == [
        "noindex, nofollow, noarchive"
    ]
    assert "private-token" not in res.text
    assert "data-tnl-jsonld" not in res.text


async def test_proxy_original_uri_preserves_escaped_slug(
    async_client, seo_template, mock_db
):
    slug = "network & research-" + uuid4().hex
    await mock_db.posts.insert_one(
        {"id": slug, "slug": slug, "status": "published", "title": "Escaped research"}
    )
    try:
        from urllib.parse import quote

        path = "/news/" + quote(slug, safe="")
        res = await async_client.get(
            "/seo/render",
            params={"path": "/news/network "},
            headers={"X-Original-URI": path + "?utm_source=test"},
        )
        assert res.status_code == 200
        assert Head(res.text).values("link", "rel", "canonical", "href") == [
            "https://labtnl.site" + path
        ]
    finally:
        await mock_db.posts.delete_one({"id": slug})


@pytest.mark.parametrize("html_tag", ["<html>", '<html lang="id">', "<html lang=id>"])
def test_metadata_renderer_sets_document_language_and_escapes_jsonld(html_tag):
    body = '<body><script src="/assets/app.js"></script><div id="root"></div></body>'
    source = html_tag + "<head><title>Old title</title></head>" + body + "</html>"
    result = render_metadata(
        source,
        title='Research "networks"',
        description="A & B",
        image="https://labtnl.site/image.png",
        canonical="https://labtnl.site/",
        og_type="website",
        robots="index, follow",
        locale="en",
        organization={"name": "</script><script>alert(1)</script>"},
    )
    assert '<html lang="en">' in result
    assert body in result
    assert "</script><script>alert(1)</script>" not in result
    assert result.count("<title>") == 1


@pytest.mark.parametrize(
    ("locale", "expected_title_fragment", "expected_desc", "expected_alt_locale"),
    [
        ("id", "Lab Jaringan Telekomunikasi", "Deskripsi resmi Indonesia.", "en_US"),
        ("en", "Telecommunication Network Lab", "Official English description.", "id_ID"),
    ],
)
async def test_bilingual_ssr_home_and_news_titles(
    async_client, seo_template, mock_db, monkeypatch, locale, expected_title_fragment, expected_desc, expected_alt_locale
):
    slug = "bilingual-news-" + uuid4().hex[:6]
    await mock_db.posts.insert_one({
        "id": slug,
        "slug": slug,
        "status": "published",
        "title": "English Research Brief",
        "title_id": "Ringkasan Riset Indonesia",
        "excerpt": "EN excerpt",
        "excerpt_id": "Ringkasan ID",
    })
    monkeypatch.setattr(
        seo,
        "get_settings",
        AsyncMock(return_value={
            "language_default": locale,
            "site_title": "Telecommunication Network Lab",
            "site_title_id": "Lab Jaringan Telekomunikasi",
            "seo": {
                "default_description": "Official English description.",
                "default_description_id": "Deskripsi resmi Indonesia.",
            },
        }),
    )
    try:
        home = await async_client.get("/seo/render", params={"path": "/"})
        assert home.status_code == 200
        head_home = Head(home.text)
        assert expected_title_fragment in head_home.values("meta", "property", "og:title")[0]
        assert head_home.values("meta", "name", "description") == [expected_desc]
        assert head_home.values("meta", "property", "og:locale:alternate") == [expected_alt_locale]

        article = await async_client.get("/seo/render", params={"path": f"/news/{slug}"})
        assert article.status_code == 200
        art_title = Head(article.text).values("meta", "property", "og:title")[0]
        if locale == "id":
            assert art_title == "Ringkasan Riset Indonesia — Kabar Lab TNL ITS"
        else:
            assert art_title == "English Research Brief — TNL ITS News"
    finally:
        await mock_db.posts.delete_one({"id": slug})
