"""Public REST/JSON API v1 with scoped API keys + OpenAPI docs + bulk JSON importer.

Read keys (`scopes: ["read"]`) serve published content; write keys additionally
publish News and Members for automation scripts. Keys travel in `X-API-Key`.
"""

import logging
import secrets
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from pydantic import ValidationError
from pymongo.errors import DuplicateKeyError

from lib.auth import audit, aware, client_ip, lab_assistant_for_request, require
from lib.cache import invalidate_public_cache
from lib.crypto import sha256_hex
from lib.rate_limit import rate_limit_async
from lib.practicum_access import public_practicum_doc
from lib.db import db
from lib.quality import publish_blockers
from lib.publishing import public_content_projection, sanitize_html
from routers.content import _apply_gates, sanitize_member_urls, sanitize_post_urls, unique_slug
from lib.serialize import jsonable
from models.content import Member, Post
from models.core import ApiKeyCreate, V1Import, V1_IMPORT_MAX_ITEMS

router = APIRouter(tags=["api-v1"])
logger = logging.getLogger(__name__)

WRITE_RESOURCES = {"posts": Post, "members": Member}


def hash_key(raw: str) -> str:
    return sha256_hex(raw)


async def audit_api_key(action: str, actor: dict, resource: str,
                        target_id: str | None = None, detail: dict | None = None) -> None:
    """One canonical identity/hash-chain writer for all API-key events."""
    await audit(None, action, resource, target_id, detail, actor={
        "id": actor.get("key_id") or actor.get("id") or "",
        "email": "api-key:***",  # never store a key name/secret here
    })


async def api_key_principal(x_api_key: str | None = Header(default=None)) -> dict:
    if not x_api_key:
        raise HTTPException(status_code=401, detail="Missing X-API-Key header.")
    doc = await db.api_keys.find_one({"key_hash": hash_key(x_api_key), "active": True})
    if not doc:
        raise HTTPException(status_code=401, detail="Invalid or revoked API key.")
    expires = doc.get("expires_at")
    if expires and aware(expires) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="This API key has expired.")
    await db.api_keys.update_one({"id": doc["id"]}, {"$set": {"last_used_at": datetime.now(timezone.utc)},
                                                    "$inc": {"calls": 1}})
    scopes = set(doc.get("scopes") or ["read"])
    if "write" in scopes:  # documented: a write key can also read
        scopes.add("read")
    return {"principal_type": "api_key", "key_id": doc["id"], "name": doc.get("name"),
            "scopes": sorted(scopes)}


def require_scope(scope: str):
    async def dep(principal: dict = Depends(api_key_principal)) -> dict:
        if scope not in principal["scopes"]:
            raise HTTPException(status_code=403, detail=f"This API key does not have the “{scope}” scope.")
        return principal
    return dep


# ---------------------------------------------------------------- key management (Super Admin)
@router.get("/admin/api-keys", dependencies=[Depends(require("users:manage"))])
async def list_keys(status: str | None = None):
    q: dict = {}
    if status:
        if status not in ("active", "revoked"):
            raise HTTPException(status_code=422, detail="status must be 'active' or 'revoked'.")
        q["active"] = status == "active"
    docs = await db.api_keys.find(q, {"key_hash": 0}).sort("created_at", -1).to_list(100)
    counts = {
        "active": await db.api_keys.count_documents({"active": True}),
        "revoked": await db.api_keys.count_documents({"active": False}),
    }
    return {"items": jsonable(docs), "counts": counts}


@router.post("/admin/api-keys", status_code=201, dependencies=[Depends(require("users:manage"))])
async def create_key(payload: ApiKeyCreate, request: Request):
    await rate_limit_async("api_key_write", f"apikey-write:{client_ip(request)}", 20, 300)
    raw = "tnl_" + secrets.token_urlsafe(28)
    doc: dict[str, Any] = {
        "id": str(uuid4()), "name": payload.name.strip() or "Unnamed key",
        "scopes": payload.scopes or ["read"], "key_hash": hash_key(raw),
        "prefix": raw[:12], "active": True, "calls": 0, "expires_at": payload.expires_at,
        "created_at": datetime.now(timezone.utc), "last_used_at": None,
    }
    await db.api_keys.insert_one(doc)
    await audit(request, "create", "api_keys", str(doc["id"]), {"name": doc["name"], "scopes": doc["scopes"]})
    out = jsonable({k: v for k, v in doc.items() if k != "key_hash"})
    out["key"] = raw  # shown once
    return out


@router.delete("/admin/api-keys/{key_id}", dependencies=[Depends(require("users:manage"))])
async def revoke_key(key_id: str, request: Request):
    await rate_limit_async("api_key_write", f"apikey-write:{client_ip(request)}", 20, 300)
    res = await db.api_keys.update_one({"id": key_id}, {"$set": {"active": False}})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="API key not found.")
    await audit(request, "revoke", "api_keys", key_id)
    return {"ok": True}


@router.delete("/admin/api-keys/{key_id}/purge", dependencies=[Depends(require("users:manage"))])
async def purge_key(key_id: str, request: Request):
    """Permanently remove a key that has already been revoked. Reversible only by creating a new key."""
    await rate_limit_async("api_key_write", f"apikey-write:{client_ip(request)}", 20, 300)
    key = await db.api_keys.find_one({"id": key_id}, {"key_hash": 0, "_id": 0})
    if not key:
        raise HTTPException(status_code=404, detail="API key not found.")
    if key.get("active"):
        raise HTTPException(status_code=409, detail="Revoke this key before deleting it permanently.")
    await db.api_keys.delete_one({"id": key_id})
    await audit(request, "delete", "api_keys", key_id, {"name": key.get("name")})
    return {"ok": True}


# ---------------------------------------------------------------- v1 reads
V1_READ: dict[str, tuple[str, dict[str, Any]]] = {
    "news": ("posts", {"status": "published"}),
    "members": ("members", {"published": True}),
    "events": ("events", {"status": "published"}),
    "activities": ("activities", {"published": True}),
    "projects": ("projects", {"status": "published"}),
    "publications": ("publications", {"status": "published"}),
    "partners": ("partners", {"published": True}),
    "practicum": ("practicum", {"published": True}),
}


# Fields never returned by the public v1 reads. Private post-registration/selection URLs,
# participant acceptance lists, and write credentials must never be exposed to read keys.
V1_PROJECTION = {
    "issues": 0, "ai_review": 0, "nim": 0, "email_personal": 0, "phone": 0,
    "whatsapp_group_url": 0, "spreadsheet_webhook_url": 0,
    "announcement_whatsapp_url": 0, "announcement_accepted_list": 0,
    "announcement_next_steps": 0,
    "announcement_accepted_headline": 0, "announcement_accepted_headline_id": 0,
    "announcement_accepted_subtitle": 0, "announcement_accepted_subtitle_id": 0,
    "announcement_accepted_message": 0, "announcement_accepted_message_id": 0,
    "announcement_rejected_headline": 0, "announcement_rejected_headline_id": 0,
    "announcement_rejected_subtitle": 0, "announcement_rejected_subtitle_id": 0,
    "announcement_rejected_message": 0, "announcement_rejected_message_id": 0,
    "draft": 0, "revisions": 0, "_cms_version": 0,
    "needs_review": 0, "has_draft": 0, "live_status": 0,
}


async def _practicum_view(request: Request, items: list) -> list:
    """Apply the same module redaction as the public catalog, session-aware."""
    can_access = await lab_assistant_for_request(request) is not None
    return [public_practicum_doc(doc, can_access) for doc in items]


@router.get("/v1/{resource}")
async def v1_list(resource: str, request: Request, limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0),
                  principal: dict = Depends(require_scope("read"))):
    spec = V1_READ.get(resource)
    if not spec:
        raise HTTPException(status_code=404, detail=f"Unknown resource. Available: {', '.join(sorted(V1_READ))}")
    coll, query = spec
    projection = V1_PROJECTION
    total = await db[coll].count_documents(query)
    docs = await db[coll].find(query, projection).sort("created_at", -1).skip(offset).limit(min(limit, 100)).to_list(100)
    items = jsonable([public_content_projection(doc) for doc in docs])
    if coll == "practicum":
        items = await _practicum_view(request, items)
    return {"resource": resource, "total": total, "limit": limit, "offset": offset, "items": items}


@router.get("/v1/{resource}/{item_id}")
async def v1_get(resource: str, item_id: str, request: Request,
                 principal: dict = Depends(require_scope("read"))):
    spec = V1_READ.get(resource)
    if not spec:
        raise HTTPException(status_code=404, detail="Unknown resource.")
    coll, query = spec
    doc = await db[coll].find_one({**query, "$or": [{"id": item_id}, {"slug": item_id}]},
                                  V1_PROJECTION)
    if not doc:
        raise HTTPException(status_code=404, detail="Item not found.")
    item = jsonable(public_content_projection(doc))
    if coll == "practicum":
        item = (await _practicum_view(request, [item]))[0]
    return item


# ---------------------------------------------------------------- v1 writes
@router.post("/v1/{resource}", status_code=201)
async def v1_create(resource: str, payload: dict, principal: dict = Depends(require_scope("write"))):
    key = {"news": "posts", "members": "members"}.get(resource, resource)
    model = WRITE_RESOURCES.get(key)
    if not model:
        raise HTTPException(status_code=404, detail="This resource is read-only. Writable: news, members.")
    for stripped in ("id", "created_at", "updated_at", "issues", "needs_review", "ai_review", "draft", "revisions"):
        payload.pop(stripped, None)
    if key == "posts":
        for field in ("body", "body_id"):
            if isinstance(payload.get(field), str):
                payload[field] = sanitize_html(payload[field])
    try:
        doc = model(**payload).model_dump()
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None
    except TypeError:
        raise HTTPException(status_code=422, detail="Invalid payload format.") from None
    if key == "posts" and doc.get("status") not in {"draft", "published"}:
        raise HTTPException(status_code=422, detail="Status must be draft or published.")
    if key == "members":
        sanitize_member_urls(doc)
    elif key == "posts":
        sanitize_post_urls(doc)
    doc = await _apply_gates(key, doc)
    issues = doc["issues"]
    publishing = doc.get("status") == "published" or doc.get("published") is True
    if publishing and publish_blockers(issues):
        raise HTTPException(status_code=422, detail={
            "message": "Content failed the quality checks and was not created.",
            "issues": publish_blockers(issues)})
    if key == "posts":
        doc["slug"] = await unique_slug("posts", doc.get("slug") or doc.get("title", ""))
        if publishing and not doc.get("published_at"):
            doc["published_at"] = datetime.now(timezone.utc)
    try:
        await db[key].insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="An item with this identifier already exists.") from None
    await invalidate_public_cache(key, *(["stats", "publications"] if key == "members" else []))
    await audit_api_key("create", principal, key, doc["id"], {"via": "v1"})
    return jsonable(doc)


@router.post("/v1/{resource}/import")
async def v1_import(resource: str, payload: V1Import, principal: dict = Depends(require_scope("write"))):
    """Bulk JSON importer — validates every item, reports per-row results."""
    key = {"news": "posts", "members": "members"}.get(resource, resource)
    model = WRITE_RESOURCES.get(key)
    if not model:
        raise HTTPException(status_code=404, detail="This resource cannot be imported. Importable: news, members.")
    if len(payload.items) > V1_IMPORT_MAX_ITEMS:
        raise HTTPException(status_code=422, detail=f"At most {V1_IMPORT_MAX_ITEMS} items may be imported per request.")
    created, failed = 0, []
    for index, item in enumerate(payload.items):
        try:
            for stripped in ("id", "created_at", "updated_at", "issues", "needs_review", "ai_review", "draft", "revisions"):
                item.pop(stripped, None)
            if key == "posts":
                for field in ("body", "body_id"):
                    if isinstance(item.get(field), str):
                        item[field] = sanitize_html(item[field])
            doc = model(**item).model_dump()
            if key == "posts" and doc.get("status") not in {"draft", "published"}:
                raise HTTPException(status_code=422, detail="Status must be draft or published.")
            if key == "members":
                sanitize_member_urls(doc)
            elif key == "posts":
                sanitize_post_urls(doc)
            doc = await _apply_gates(key, doc)
            issues = doc["issues"]
            if (doc.get("status") == "published" or doc.get("published") is True) and publish_blockers(issues):
                failed.append({"row": index, "error": "Failed quality checks",
                               "issues": publish_blockers(issues)})
                continue
            if key == "posts":
                doc["slug"] = await unique_slug("posts", doc.get("slug") or doc.get("title", ""))
                if doc.get("status") == "published" and not doc.get("published_at"):
                    doc["published_at"] = datetime.now(timezone.utc)
            await db[key].insert_one(doc)
            created += 1
        except HTTPException as exc:
            msg = exc.detail if isinstance(exc.detail, str) else "Validation failed"
            failed.append({"row": index, "error": msg})
        except ValidationError as exc:
            summary = "; ".join(err.get("msg", "Invalid field") for err in exc.errors()[:5]) or "Validation failed"
            failed.append({"row": index, "error": summary})
        except DuplicateKeyError:
            failed.append({"row": index, "error": "An item with this identifier already exists."})
        except Exception:  # noqa: BLE001 — one bad row must not abort the import
            logger.exception("v1_import unexpected error on resource=%s row=%d", key, index)
            failed.append({"row": index, "error": "Internal error processing row."})
    if created:
        await invalidate_public_cache(key, *(["stats", "publications"] if key == "members" else []))
    await audit_api_key("import", principal, key, None, {"created": created, "failed": len(failed)})
    return {"created": created, "failed": failed}


@router.get("/v1-docs/openapi")
async def v1_openapi():
    """Hand-written OpenAPI 3.1 description of the public v1 API (key-scoped)."""
    resources = sorted(V1_READ)
    return {
        "openapi": "3.1.0",
        "info": {
            "title": "TNL Studio Public API",
            "version": "1.0.0",
            "description": ("Read published laboratory content, and publish News and Members from "
                            "automation scripts. Authenticate with an `X-API-Key` header. Read keys "
                            "can only read; write keys can also read and create. Keys may have an "
                            "optional `expires_at`. Bulk imports accept at most 200 items."),
        },
        "servers": [{"url": "/api"}],
        "components": {
            "securitySchemes": {"ApiKeyAuth": {"type": "apiKey", "in": "header", "name": "X-API-Key"}},
        },
        "security": [{"ApiKeyAuth": []}],
        "paths": {
            "/v1/{resource}": {
                "get": {
                    "summary": "List published items",
                    "parameters": [
                        {"name": "resource", "in": "path", "required": True,
                         "schema": {"type": "string", "enum": resources}},
                        {"name": "limit", "in": "query", "schema": {"type": "integer", "default": 50, "maximum": 100}},
                        {"name": "offset", "in": "query", "schema": {"type": "integer", "default": 0}},
                    ],
                    "responses": {"200": {"description": "A page of items"},
                                  "401": {"description": "Missing or invalid key"}},
                },
                "post": {
                    "summary": "Create an item (write scope; news and members only)",
                    "parameters": [{"name": "resource", "in": "path", "required": True,
                                    "schema": {"type": "string", "enum": ["news", "members"]}}],
                    "responses": {"201": {"description": "Created"},
                                  "403": {"description": "Key lacks the write scope"},
                                  "422": {"description": "Validation or quality-gate failure"}},
                },
            },
            "/v1/{resource}/{id}": {
                "get": {
                    "summary": "Fetch one item by id or slug",
                    "parameters": [
                        {"name": "resource", "in": "path", "required": True,
                         "schema": {"type": "string", "enum": resources}},
                        {"name": "id", "in": "path", "required": True, "schema": {"type": "string"}},
                    ],
                    "responses": {"200": {"description": "The item"}, "404": {"description": "Not found"}},
                },
            },
            "/v1/{resource}/import": {
                "post": {
                    "summary": "Bulk import items from JSON (write scope)",
                    "requestBody": {"required": True, "content": {"application/json": {"schema": {
                        "type": "object", "properties": {"items": {"type": "array", "maxItems": 200, "items": {"type": "object"}}},
                        "required": ["items"]}}}},
                        "responses": {"200": {"description": "Per-row import result"},
                                  "422": {"description": "More than 200 items"}},
                },
            },
        },
    }
