"""Media library: upload with WebP + responsive derivatives, folders, search,
mandatory alt text, "used in N places", and delete protection for files in use.
YouTube links are stored as video items. Scoped asset attachment for TNL Studio DAM."""

import os
import re
from datetime import datetime, timezone
from html import unescape
from urllib.parse import unquote
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse

from lib.auth import (allowed, audit, client_ip, lab_assistant_for_request, principal, require, user_for_request,
                      verify_upload_sig)
from lib.rate_limit import rate_limit_async
from lib.practicum_access import RESTRICTED_MEDIA_NOTE, media_path_is_restricted, media_url_candidates
from lib.db import db
from lib.serialize import jsonable
from lib.storage import MEDIA_DIR, delete_object, local_path, put_object, safe_name, sniff_content_type

router = APIRouter(tags=["media"])

IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"}
DOC_TYPES = {
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/zip",
    "application/x-zip-compressed",
    "text/plain",
    "text/x-python",
    "application/x-python-code",
    "text/csv",
    "application/json",
}
DOC_EXTENSIONS = {".pdf", ".doc", ".docx", ".pkt", ".py", ".zip", ".txt", ".csv", ".json"}
EXECUTABLE_EXTENSIONS = {
    ".html", ".htm", ".xhtml", ".svg", ".php", ".phtml", ".js", ".mjs", ".jsx",
    ".ts", ".tsx", ".exe", ".bat", ".cmd", ".sh", ".ps1", ".asp", ".aspx", ".jsp",
}
MAX_BYTES = 10 * 1024 * 1024
MAX_PIXEL_COUNT = 25_000_000
DERIVATIVES = (480, 960, 1600)
INLINE_SAFE_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"}


def _media_file_response(full: str, headers: dict[str, str]) -> FileResponse:
    ext = os.path.splitext(full)[1].lower()
    merged = dict(headers)
    if ext not in INLINE_SAFE_IMAGE_EXTENSIONS:
        merged["Content-Disposition"] = f'attachment; filename="{safe_name(os.path.basename(full))}"'
        merged["Content-Security-Policy"] = "sandbox"
    return FileResponse(full, headers=merged)

DISALLOWED_FOLDERS = {"uploads"}
ALLOWED_FOLDERS = {
    "general",
    "events",
    "members",
    "posts",
    "partners",
    "practicum",
    "equipment",
    "pages",
    "lab",
    "facilities",
    "academic",
    "test",
    "lab-photos",
    "video",
}

YOUTUBE = re.compile(r"(?:youtube\.com/watch\?v=|youtu\.be/|youtube\.com/embed/)([A-Za-z0-9_-]{6,})")


def youtube_id(url: str) -> str | None:
    m = YOUTUBE.search(url or "")
    return m.group(1) if m else None


def _clean_folder(folder: str | None) -> str:
    clean = (folder or "general").strip().lower()
    if (clean in DISALLOWED_FOLDERS or ".." in clean or "/" in clean or "\\" in clean
            or clean not in ALLOWED_FOLDERS):
        raise HTTPException(
            status_code=422,
            detail=f"Invalid folder '{clean}'. Uploads to private directory or path traversal are disallowed.",
        )
    return clean


DOC_EXT_BY_MIME = {
    "application/pdf": ".pdf", "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "application/zip": ".zip", "application/x-zip-compressed": ".zip",
    "text/plain": ".txt", "text/x-python": ".py", "application/x-python-code": ".py",
    "text/csv": ".csv", "application/json": ".json",
}

def _validate_magic_bytes(data: bytes, ctype: str, ext: str) -> bool:
    """Positive magic-byte check. Unknown document formats are allowed only for
    the small allowlist of non-executable academic extensions."""
    sniffed = sniff_content_type(data)
    if sniffed:
        return True
    if ctype in IMAGE_TYPES or ctype == "application/pdf":
        return False
    return ext in DOC_EXTENSIONS and ext not in EXECUTABLE_EXTENSIONS


def _derive(data: bytes, base_key: str, *, skip_master_webp: bool = False, master_url: str | None = None) -> dict:
    """WebP master + responsive widths. Pillow missing -> originals only, never an error."""
    out: dict = {}
    try:
        import io
        from PIL import Image, ImageOps
        Image.MAX_IMAGE_PIXELS = MAX_PIXEL_COUNT
        with Image.open(io.BytesIO(data)) as opened:
            work: Image.Image = ImageOps.exif_transpose(opened)
            if work.width * work.height > MAX_PIXEL_COUNT:
                raise ValueError("Image resolution exceeds limit.")
            if work.mode not in ("RGB", "RGBA"):
                work = work.convert("RGBA" if "transparency" in work.info or work.mode in ("P", "LA") else "RGB")
            width, height = work.size
            out["width"], out["height"] = width, height
            if skip_master_webp and master_url:
                out["webp_url"] = master_url
            else:
                buf = io.BytesIO()
                work.save(buf, format="WEBP", quality=82, method=4)
                out["webp_url"] = put_object(buf.getvalue(), f"{base_key}.webp", "image/webp")
            sizes = {}
            for target in DERIVATIVES:
                if width <= target:
                    continue
                ratio = target / float(width)
                small = work.resize((target, max(1, int(height * ratio))), getattr(Image, "Resampling", Image).LANCZOS)
                sbuf = io.BytesIO()
                small.save(sbuf, format="WEBP", quality=80, method=4)
                sizes[str(target)] = put_object(sbuf.getvalue(), f"{base_key}-{target}.webp", "image/webp")
            out["sizes"] = sizes
    except Exception:  # noqa: BLE001
        out.setdefault("sizes", {})
    return out


def _media_aliases(asset: dict) -> set[str]:
    urls = {asset.get("url"), asset.get("webp_url"), *(asset.get("sizes") or {}).values()}
    key = asset.get("key")
    if isinstance(key, str) and key:
        base = key.rsplit(".", 1)[0]
        keys = {key, f"{base}.webp", *(f"{base}-{size}.webp" for size in DERIVATIVES)}
        urls.update(f"/api/media-files/{k}" for k in keys)
        original = asset.get("url") or ""
        if original and "." in original.rsplit("/", 1)[-1]:
            root = original.rsplit(".", 1)[0]
            urls.update({f"{root}.webp", *(f"{root}-{size}.webp" for size in DERIVATIVES)})
    return {unquote(unescape(u)).split("?", 1)[0].split("#", 1)[0] for u in urls if isinstance(u, str) and u}


async def _media_usage_counts(assets: list[dict]) -> list[int]:
    """Scan each content document once per batch, including working drafts and snapshots."""
    aliases: dict[str, set[int]] = {}
    for index, asset in enumerate(assets):
        for alias in _media_aliases(asset):
            aliases.setdefault(alias, set()).add(index)
    counts = [0 for _ in assets]
    if not aliases:
        return counts
    pattern = re.compile("(?:" + "|".join(re.escape(a) for a in sorted(aliases, key=len, reverse=True)) + r")(?=$|[\s\"'<>),;?#])")

    def referenced(value) -> set[int]:
        hits: set[int] = set()
        if isinstance(value, dict):
            for child in value.values():
                hits.update(referenced(child))
        elif isinstance(value, list):
            for child in value:
                hits.update(referenced(child))
        elif isinstance(value, str):
            for match in pattern.finditer(unquote(unescape(value))):
                hits.update(aliases[match.group(0)])
        return hits

    for name in ("pages", "posts", "members", "events", "activities", "projects", "publications", "partners", "practicum", "equipment", "settings", "saved_blocks", "collection_items"):
        async for document in db[name].find({}, {"_id": 0, "ai_review": 0, "issues": 0}):
            for index in referenced(document):
                counts[index] += 1
    return counts


async def usage_count(url: str) -> int:
    if not url:
        return 0
    asset = await db.media.find_one({"$or": [{"url": url}, {"webp_url": url}, *[{f"sizes.{s}": url} for s in DERIVATIVES]]})
    return (await _media_usage_counts([asset or {"url": url}]))[0]


async def _registrant_upload_assets(q: str | None, kind: str | None, *, offset: int, limit: int) -> tuple[list[dict], int]:
    """Stream all matches, retaining only the requested attachment page in memory."""
    from lib.privacy import private_upload_key, registration_data_is_servable, servable_upload_keys

    needle = (q or "").strip().lower()
    servable_keys = await servable_upload_keys()
    docs = db.registrations.find({
        "privacy_pending": {"$ne": True},
        "anonymized": {"$ne": True},
        "uploads_ready": {"$ne": False},
    }).sort([("created_at", -1), ("id", 1)])

    out: list[dict] = []
    total = 0
    async for reg in docs:
        if not await registration_data_is_servable(reg):
            continue
        data = reg.get("data") or {}
        who = next((str(v).strip() for k, v in data.items() if isinstance(v, str) and ("nama" in k.lower() or "name" in k.lower()) and v.strip()), reg.get("email") or reg.get("nim") or "Registrant")
        event_title = reg.get("event_title") or "Event"
        for field_key, value in data.items():
            if not isinstance(value, dict) or not value.get("url"):
                continue
            url = str(value["url"])
            key = private_upload_key(url)
            if not key or key not in servable_keys:
                continue
            name = str(value.get("name") or key.rsplit("/", 1)[-1])
            ext = os.path.splitext(name)[1].lower()
            item_kind = "image" if ext in (".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif") else "document"
            if kind and kind != "all" and item_kind != kind:
                continue
            field_label = field_key.removeprefix("f_").replace("-", " ").title()
            alt = f"{who} · {event_title} ({field_label})"
            if needle and needle not in name.lower() and needle not in alt.lower() and needle not in who.lower():
                continue
            total += 1
            if total <= offset or len(out) >= limit:
                continue
            out.append({
                "id": f"reg::{reg['id']}::{field_key}",
                "filename": name,
                "original_name": name,
                "url": url,
                "key": key,
                "alt": alt,
                "folder": "registrations",
                "kind": item_kind,
                "content_type": "image/*" if item_kind == "image" else "application/octet-stream",
                "bytes": 0,
                "size_bytes": 0,
                "used_in": 1,
                "readonly": True,
                "registrant_name": who,
                "event_title": event_title,
                "created_at": reg.get("created_at"),
            })
    return out, total


@router.get("/admin/media")
async def list_media(
    user: dict = Depends(require("media:manage")),
    folder: str | None = Query(None),
    q: str | None = Query(None),
    kind: str | None = Query(None),
    attached_resource: str | None = Query(None),
    attached_item_id: str | None = Query(None),
    limit: int = Query(48, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    can_view_regs = allowed(principal(user), "registrations:read")
    folders = await db.media.distinct("folder")
    clean_folders = sorted([f for f in folders if f and f not in DISALLOWED_FOLDERS])
    if can_view_regs and "registrations" not in clean_folders:
        clean_folders.append("registrations")

    if folder == "registrations":
        if not can_view_regs:
            raise HTTPException(status_code=403, detail="Registrations access required to browse registrant uploads.")
        page_items, total = await _registrant_upload_assets(q, kind, offset=offset, limit=limit)
        return {
            "items": jsonable(page_items),
            "folders": clean_folders,
            "total": total,
            "limit": limit,
            "offset": offset,
        }

    query: dict = {}
    if folder and folder != "all":
        query["folder"] = folder
    if kind and kind != "all":
        query["kind"] = kind
    if attached_resource:
        query["attached_to.resource"] = attached_resource
    if attached_item_id:
        query["attached_to.item_id"] = attached_item_id
    if q and q.strip():
        escaped_q = re.escape(q.strip())
        query["$or"] = [
            {"filename": {"$regex": escaped_q, "$options": "i"}},
            {"original_name": {"$regex": escaped_q, "$options": "i"}},
            {"alt": {"$regex": escaped_q, "$options": "i"}},
        ]

    total = await db.media.count_documents(query)
    docs = await db.media.find(query).sort("created_at", -1).skip(offset).limit(limit).to_list(limit)

    counts = await _media_usage_counts(docs)
    for d, count in zip(docs, counts):
        d["used_in"] = count
        d.setdefault("size_bytes", d.get("bytes", 0))
        d.setdefault("bytes", d.get("size_bytes", 0))

    return {
        "items": jsonable(docs),
        "folders": clean_folders,
        "total": total,
        "limit": limit,
        "offset": offset,
    }


def build_media_doc(data: bytes, ctype: str, ext: str, original_filename: str,
                    alt: str, folder: str, *, optimize: bool = True, attached_to: dict | None = None) -> dict:
    """Shared media pipeline: WebP optimisation, width/height, size_bytes, derivatives, storage.
    Returns the media document (not yet inserted)."""
    folder = _clean_folder(folder)
    is_image = ctype in IMAGE_TYPES
    kind = "image" if is_image else "document"
    width, height = None, None
    final_data = data
    final_ctype = ctype
    final_filename = safe_name(f"{os.path.splitext(original_filename)[0]}{ext}")

    # Optimization logic for raster images
    is_raster = ctype in ("image/jpeg", "image/png") or ext in (".jpg", ".jpeg", ".png")
    if is_image and optimize and is_raster:
        try:
            import io
            from PIL import Image, ImageOps
            Image.MAX_IMAGE_PIXELS = MAX_PIXEL_COUNT

            with Image.open(io.BytesIO(data)) as opened:
                work: Image.Image = ImageOps.exif_transpose(opened)
                if work.width * work.height > MAX_PIXEL_COUNT:
                    raise Image.DecompressionBombError("Image resolution exceeds safe pixel limit.")

                # Max dimension clamping to 1920px
                if max(work.size) > 1920:
                    resample_filter = getattr(Image, "Resampling", Image).LANCZOS
                    work.thumbnail((1920, 1920), resample_filter)

                width, height = work.size
                if work.mode not in ("RGB", "RGBA"):
                    work = work.convert("RGBA" if "transparency" in work.info or work.mode in ("P", "LA") else "RGB")

                buf = io.BytesIO()
                work.save(buf, format="WEBP", quality=82, method=4)
                final_data = buf.getvalue()
                final_ctype = "image/webp"

                stem = os.path.splitext(original_filename)[0]
                final_filename = safe_name(f"{stem}.webp")
        except Image.DecompressionBombError:
            raise HTTPException(status_code=422, detail="Image resolution exceeds maximum allowed dimensions.")
        except Exception:  # noqa: BLE001
            # Fallback to original bytes if optimization encounters issues
            final_data = data
            final_ctype = ctype

    # Determine dimensions for un-optimized images (e.g. GIF, existing WebP)
    if is_image and (width is None or height is None):
        try:
            import io
            from PIL import Image
            Image.MAX_IMAGE_PIXELS = MAX_PIXEL_COUNT
            with Image.open(io.BytesIO(final_data)) as probe:
                if probe.width * probe.height > MAX_PIXEL_COUNT:
                    raise Image.DecompressionBombError("Image resolution exceeds safe pixel limit.")
                width, height = probe.size
        except Image.DecompressionBombError:
            raise HTTPException(status_code=422, detail="Image resolution exceeds maximum allowed dimensions.")
        except Exception:  # noqa: BLE001
            pass

    key = f"{folder}/{final_filename}"
    url = put_object(final_data, key, final_ctype)

    doc: dict = {
        "id": str(uuid4()),
        "filename": final_filename,
        "original_name": original_filename,
        "url": url,
        "key": key,
        "alt": alt,
        "folder": folder,
        "kind": kind,
        "content_type": final_ctype,
        "bytes": len(final_data),
        "size_bytes": len(final_data),
        "width": width,
        "height": height,
        "attached_to": attached_to,
        "created_at": datetime.now(timezone.utc),
    }
    if kind == "image":
        doc.update(_derive(final_data, key.rsplit(".", 1)[0], skip_master_webp=(final_ctype == "image/webp"), master_url=url))
    return doc


@router.post("/admin/media", status_code=201, dependencies=[Depends(require("media:manage"))])
@router.post("/admin/media/upload", status_code=201, dependencies=[Depends(require("media:manage"))])
async def upload_media(
    request: Request,
    file: UploadFile = File(...),
    alt: str = Form(""),
    folder: str = Form("general"),
    attached_resource: str | None = Form(None),
    attached_item_id: str | None = Form(None),
    optimize: bool = Form(True),
    auto_alt: bool = Form(False),
):
    if request is not None:
        await rate_limit_async("admin_upload", f"admin-upload:{client_ip(request)}", 30, 300)
    # Read one extra byte to detect oversize files without loading their full body.
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Files must be under 10 MB.")

    clean_folder = _clean_folder(folder)

    clean_alt = (alt or "").strip()
    if not clean_alt:
        if auto_alt:
            raw_stem = os.path.splitext(file.filename or "file")[0]
            clean_stem = re.sub(r"[-_]+", " ", raw_stem).strip()
            clean_alt = clean_stem.capitalize() if clean_stem else "Media asset"
        else:
            raise HTTPException(
                status_code=422,
                detail="Alt text is required: describe what the file shows or contains.",
            )

    ctype = file.content_type or "application/octet-stream"
    original_filename = file.filename or "file"
    requested_ext = os.path.splitext(original_filename)[1].lower()
    sniffed = sniff_content_type(data)
    if sniffed:
        # The bytes are the authority. A PNG called evil.html is stored as a PNG,
        # while ZIP-based Cisco Packet Tracer .pkt files retain their .pkt extension.
        ctype, ext = sniffed
        if ctype == "application/zip" and requested_ext == ".pkt":
            ext = ".pkt"
    else:
        if ctype in IMAGE_TYPES or ctype == "application/pdf":
            raise HTTPException(
                status_code=422,
                detail="File content header does not match the claimed file type.",
            )
        if requested_ext in EXECUTABLE_EXTENSIONS:
            raise HTTPException(status_code=415, detail="This file extension is not allowed.")
        ext = requested_ext or DOC_EXT_BY_MIME.get(ctype) or ""
        if ext not in DOC_EXTENSIONS or (ctype not in DOC_TYPES and ctype != "application/octet-stream"):
            raise HTTPException(
                status_code=415,
                detail="Only images (JPG, PNG, WebP, GIF, AVIF) and academic/lab documents (PDF, Word, PKT, Python, ZIP) are allowed.",
            )
        if ctype not in DOC_TYPES:
            ctype = "application/octet-stream"

    is_image = ctype in IMAGE_TYPES
    is_doc = (ctype in DOC_TYPES or ctype == "application/octet-stream") and ext in DOC_EXTENSIONS
    if not (is_image or is_doc):
        raise HTTPException(
            status_code=415,
            detail="Only images (JPG, PNG, WebP, GIF, AVIF) and academic/lab documents (PDF, Word, PKT, Python, ZIP) are allowed.",
        )

    if not _validate_magic_bytes(data, ctype, ext):
        raise HTTPException(
            status_code=422,
            detail="File content header does not match the claimed file type.",
        )

    attached_to = None
    if attached_resource:
        attached_to = {
            "resource": attached_resource.strip(),
            "item_id": attached_item_id.strip() if attached_item_id else None,
        }

    doc = build_media_doc(data, ctype, ext, original_filename, clean_alt, clean_folder,
                          optimize=optimize, attached_to=attached_to)
    try:
        await db.media.insert_one(doc)
    except Exception:
        key = doc.get("key") or ""
        if key:
            base = key.rsplit(".", 1)[0]
            for path in {key, f"{base}.webp", *(f"{base}-{size}.webp" for size in (480, 960, 1600))}:
                delete_object(path)
        raise
    await audit(request, "upload", "media", doc["id"], {"filename": doc["filename"], "folder": clean_folder})
    doc["used_in"] = 0
    return jsonable(doc)


@router.post("/admin/media/video", status_code=201, dependencies=[Depends(require("media:manage"))])
async def add_video(payload: dict, request: Request):
    raw_url = payload.get("url")
    raw_alt = payload.get("alt")
    raw_folder = payload.get("folder")
    if raw_url is not None and not isinstance(raw_url, str):
        raise HTTPException(status_code=422, detail="Video URL must be a string.")
    if raw_alt is not None and not isinstance(raw_alt, str):
        raise HTTPException(status_code=422, detail="Alt text must be a string.")
    if raw_folder is not None and not isinstance(raw_folder, str):
        raise HTTPException(status_code=422, detail="Folder must be a string.")
    url = (raw_url or "").strip()
    alt = (raw_alt or "").strip()
    clean_folder = _clean_folder(raw_folder or "video")
    vid = youtube_id(url)
    if not vid:
        raise HTTPException(status_code=422, detail="Paste a YouTube link (youtube.com/watch?v=... or youtu.be/...).")
    if not alt:
        raise HTTPException(status_code=422, detail="Describe the video so screen readers can announce it.")
    doc = {
        "id": str(uuid4()),
        "filename": f"YouTube {vid}",
        "original_name": f"YouTube {vid}",
        "url": f"https://www.youtube.com/embed/{vid}",
        "key": "",
        "alt": alt,
        "folder": clean_folder,
        "kind": "video",
        "youtube_id": vid,
        "thumbnail": f"https://img.youtube.com/vi/{vid}/hqdefault.jpg",
        "content_type": "video/youtube",
        "bytes": 0,
        "size_bytes": 0,
        "created_at": datetime.now(timezone.utc),
    }
    await db.media.insert_one(doc)
    await audit(request, "add-video", "media", str(doc["id"]), {"youtube_id": vid})
    doc["used_in"] = 0
    return jsonable(doc)


@router.patch("/admin/media/{media_id}", dependencies=[Depends(require("media:manage"))])
async def patch_media(media_id: str, payload: dict, request: Request):
    if media_id.startswith("reg::"):
        raise HTTPException(status_code=400, detail="Registrant uploads are managed on the Registrations desk.")
    doc = await db.media.find_one({"id": media_id})
    if not doc:
        raise HTTPException(status_code=404, detail="File not found.")
    patch: dict = {}
    if "alt" in payload:
        raw_alt = payload.get("alt")
        if not isinstance(raw_alt, str) or not raw_alt.strip():
            raise HTTPException(status_code=422, detail="Alt text cannot be empty.")
        patch["alt"] = raw_alt.strip()
    if "folder" in payload:
        raw_folder = payload.get("folder")
        if not isinstance(raw_folder, str) or not raw_folder.strip():
            raise HTTPException(status_code=422, detail="Folder must be a non-empty folder name.")
        clean_next = _clean_folder(raw_folder)
        old_folder = (doc.get("folder") or "").strip().lower()
        if (clean_next == "academic") != (old_folder == "academic"):
            raise HTTPException(status_code=422, detail="Cannot move files across restricted academic folder boundaries.")
        patch["folder"] = clean_next
    if "attached_to" in payload:
        att = payload["attached_to"]
        if att is not None:
            if not isinstance(att, dict) or not isinstance(att.get("resource"), str) or not att["resource"].strip():
                raise HTTPException(status_code=422, detail="attached_to must be null or an object with a resource name.")
            att = {
                "resource": att["resource"].strip(),
                "item_id": att["item_id"].strip() if isinstance(att.get("item_id"), str) and att["item_id"].strip() else None,
            }
        patch["attached_to"] = att

    if patch:
        await db.media.update_one({"id": media_id}, {"$set": patch})
    await audit(request, "update", "media", media_id, patch)
    fresh = await db.media.find_one({"id": media_id})
    if not fresh:
        raise HTTPException(status_code=404, detail="File not found.")
    fresh["used_in"] = await usage_count(fresh.get("url", ""))
    fresh.setdefault("size_bytes", fresh.get("bytes", 0))
    fresh.setdefault("bytes", fresh.get("size_bytes", 0))
    return jsonable(fresh)


@router.delete("/admin/media/{media_id}", dependencies=[Depends(require("media:manage"))])
async def delete_media(media_id: str, request: Request):
    if media_id.startswith("reg::"):
        raise HTTPException(status_code=400, detail="Registrant uploads are managed on the Registrations desk.")
    doc = await db.media.find_one({"id": media_id})
    if not doc:
        raise HTTPException(status_code=404, detail="File not found.")
    used = await usage_count(doc.get("url", ""))
    if used:
        raise HTTPException(
            status_code=400,
            detail=f"This file is used in {used} place(s). Remove it there first, then delete it here.",
        )
    if doc.get("key"):
        key = doc["key"]
        # Explicit guard: never touch participant uploads directory
        if not (key.startswith("uploads/") or key == "uploads"):
            delete_object(key)
            base = key.rsplit(".", 1)[0]
            delete_object(f"{base}.webp")
            for target in DERIVATIVES:
                delete_object(f"{base}-{target}.webp")
    await db.media.delete_one({"id": media_id})
    await audit(request, "delete", "media", media_id, {"filename": doc.get("filename")})
    return {"ok": True}


@router.head("/media-files/{path:path}", include_in_schema=False)
@router.get("/media-files/{path:path}")
async def serve_media(path: str, request: Request):
    """Serve locally stored media. Path traversal and dot-segment tricks are strictly rejected."""
    parts = path.split("/") if path else []
    if not parts or path.startswith("/") or "\\" in path or any(part in ("", ".", "..") for part in parts):
        raise HTTPException(status_code=400, detail="Invalid path.")
    full = os.path.realpath(local_path(path))
    media_root = os.path.realpath(MEDIA_DIR)
    try:
        if os.path.commonpath([media_root, full]) != media_root:
            raise HTTPException(status_code=403, detail="Access denied.")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid path.")
    if not os.path.isfile(full):
        raise HTTPException(status_code=404, detail="File not found.")

    rel_path = os.path.relpath(full, media_root).replace("\\", "/").lstrip("/")

    # Restrict uploads subfolder (participant registrations) to authorized staff or signed URLs
    is_upload = rel_path.startswith("uploads/") or rel_path == "uploads"
    if is_upload:
        from lib.privacy import upload_is_servable
        if not await upload_is_servable(rel_path):
            raise HTTPException(status_code=404, detail="File not found.")
        sig = request.query_params.get("sig")
        filename = os.path.basename(full)
        has_valid_sig = verify_upload_sig(filename, sig)
        if not has_valid_sig:
            user = await user_for_request(request)
            if not user or not allowed(principal(user), "registrations:read"):
                raise HTTPException(
                    status_code=403,
                    detail="Access denied. Staff session or valid signed link required.",
                )
        return _media_file_response(
            full,
            {
                "Cache-Control": "private, no-store, max-age=0",
                "X-Robots-Tag": "noindex, nofollow",
            },
        )

    # Practicum module files live under academic/ — gated by lab-assistant session OR
    # published practicum module with available_to_download=True.
    if media_path_is_restricted(rel_path):
        if await lab_assistant_for_request(request) is None:
            candidates = media_url_candidates(rel_path)
            public_mod = await db.practicum.find_one(
                {
                    "published": True,
                    "available_to_download": True,
                    "resources.file_url": {"$in": candidates},
                },
                {"_id": 1},
            )
            if not public_mod:
                raise HTTPException(
                    status_code=403,
                    detail=RESTRICTED_MEDIA_NOTE,
                    headers={"X-Robots-Tag": "noindex, nofollow"},
                )
            return _media_file_response(
                full,
                {"Cache-Control": "private, no-cache"},
            )
        return _media_file_response(
            full,
            {
                "Cache-Control": "private, no-store, max-age=0",
                "X-Robots-Tag": "noindex, nofollow",
            },
        )

    return _media_file_response(full, {"Cache-Control": "public, max-age=86400"})
