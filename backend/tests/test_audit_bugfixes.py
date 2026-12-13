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
