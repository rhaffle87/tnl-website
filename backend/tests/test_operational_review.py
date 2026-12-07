import csv
import io
from datetime import datetime, timezone
from unittest.mock import AsyncMock
from uuid import uuid4

import openpyxl
import pytest
from pymongo.errors import AutoReconnect

from lib.consent import current_policy
from lib.settings import invalidate_settings_cache
from routers import public


async def policy_event(db):
    event = {"id": uuid4().hex, "slug": uuid4().hex, "title": "Policy review",
        "status": "published", "capacity": 0, "start_date": "2099-01-01",
        "reg_open_date": "2000-01-01", "registration_deadline": "2099-01-02",
        "registration_open": True, "form_fields": [{"label": "Full name", "type": "text", "required": True}]}
    await db.events.insert_one(event)
    return event


async def test_submission_without_policy_revision_requires_reload(async_client, mock_db):
    event = await policy_event(mock_db)
    response = await async_client.post("/registrations/" + event["id"], data={"f_full-name": "Legacy fixture", "consent": "1"})
    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "consent_policy_changed"
    assert await mock_db.registrations.count_documents({"event_id": event["id"]}) == 0


async def test_policy_edit_during_archive_rejects_before_registration_insert(async_client, mock_db, monkeypatch):
    event = await policy_event(mock_db)
    original = await current_policy()
    archive = public.archive_policy

    async def publish_during_archive(policy):
        await archive(policy)
        await mock_db.pages.update_one({"slug": "privacy"}, {"$set": {"title": "Concurrent " + uuid4().hex}})

    monkeypatch.setattr(public, "archive_policy", publish_during_archive)
    response = await async_client.post("/registrations/" + event["id"], data={
        "f_full-name": "Concurrent fixture", "consent": "1", "consent_policy_revision": original["revision"], "consent_locale": "en"})
    assert response.status_code == 409
    assert await mock_db.registrations.count_documents({"event_id": event["id"]}) == 0


async def test_cached_events_remain_readable_when_policy_database_is_unavailable(async_client, mock_db, monkeypatch):
    event = await policy_event(mock_db)
    path = "/public/events/" + event["id"]
    assert (await async_client.get(path)).status_code == 200
    monkeypatch.setattr(public, "current_policy", AsyncMock(side_effect=AutoReconnect("isolated outage")))
    response = await async_client.get(path)
    assert response.status_code == 200
    assert response.json()["title"] == event["title"]
    assert response.json()["registration_unavailable"] is True
    assert response.json()["registration_policy"] is None
    response = await async_client.get("/public/events")
    assert response.status_code == 200
    assert all(row["registration_unavailable"] and row["registration_policy"] is None for row in response.json())


@pytest.mark.parametrize("expiry", [None, 3600, "partial"])
async def test_collection_and_enable_fail_closed_without_exact_ttl(async_client, mock_db, admin_cookies, expiry):
    await mock_db.performance_daily.drop_index("ttl")
    if expiry is not None:
        options = {"expireAfterSeconds": 0, "partialFilterExpression": {"metric": "LCP"}} if expiry == "partial" else {"expireAfterSeconds": expiry}
        await mock_db.performance_daily.create_index("expires_at", name="ttl", **options)
    try:
        await mock_db.settings.update_one({"id": "settings"}, {"$set": {"web_vitals_enabled": True}})
        invalidate_settings_cache()
        before = await mock_db.performance_daily.count_documents({})
        response = await async_client.post("/public/performance", json={"page_kind": "event", "device": "mobile", "metrics": [{"name": "LCP", "value": 1000}]})
        assert response.status_code == 503
        assert await mock_db.performance_daily.count_documents({}) == before
        await mock_db.settings.update_one({"id": "settings"}, {"$set": {"web_vitals_enabled": False}})
        invalidate_settings_cache()
        response = await async_client.put("/admin/settings", cookies=admin_cookies, json={"web_vitals_enabled": True})
        assert response.status_code == 503
        assert (await mock_db.settings.find_one({"id": "settings"}))["web_vitals_enabled"] is False
    finally:
        info = await mock_db.performance_daily.index_information()
        if "ttl" in info:
            await mock_db.performance_daily.drop_index("ttl")
        await mock_db.performance_daily.create_index("expires_at", name="ttl", expireAfterSeconds=0)


async def test_both_registration_exports_include_consent_evidence(async_client, mock_db, admin_cookies):
    event_id = uuid4().hex
    revision = "a" * 64
    stamp = "2026-12-03T12:00:00+00:00"
    await mock_db.registrations.insert_one({"id": uuid4().hex, "event_id": event_id,
        "created_at": datetime.now(timezone.utc), "status": "accepted", "data": {},
        "consent_timestamp": stamp, "consent_policy_revision": revision,
        "consent_revision_verified": True, "consent_locale": "id"})
    expected_headers = ["consent_timestamp", "consent_policy_revision", "consent_revision_verified", "consent_locale"]
    expected = [stamp, revision, "true", "id"]
    response = await async_client.get("/admin/registrations/export", params={"event_id": event_id}, cookies=admin_cookies)
    assert response.status_code == 200
    rows = list(csv.reader(io.StringIO(response.text)))
    assert rows[0][-4:] == expected_headers
    assert rows[1][-4:] == expected
    response = await async_client.get("/admin/registrations/export-excel", params={"event_id": event_id}, cookies=admin_cookies)
    assert response.status_code == 200
    workbook = openpyxl.load_workbook(io.BytesIO(response.content))
    main_headers = [cell.value for cell in workbook.active[1]]
    assert all(h not in main_headers for h in expected_headers)
    assert "Audit Consent PDP" in workbook.sheetnames
    audit_rows = list(workbook["Audit Consent PDP"].values)
    assert list(audit_rows[0][-4:]) == expected_headers
    assert list(audit_rows[1][-4:]) == expected


@pytest.mark.parametrize("revision,locale", [("", "en"), ("bad-revision", "en"), ("current", None), ("current", "other")])
async def test_registration_requires_revision_and_known_locale(async_client, mock_db, revision, locale):
    event = await policy_event(mock_db)
    policy = await current_policy()
    data = {"f_full-name": "Contract fixture", "consent": "1", "consent_policy_revision": policy["revision"] if revision == "current" else revision}
    if locale is not None:
        data["consent_locale"] = locale
    response = await async_client.post("/registrations/" + event["id"], data=data)
    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "consent_policy_changed"
    assert await mock_db.registrations.count_documents({"event_id": event["id"]}) == 0
