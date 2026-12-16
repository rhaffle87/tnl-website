"""Regression tests for confirmed Stage 2 audit bug fixes."""

from datetime import date, datetime, timedelta, timezone
from uuid import uuid4

import httpx
import pytest
from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError

import lib.db
import lib.mailer


def _open_event(slug: str) -> dict:
    today = date.today()
    return {
        "id": str(uuid4()),
        "slug": slug,
        "title": "Audit Regression Event",
        "title_id": "Acara Uji Regresi",
        "type": "training",
        "status": "published",
        "capacity": 10,
        "price": 0,
        "start_date": str(today + timedelta(days=10)),
        "end_date": str(today + timedelta(days=11)),
        "reg_open_date": str(today - timedelta(days=2)),
        "reg_close_date": str(today + timedelta(days=5)),
        "form_fields": [{"type": "text", "label": "Full name", "required": True, "options": []}],
    }


@pytest.mark.asyncio
async def test_registration_rejects_upload_file_honeypot_and_turnstile_failures(
    async_client, mock_db, monkeypatch, policy_fields
):
    ev = _open_event(f"audit-reg-{uuid4().hex[:6]}")
    await mock_db.events.insert_one(ev)
    try:
        honeypot_file_res = await async_client.post(
            f"/registrations/{ev['id']}",
            data={**policy_fields, "consent": "1", "f_full-name": "Test Participant"},
            files={"company_website": ("trap.txt", b"bot", "text/plain")},
        )
        assert honeypot_file_res.status_code == 400

        repeated_honeypot_res = await async_client.post(
            f"/registrations/{ev['id']}",
            data={**policy_fields, "consent": "1", "f_full-name": "Test Participant"},
            files=[
                ("company_website", (None, "")),
                ("company_website", (None, "bot@spam.test")),
            ],
        )
        assert repeated_honeypot_res.status_code == 400

        monkeypatch.setenv("TURNSTILE_SECRET_KEY", "test-turnstile-secret")
        turnstile_file_res = await async_client.post(
            f"/registrations/{ev['id']}",
            data={**policy_fields, "consent": "1", "f_full-name": "Test Participant"},
            files={"cf-turnstile-response": ("token.txt", b"tok", "text/plain")},
        )
        assert turnstile_file_res.status_code == 400

        class _FailingClient:
            def __init__(self, *args, **kwargs):
                pass

            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            async def post(self, *args, **kwargs):
                raise httpx.ConnectError("Turnstile unreachable")

        monkeypatch.setattr("routers.public.httpx.AsyncClient", _FailingClient)
        connect_err_res = await async_client.post(
            f"/registrations/{ev['id']}",
            data={
                **policy_fields,
                "consent": "1",
                "f_full-name": "Test Participant",
                "cf-turnstile-response": "tok",
            },
        )
        assert connect_err_res.status_code == 503

        class _NonJsonClient(_FailingClient):
            async def post(self, *args, **kwargs):
                req = httpx.Request("POST", "https://challenges.cloudflare.com/turnstile/v0/siteverify")
                return httpx.Response(502, text="<html>Bad Gateway</html>", request=req)

        monkeypatch.setattr("routers.public.httpx.AsyncClient", _NonJsonClient)
        bad_gateway_res = await async_client.post(
            f"/registrations/{ev['id']}",
            data={
                **policy_fields,
                "consent": "1",
                "f_full-name": "Test Participant",
                "cf-turnstile-response": "tok",
            },
        )
        assert bad_gateway_res.status_code == 503

        class _InvalidJson200Client(_FailingClient):
            async def post(self, *args, **kwargs):
                req = httpx.Request("POST", "https://challenges.cloudflare.com/turnstile/v0/siteverify")
                return httpx.Response(200, text="<html>Not JSON</html>", request=req)

        monkeypatch.setattr("routers.public.httpx.AsyncClient", _InvalidJson200Client)
        bad_json_res = await async_client.post(
            f"/registrations/{ev['id']}",
            data={
                **policy_fields,
                "consent": "1",
                "f_full-name": "Test Participant",
                "cf-turnstile-response": "tok",
            },
        )
        assert bad_json_res.status_code == 503

        class _StringFalseClient(_FailingClient):
            async def post(self, *args, **kwargs):
                req = httpx.Request("POST", "https://challenges.cloudflare.com/turnstile/v0/siteverify")
                return httpx.Response(200, json={"success": "false"}, request=req)

        monkeypatch.setattr("routers.public.httpx.AsyncClient", _StringFalseClient)
        string_false_res = await async_client.post(
            f"/registrations/{ev['id']}",
            data={
                **policy_fields,
                "consent": "1",
                "f_full-name": "Test Participant",
                "cf-turnstile-response": "tok",
            },
        )
        assert string_false_res.status_code == 400
    finally:
        await mock_db.events.delete_one({"id": ev["id"]})


@pytest.mark.asyncio
async def test_patch_activities_and_events_handles_null_gallery_item_url(async_client, mock_db, admin_headers):
    act_id = f"act-{uuid4().hex[:8]}"
    ev_id = f"ev-{uuid4().hex[:8]}"
    await mock_db.activities.insert_one({
        "id": act_id,
        "title": "Telemetry Workshop",
        "title_id": "Lokakarya Telemetri",
        "category": "academic",
        "summary": "Hands-on wireless telemetry workshop for undergraduate assistants.",
        "summary_id": "Lokakarya telemetri nirkabel untuk asisten laboratorium.",
        "images": [{"url": None, "caption": "Stale"}, {"url": "/api/media-files/act-ok.webp"}],
        "status": "draft",
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc),
    })
    await mock_db.events.insert_one({
        **_open_event(f"audit-doc-{uuid4().hex[:6]}"),
        "id": ev_id,
        "status": "draft",
        "documentation": [{"url": None}, {"url": "/api/media-files/ev-ok.webp"}],
    })
    try:
        act_res = await async_client.patch(
            f"/admin/content/activities/{act_id}",
            json={"gallery_images": ["/api/media-files/act-ok.webp"]},
            headers=admin_headers,
        )
        assert act_res.status_code == 200, act_res.text

        ev_res = await async_client.patch(
            f"/admin/content/events/{ev_id}",
            json={"gallery_images": ["/api/media-files/ev-ok.webp"]},
            headers=admin_headers,
        )
        assert ev_res.status_code == 200, ev_res.text
    finally:
        await mock_db.activities.delete_one({"id": act_id})
        await mock_db.events.delete_one({"id": ev_id})


@pytest.mark.asyncio
async def test_mailer_duplicate_key_fallback_and_reconcile_without_delivered_at(mock_db, monkeypatch):
    monkeypatch.setenv("SMTP_HOST", "")
    monkeypatch.setenv("UPLOAD_SIGNING_SECRET", "audit-mailer-test-secret-key-0001")

    notif_id = f"notif-{uuid4().hex[:8]}"
    msg_id = f"msg-{uuid4().hex[:8]}"
    job_id = f"job-{uuid4().hex[:8]}"

    class _DupOutbox:
        async def insert_one(self, *args, **kwargs):
            raise DuplicateKeyError("dup")

        async def find_one(self, *args, **kwargs):
            return None

    class _FakeDb:
        def __init__(self, real_db):
            self._real_db = real_db
            self.outbox = _DupOutbox()

        def __getattr__(self, name):
            return getattr(self._real_db, name)

    monkeypatch.setattr(lib.mailer.database, "db", _FakeDb(mock_db))
    with pytest.raises(HTTPException) as exc_info:
        await lib.mailer.send_email(
            to="participant@example.com",
            subject="Registration Update",
            html="<p>Confirmed</p>",
            notification_id=notif_id,
        )
    assert exc_info.value.status_code == 409

    monkeypatch.setattr(lib.mailer.database, "db", mock_db)

    created_ts = datetime(2026, 12, 1, 10, 0, tzinfo=timezone.utc)
    await mock_db.outbox.insert_one({
        "id": job_id,
        "status": "delivered",
        "message_id": msg_id,
        "created_at": created_ts,
    })
    await mock_db.messages.insert_one({
        "id": msg_id,
        "status": "new",
        "reply_notification_id": job_id,
        "created_at": datetime.now(timezone.utc),
    })
    try:
        await lib.mailer.reconcile_reply_delivery()
        reconciled = await mock_db.messages.find_one({"id": msg_id})
        assert reconciled is not None
        assert reconciled["status"] == "replied"
        assert reconciled["reply_delivery"] == "delivered"
        first_replied_at = reconciled.get("replied_at")
        assert first_replied_at == created_ts.replace(tzinfo=None) or first_replied_at == created_ts

        await lib.mailer.reconcile_reply_delivery()
        reconciled_again = await mock_db.messages.find_one({"id": msg_id})
        assert reconciled_again is not None
        assert reconciled_again.get("replied_at") == first_replied_at
    finally:
        await mock_db.outbox.delete_one({"id": job_id})
        await mock_db.messages.delete_one({"id": msg_id})


@pytest.mark.asyncio
async def test_figma_status_uses_configured_public_base_url(async_client, admin_headers, mock_db, monkeypatch):
    monkeypatch.setenv("PUBLIC_SITE_URL", "https://staging.labtnl.site/")
    res = await async_client.get("/admin/figma/status", headers=admin_headers)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["endpoint_sync_frame"] == "https://staging.labtnl.site/api/admin/figma/sync-frame"
    assert body["endpoint_import_tokens"] == "https://staging.labtnl.site/api/admin/figma/import-tokens"

    monkeypatch.delenv("PUBLIC_SITE_URL", raising=False)
    monkeypatch.delenv("APP_URL", raising=False)
    fallback_res = await async_client.get("/admin/figma/status", headers=admin_headers)
    assert fallback_res.status_code == 200
    assert fallback_res.json()["endpoint_sync_frame"] == "https://labtnl.site/api/admin/figma/sync-frame"

    prev_settings = await mock_db.settings.find_one({"id": "settings"})
    await mock_db.settings.update_one(
        {"id": "settings"},
        {"$set": {"figma_sync_token_hash": "hash-non-ascii-\u00e9"}},
        upsert=True,
    )
    try:
        non_ascii_res = await async_client.post(
            "/admin/figma/import-tokens",
            json={"tokens": {}},
            headers={"X-Figma-Token": "tok-ascii"},
        )
        assert non_ascii_res.status_code == 401
    finally:
        if prev_settings and "figma_sync_token_hash" in prev_settings:
            await mock_db.settings.update_one(
                {"id": "settings"},
                {"$set": {"figma_sync_token_hash": prev_settings["figma_sync_token_hash"]}},
            )
        else:
            await mock_db.settings.update_one({"id": "settings"}, {"$unset": {"figma_sync_token_hash": ""}})


@pytest.mark.asyncio
async def test_settings_update_rejects_unsafe_url_schemes_and_allows_valid_values(async_client, admin_headers):
    for bad_payload in (
        {"contact": {"maps_url": "javascript:alert(1)"}},
        {"social": {"linkedin": "//evil.test/in/tnl"}},
        {"logo_url": "javascript:alert(1)"},
        {"seo": {"og_image_url": "data:text/html,<script>alert(1)</script>"}},
    ):
        res = await async_client.put("/admin/settings", json=bad_payload, headers=admin_headers)
        assert res.status_code == 422, f"Expected 422 for {bad_payload}, got {res.status_code}"

    from models.core import SettingsUpdate

    ok_model = SettingsUpdate(
        logo_url="/assets/brand/tnl-logo.png",
        social={"instagram": "@tnlab_its", "linkedin": "https://www.linkedin.com/company/tnl-its/"},
    )
    assert ok_model.logo_url == "/assets/brand/tnl-logo.png"
    assert ok_model.social is not None
    assert ok_model.social.instagram == "@tnlab_its"

    prev_settings = await async_client.get("/admin/settings", headers=admin_headers)
    prev_logo = prev_settings.json().get("logo_url", "")
    clear_res = await async_client.put("/admin/settings", json={"logo_url": ""}, headers=admin_headers)
    assert clear_res.status_code == 200, clear_res.text
    assert clear_res.json().get("logo_url", "") == ""
    await async_client.put("/admin/settings", json={"logo_url": prev_logo or ""}, headers=admin_headers)


@pytest.mark.asyncio
async def test_get_theme_recovers_from_corrupt_token_values(async_client, admin_headers, mock_db):
    import re

    prev = await mock_db.settings.find_one({"id": "settings"})
    await mock_db.settings.update_one(
        {"id": "settings"},
        {
            "$set": {
                "theme.draft.color_body": "",
                "theme.draft.color_surface": "not-a-hex",
                "theme.published.color_body": "#not-a-hex",
                "theme.published.color_surface": "",
            }
        },
        upsert=True,
    )
    try:
        res = await async_client.get("/admin/theme", headers=admin_headers)
        assert res.status_code == 200, res.text
        data = res.json()
        hex_re = r"#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})"
        assert re.fullmatch(hex_re, data["draft"]["color_body"])
        assert re.fullmatch(hex_re, data["draft"]["color_surface"])
        assert re.fullmatch(hex_re, data["published"]["color_body"])
        assert re.fullmatch(hex_re, data["published"]["color_surface"])
    finally:
        if prev and "theme" in prev:
            await mock_db.settings.update_one({"id": "settings"}, {"$set": {"theme": prev["theme"]}})


@pytest.mark.asyncio
async def test_registrar_formula_hyperlink_and_fenced_certificate_issue(async_client, admin_headers, mock_db):
    from routers.registrar import _formula_safe, _is_safe_hyperlink

    assert _formula_safe(" =SUM(A1)") == "' =SUM(A1)"
    assert _formula_safe("\n=CMD()") == "'\n=CMD()"
    assert _is_safe_hyperlink("https://labtnl.site/file.pdf") is True
    assert _is_safe_hyperlink("/api/media-files/file.pdf") is True
    assert _is_safe_hyperlink("//evil.example/share") is False
    assert _is_safe_hyperlink("/\\evil.example\\share") is False

    ev = _open_event(f"cert-fence-{uuid4().hex[:6]}")
    ev["start_date"] = ""
    reg_anon = {
        "id": f"reg-anon-{uuid4().hex[:6]}",
        "event_id": ev["id"],
        "status": "attended",
        "anonymized": True,
        "data": {"f_full-name": "Anon User"},
        "created_at": datetime.now(timezone.utc),
    }
    reg_ok = {
        "id": f"reg-ok-{uuid4().hex[:6]}",
        "event_id": ev["id"],
        "status": "attended",
        "anonymized": False,
        "data": {"f_full-name": "Valid User"},
        "created_at": datetime.now(timezone.utc),
    }
    await mock_db.events.insert_one(ev)
    await mock_db.registrations.insert_many([reg_anon, reg_ok])
    try:
        res = await async_client.post(
            "/admin/registrations/issue-certificates",
            json={"event_id": ev["id"]},
            headers=admin_headers,
        )
        assert res.status_code == 200, res.text
        assert res.json()["issued"] == 1
        stored_anon = await mock_db.registrations.find_one({"id": reg_anon["id"]})
        stored_ok = await mock_db.registrations.find_one({"id": reg_ok["id"]})
        assert stored_anon is not None and not stored_anon.get("certificate_code")
        assert stored_ok is not None and len(stored_ok["certificate_code"].split("-")[-1]) == 8
    finally:
        await mock_db.registrations.delete_many({"event_id": ev["id"]})
        await mock_db.events.delete_one({"id": ev["id"]})


@pytest.mark.asyncio
async def test_v1_import_does_not_leak_internal_exceptions(async_client, mock_db, monkeypatch):
    from routers.apiv1 import hash_key

    raw_key = f"tnl_v1_{uuid4().hex}"
    key_id = f"key-{uuid4().hex[:8]}"
    await mock_db.api_keys.insert_one({
        "id": key_id,
        "name": "audit-import-test",
        "scopes": ["write"],
        "key_hash": hash_key(raw_key),
        "prefix": raw_key[:12],
        "active": True,
        "calls": 0,
        "created_at": datetime.now(timezone.utc),
        "last_used_at": None,
    })

    async def _boom(*args, **kwargs):
        raise RuntimeError("secret-db-driver-dsn-leak")

    monkeypatch.setattr("routers.apiv1._apply_gates", _boom)
    try:
        res = await async_client.post(
            "/v1/posts/import",
            json={"items": [{"title": "Import Row Test", "slug": "import-row-test", "body": "<p>Body</p>", "status": "draft"}]},
            headers={"X-API-Key": raw_key},
        )
        assert res.status_code == 200, res.text
        failed = res.json()["failed"]
        assert len(failed) == 1
        assert "secret-db-driver-dsn-leak" not in failed[0]["error"]
        assert failed[0]["error"] == "Internal error processing row."
    finally:
        await mock_db.api_keys.delete_one({"id": key_id})


@pytest.mark.asyncio
async def test_seo_rollback_mtime_and_performance_zero_count(async_client, admin_headers, mock_db, monkeypatch, tmp_path):
    import os
    import time
    from routers import seo

    idx = tmp_path / "index.html"
    idx.write_text("<html>v2</html>", encoding="utf-8")
    now = time.time()
    os.utime(idx, (now, now))
    monkeypatch.setattr(seo, "_CACHED_INDEX_PATH", str(idx))
    monkeypatch.setattr(seo, "_CACHED_INDEX_HTML", None)
    monkeypatch.setattr(seo, "_CACHED_INDEX_MTIME", 0.0)
    assert "v2" in seo.get_base_index_html()

    # Roll back to older mtime (mtime < cached mtime)
    idx.write_text("<html>v1-rollback</html>", encoding="utf-8")
    os.utime(idx, (now - 120, now - 120))
    assert "v1-rollback" in seo.get_base_index_html()

    row_id = f"zero-count-{uuid4().hex[:6]}"
    today_iso = date.today().isoformat()
    await mock_db.performance_daily.insert_one({
        "_id": row_id,
        "day": today_iso,
        "metric": "LCP",
        "page_kind": "home",
        "device": "desktop",
        "count": 0,
        "sum": 0,
        "buckets": None,
        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
    })
    try:
        res = await async_client.get("/admin/performance", headers=admin_headers)
        assert res.status_code == 200, res.text
        matched = [r for r in res.json()["rows"] if r["day"] == today_iso and r["count"] == 0]
        assert matched and matched[0]["mean"] == 0.0
    finally:
        await mock_db.performance_daily.delete_one({"_id": row_id})


@pytest.mark.asyncio
async def test_post_editorial_portal_fields_and_url_validation(async_client, mock_db):
    from fastapi import HTTPException
    from models.content import Post
    from routers.content import _validate_content

    post = Post(
        title="Multibeam Radar in IEEE Access",
        subtitle="Editorial subtitle for IEEE dispatch",
        subtitle_id="Subjudul editorial riset radar",
        hero_image="https://cdn.labtnl.site/hero.jpg",
        hero_position="top",
        portal_accent="sage",
        gallery_images=["/api/media-files/posts/fig1.jpg"],
        source_url="https://doi.org/10.1109/ACCESS.2026.1234",
        source_label="IEEE Access",
        featured=True,
        published_at="2026-11-10",
    )
    assert post.published_at == datetime(2026, 11, 10, tzinfo=timezone.utc)
    assert post.hero_position == "top"
    assert post.portal_accent == "sage"
    assert post.featured is True

    blank_date_post = Post(title="Draft without date", published_at="   ")
    assert blank_date_post.published_at is None

    for bad_field in ("cover_url", "hero_image", "source_url"):
        with pytest.raises(HTTPException) as exc:
            _validate_content("posts", {"title": "Unsafe URL", bad_field: "javascript:alert(1)"})
        assert exc.value.status_code == 422

    with pytest.raises(HTTPException) as exc_gal:
        _validate_content("posts", {"title": "Unsafe Gallery", "gallery_images": ["javascript:alert(2)"]})
    assert exc_gal.value.status_code == 422

    legacy_id = f"legacy-id-{uuid4().hex[:6]}"
    legacy_slug = f"legacy-post-{uuid4().hex[:6]}"
    await mock_db.posts.insert_one({
        "id": legacy_id,
        "slug": legacy_slug,
        "title": "Legacy Post",
        "body": "<p>Legacy body</p>",
        "category": "Research",
        "status": "published",
        "published_at": datetime.now(timezone.utc),
    })
    try:
        res = await async_client.get(f"/public/posts/{legacy_slug}")
        assert res.status_code == 200, res.text
        assert res.json()["title"] == "Legacy Post"

        # Lookup by id also resolves cleanly when draft edits change slug.
        res_by_id = await async_client.get(f"/public/posts/{legacy_id}")
        assert res_by_id.status_code == 200
        assert res_by_id.json()["id"] == legacy_id
    finally:
        await mock_db.posts.delete_one({"id": legacy_id})


@pytest.mark.asyncio
async def test_v1_posts_sanitize_urls_and_preserve_publish_time(async_client, admin_headers, mock_db):
    from routers.apiv1 import hash_key

    raw_key = f"tnl_v1_{uuid4().hex}"
    key_id = f"key-{uuid4().hex[:8]}"
    await mock_db.api_keys.insert_one({
        "id": key_id,
        "name": "post-url-guard-key",
        "scopes": ["write"],
        "key_hash": hash_key(raw_key),
        "prefix": raw_key[:12],
        "active": True,
        "calls": 0,
        "created_at": datetime.now(timezone.utc),
        "last_used_at": None,
    })
    post_id = f"post-time-{uuid4().hex[:8]}"
    exact_pub = datetime(2026, 11, 10, 14, 30, 0, tzinfo=timezone.utc)
    await mock_db.posts.insert_one({
        "id": post_id,
        "slug": post_id,
        "title": "Time Preserved Post",
        "body": "<p>Body</p>",
        "category": "Research",
        "status": "draft",
        "published_at": exact_pub,
        "created_at": exact_pub,
        "updated_at": exact_pub,
    })
    try:
        bad_create = await async_client.post(
            "/v1/posts",
            json={"title": "Bad", "body": "<p>x</p>", "hero_image": "javascript:alert(1)", "status": "draft"},
            headers={"X-API-Key": raw_key},
        )
        assert bad_create.status_code == 422

        bad_import = await async_client.post(
            "/v1/posts/import",
            json={"items": [{"title": "Bad Import", "body": "<p>x</p>", "source_url": "javascript:alert(2)", "status": "draft"}]},
            headers={"X-API-Key": raw_key},
        )
        assert bad_import.status_code == 200
        assert len(bad_import.json()["failed"]) == 1

        patch_res = await async_client.patch(
            f"/admin/content/posts/{post_id}",
            json={"title": "Time Preserved Updated", "published_at": "2026-11-10"},
            headers=admin_headers,
        )
        assert patch_res.status_code == 200, patch_res.text
        assert patch_res.json()["published_at"].startswith("2026-11-10T14:30:00")
    finally:
        await mock_db.api_keys.delete_one({"id": key_id})
        await mock_db.posts.delete_one({"id": post_id})


def test_auth_app_link_prefers_public_site_url_and_flow_cookie_uses_shared_secure(monkeypatch):
    from fastapi import Response
    from routers.auth import _app_link
    from routers.google_auth import _flow_cookie

    monkeypatch.setenv("PUBLIC_SITE_URL", "https://labtnl.site/")
    monkeypatch.setenv("APP_URL", "http://internal.local")
    assert _app_link("/admin/accept-invite") == "https://labtnl.site/admin/accept-invite"

    monkeypatch.delenv("PUBLIC_SITE_URL", raising=False)
    assert _app_link("/admin/accept-invite") == "http://internal.local/admin/accept-invite"

    monkeypatch.delenv("COOKIE_SECURE", raising=False)
    monkeypatch.setenv("PUBLIC_SITE_URL", "https://labtnl.site")
    resp = Response()
    _flow_cookie(resp, "tnl_google_state", "val", 60)
    header = resp.headers.get("set-cookie", "").lower()
    assert "secure" in header


@pytest.mark.asyncio
async def test_csv_export_audits_and_sets_no_store_and_redacts_webhook(async_client, admin_cookies, mock_db):
    from routers.content import PRIVATE_FIELDS

    assert "spreadsheet_webhook_url" in PRIVATE_FIELDS["events"]
    res = await async_client.get("/admin/content/members/export/csv", cookies=admin_cookies)
    assert res.status_code == 200
    assert "no-store" in (res.headers.get("cache-control") or "")
    entry = await mock_db.audit_log.find_one({"action": "export", "resource": "members"}, sort=[("created_at", -1)])
    assert entry is not None and entry["detail"]["format"] == "csv"


@pytest.mark.asyncio
async def test_seed_fails_closed_when_public_site_url_unset_or_spoofed(monkeypatch):
    import sys
    import seed

    monkeypatch.setattr(sys, "argv", ["seed.py"])
    monkeypatch.delenv("PUBLIC_SITE_URL", raising=False)
    with pytest.raises(SystemExit):
        await seed.main()

    monkeypatch.setenv("PUBLIC_SITE_URL", "https://localhost.attacker.example")
    with pytest.raises(SystemExit):
        await seed.main()


@pytest.mark.asyncio
async def test_media_upload_rate_limits_and_cleans_orphan_files_on_db_error(
    async_client, admin_cookies, monkeypatch, tmp_path
):
    from routers import media as media_router

    monkeypatch.setenv("MEDIA_DIR", str(tmp_path))
    monkeypatch.setattr("lib.storage.MEDIA_DIR", tmp_path)
    calls: list[str] = []

    async def fake_rate_limit(ns, key, limit, window):
        calls.append(ns)

    class _FailMediaDb:
        class media:
            @staticmethod
            async def insert_one(_doc):
                raise RuntimeError("simulated db outage")

    monkeypatch.setattr(media_router, "rate_limit_async", fake_rate_limit)
    monkeypatch.setattr(media_router, "db", _FailMediaDb())

    png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
    with pytest.raises(RuntimeError, match="simulated db outage"):
        await async_client.post(
            "/admin/media",
            data={"alt": "Orphan cleanup check", "folder": "general", "optimize": "false"},
            files={"file": ("tiny.png", png, "image/png")},
            cookies=admin_cookies,
        )
    assert calls == ["admin_upload"]
    stored_files = [p for p in tmp_path.rglob("*") if p.is_file()]
    assert stored_files == []


def test_pdf_safe_supports_contextual_fallbacks():
    from routers.public import _pdf_safe

    assert _pdf_safe("日本語", fallback="") == ""
    assert _pdf_safe("日本語", fallback="Event") == "Event"
    assert _pdf_safe("日本語", fallback="ITS Surabaya") == "ITS Surabaya"
    assert _pdf_safe("2026\u201412\u201315", fallback="") == "2026-12-15"


@pytest.mark.asyncio
async def test_seed_has_no_assistant_pii_and_cleanup_moves_personal_emails(mock_db, tmp_path):
    import seed
    from lib.cleanup_member_personal_emails import cleanup_assistant_public_emails

    for _name, nrp, _batch, _photo, _pos, _label, _div, email, _ig in seed.ACTIVE_ASSISTANTS_2026:
        assert nrp == ""
        assert email == ""

    mid = "assistant-gmail-cleanup"
    await mock_db.members.insert_one({
        "id": mid,
        "name": "Assistant Cleanup",
        "role": "assistant",
        "email_public": "assistant.personal@gmail.com",
        "email_personal": "",
        "draft": {"email_public": "assistant.draft@gmail.com", "email_personal": ""},
    })

    dry = await cleanup_assistant_public_emails(mock_db, apply=False, backup_dir=tmp_path)
    assert dry == {"matched": 1, "updated": 0, "applied": False}
    assert (await mock_db.members.find_one({"id": mid}))["email_public"] == "assistant.personal@gmail.com"

    applied = await cleanup_assistant_public_emails(mock_db, apply=True, backup_dir=tmp_path)
    assert applied["applied"] is True and applied["updated"] == 1
    assert applied["backup"]
    stored = await mock_db.members.find_one({"id": mid})
    assert stored["email_public"] == ""
    assert stored["email_personal"] == "assistant.personal@gmail.com"
    assert stored["draft"]["email_public"] == ""
    assert stored["draft"]["email_personal"] == "assistant.draft@gmail.com"


@pytest.mark.asyncio
async def test_retention_preserves_minimal_certificate_ledger_while_erasing_registration_pii(async_client, mock_db):
    from datetime import datetime, timedelta, timezone
    from uuid import uuid4
    from lib.certificates import backfill_certificates
    from lib.privacy import request_erasure, run_retention_sweep

    ev_id = "cert-ret-" + uuid4().hex[:6]
    await mock_db.events.insert_one({
        "id": ev_id, "slug": ev_id, "title": "Retention Certificate Workshop",
        "status": "published", "start_date": "2026-01-10",
    })
    code = "TNL-2026-TRA-" + uuid4().hex[:6].upper()
    reg_id = str(uuid4())
    await mock_db.registrations.insert_one({
        "id": reg_id,
        "event_id": ev_id,
        "event_title": "Retention Certificate Workshop",
        "status": "attended",
        "email": "retain.cert@example.org",
        "nim": "5024200123",
        "notes": "Sensitive note",
        "data": {"f_full-name": "Citra Lestari", "f_email": "retain.cert@example.org"},
        "certificate_code": code,
        "certificate_issued_at": datetime.now(timezone.utc) - timedelta(days=120),
        "created_at": datetime.now(timezone.utc) - timedelta(days=120),
    })

    # Retention sweep automatically preserves minimal verification ledger while wiping PII
    await run_retention_sweep()
    stored = await mock_db.registrations.find_one({"id": reg_id})
    assert stored["anonymized"] is True
    assert stored["email"] == "" and stored["nim"] == "" and stored["notes"] == ""
    assert stored["data"] == {"f_full-name": "[anonymized]"}
    cert_row = await mock_db.certificates.find_one({"code": code})
    assert cert_row is not None
    assert "retain.cert@example.org" not in str(cert_row)
    assert "5024200123" not in str(cert_row)

    verify = await async_client.get(f"/verify/{code}")
    assert verify.status_code == 200 and verify.json()["valid"] is True
    assert verify.json()["name"] == "Citra Lestari"
    pdf_res = await async_client.get(f"/certificates/{code}/pdf")
    assert pdf_res.status_code == 200 and pdf_res.content.startswith(b"%PDF")

    # Explicit UU PDP erasure revokes the minimal certificate ledger
    await request_erasure(reg_id, delete=True)
    assert await mock_db.certificates.find_one({"code": code}) is None
    assert (await async_client.get(f"/verify/{code}")).json()["valid"] is False
    assert (await async_client.get(f"/certificates/{code}/pdf")).status_code == 404

    # Backfill dry-run & apply on another valid registration
    code2 = "TNL-2026-TRA-" + uuid4().hex[:6].upper()
    await mock_db.registrations.insert_one({
        "id": str(uuid4()), "event_id": ev_id, "status": "attended",
        "data": {"f_full-name": "Bima Pratama"}, "certificate_code": code2,
        "certificate_issued_at": datetime.now(timezone.utc), "created_at": datetime.now(timezone.utc),
    })
    assert (await backfill_certificates(mock_db, apply=False))["eligible"] >= 1
    assert (await backfill_certificates(mock_db, apply=True))["upserted"] >= 1
    assert await mock_db.certificates.find_one({"code": code2}) is not None


@pytest.mark.asyncio
async def test_delete_uses_content_trash_without_pii_in_audit_log_and_contributor_cannot_read_member_pii(
    async_client, admin_cookies, mock_db
):
    from datetime import datetime, timedelta, timezone
    from uuid import uuid4
    import lib.auth

    member_id = "trash-sec-" + uuid4().hex[:6]
    await mock_db.members.insert_one({
        "id": member_id,
        "name": "Trash Audit Member",
        "role": "assistant",
        "status": "active",
        "published": True,
        "phone": "+6281234567890",
        "email_personal": "secret.member@example.org",
        "nim": "5048231999",
    })

    # Contributor is denied private fields on read, CSV export, and cannot clobber them on patch
    contrib_id = str(uuid4())
    await mock_db.users.insert_one({
        "id": contrib_id, "email": f"contrib-{contrib_id[:6]}@its.ac.id",
        "role": "contributor", "divisions": [], "active": True,
    })
    contrib_cookies = {"tnl_session": await lib.auth.create_session(contrib_id)}

    c_get = await async_client.get(f"/admin/content/members/{member_id}", cookies=contrib_cookies)
    assert c_get.status_code == 200
    for field in ("phone", "email_personal", "nim"):
        assert field not in c_get.json()

    c_csv = await async_client.get("/admin/content/members/export/csv", cookies=contrib_cookies)
    assert c_csv.status_code == 200
    assert "secret.member@example.org" not in c_csv.text
    assert "5048231999" not in c_csv.text

    c_patch = await async_client.patch(
        f"/admin/content/members/{member_id}",
        cookies=contrib_cookies,
        json={"bio": "Updated public bio", "nim": "9999999999", "phone": ""},
    )
    assert c_patch.status_code == 200
    raw_member = await mock_db.members.find_one({"id": member_id})
    assert raw_member["nim"] == "5048231999"
    assert raw_member["phone"] == "+6281234567890"

    # Delete stores snapshot in content_trash (7-day TTL) and keeps raw PII out of audit_log
    del_res = await async_client.delete(f"/admin/content/members/{member_id}", cookies=admin_cookies)
    assert del_res.status_code == 200
    audit_entry = await mock_db.audit_log.find_one(
        {"action": "delete", "resource": "members", "target_id": member_id},
        sort=[("created_at", -1)],
    )
    assert audit_entry is not None
    assert "restore" not in (audit_entry.get("detail") or {})
    assert "secret.member@example.org" not in str(audit_entry)
    assert "5048231999" not in str(audit_entry)
    trash_row = await mock_db.content_trash.find_one({"resource": "members", "item_id": member_id})
    assert trash_row is not None
    assert lib.auth.aware(trash_row["expires_at"]) > datetime.now(timezone.utc) + timedelta(days=6)

    undo_res = await async_client.post(f"/admin/content/members/{member_id}/undo-delete", cookies=admin_cookies)
    assert undo_res.status_code == 200
    assert (await mock_db.members.find_one({"id": member_id}))["email_personal"] == "secret.member@example.org"
    assert await mock_db.content_trash.find_one({"id": trash_row["id"]}) is None


@pytest.mark.asyncio
async def test_public_posts_search_matches_indonesian_fields_and_locale_messages(
    async_client, mock_db, policy_fields
):
    from datetime import date, timedelta
    from uuid import uuid4

    slug = "bilingual-search-" + uuid4().hex[:6]
    await mock_db.posts.insert_one({
        "id": slug,
        "slug": slug,
        "status": "published",
        "title": "English Optical Paper",
        "title_id": "Kajian Serat Optik Nusantara",
        "excerpt": "Short optical summary",
        "excerpt_id": "Ringkasan riset fotonik khusus Indonesia",
        "body": "<p>English prose</p>",
        "body_id": "<p>Pembahasan gelombang elektromagnetik lokal</p>",
        "category": "Research",
    })

    try:
        hit_title = await async_client.get("/public/posts", params={"q": "Nusantara"})
        assert hit_title.status_code == 200
        assert any(p["slug"] == slug for p in hit_title.json()["items"])

        hit_body = await async_client.get("/public/posts", params={"q": "elektromagnetik"})
        assert hit_body.status_code == 200
        assert any(p["slug"] == slug for p in hit_body.json()["items"])

        contact_id = await async_client.post("/contact", json={
            "name": "Budi",
            "email": "budi@example.org",
            "subject": "Pertanyaan",
            "message": "Halo tim laboratorium TNL.",
            "consent": True,
            "consent_locale": "id",
            "consent_notice_version": "contact-page-v1",
        })
        assert contact_id.status_code == 200
        assert "Terima kasih" in contact_id.json()["message"]

        contact_en = await async_client.post("/contact", json={
            "name": "Alice",
            "email": "alice@example.org",
            "subject": "Question",
            "message": "Hello TNL laboratory team.",
            "consent": True,
            "consent_locale": "en",
            "consent_notice_version": "contact-page-v1",
        })
        assert contact_en.status_code == 200
        assert "Thank you" in contact_en.json()["message"]

        today = date.today()
        ev_id = "ev-loc-" + uuid4().hex[:6]
        await mock_db.events.insert_one({
            "id": ev_id,
            "slug": ev_id,
            "title": "English Event",
            "title_id": "Acara Bahasa Indonesia",
            "type": "training",
            "status": "published",
            "capacity": 20,
            "start_date": str(today + timedelta(days=5)),
            "end_date": str(today + timedelta(days=6)),
            "reg_open_date": str(today - timedelta(days=1)),
            "reg_close_date": str(today + timedelta(days=3)),
            "form_fields": [
                {"type": "text", "label": "Full name", "label_id": "Nama lengkap", "required": True, "options": []},
                {"type": "email", "label": "Email", "label_id": "Email", "required": True, "options": []},
                {"type": "textarea", "label": "Motivation", "label_id": "Motivasi", "required": True, "options": []},
            ],
        })

        # Indonesian short motivation uses Indonesian error text & localized field label
        short_id = await async_client.post(f"/registrations/{ev_id}", data={
            **policy_fields,
            "consent_locale": "id",
            "consent": "1",
            "f_full-name": "Rudi",
            "f_email": "rudi@example.org",
            "f_motivation": "singkat",
        })
        assert short_id.status_code == 422
        assert any("Motivasi: minimal 15 karakter." in e for e in short_id.json()["detail"]["errors"])

        # Valid EN registration uses English success message
        ok_en = await async_client.post(f"/registrations/{ev_id}", data={
            **policy_fields,
            "consent_locale": "en",
            "consent": "1",
            "f_full-name": "Jane Doe",
            "f_email": "jane@example.org",
            "f_motivation": "Very interested in telecommunications engineering.",
        })
        assert ok_en.status_code == 200
        assert "Registration received" in ok_en.json()["message"]
    finally:
        await mock_db.posts.delete_one({"id": slug})


@pytest.mark.asyncio
async def test_cms_bilingual_search_matches_indonesian_fields(async_client, admin_headers, mock_db):
    tag = uuid4().hex[:6]
    post_id = f"cms-post-{tag}"
    member_id = f"cms-member-{tag}"
    event_id = f"cms-event-{tag}"
    await mock_db.posts.insert_one({
        "id": post_id,
        "slug": post_id,
        "title": "English CMS Headline",
        "title_id": f"Kabar Jaringan Cerdas {tag}",
        "subtitle_id": "Ringkasan subjudul",
        "excerpt_id": "Cuplikan berita bilingual",
        "body_id": "<p>Pembahasan antena 5G ITS</p>",
        "status": "draft",
        "live_status": "draft",
    })
    await mock_db.members.insert_one({
        "id": member_id,
        "name": "Budi Santoso",
        "position_label": "Research Assistant",
        "position_label_id": f"Asisten Peneliti Nirkabel {tag}",
        "division": "Research",
        "division_id": "Divisi Riset",
        "role": "assistant",
        "published": True,
    })
    await mock_db.events.insert_one({
        "id": event_id,
        "slug": event_id,
        "title": "English Event",
        "title_id": "Lokakarya Jaringan",
        "location": "Lab TNL",
        "location_id": f"Gedung Riset Telekomunikasi {tag}",
        "status": "draft",
        "live_status": "draft",
    })
    try:
        res_post = await async_client.get(f"/admin/content/posts?q=Cerdas+{tag}", headers=admin_headers)
        assert res_post.status_code == 200
        assert any(row["id"] == post_id for row in res_post.json()["items"])

        res_member = await async_client.get(f"/admin/content/members?q=Nirkabel+{tag}", headers=admin_headers)
        assert res_member.status_code == 200
        assert any(row["id"] == member_id for row in res_member.json()["items"])

        res_event = await async_client.get(f"/admin/content/events?q=Telekomunikasi+{tag}", headers=admin_headers)
        assert res_event.status_code == 200
        assert any(row["id"] == event_id for row in res_event.json()["items"])
    finally:
        await mock_db.posts.delete_one({"id": post_id})
        await mock_db.members.delete_one({"id": member_id})
        await mock_db.events.delete_one({"id": event_id})






