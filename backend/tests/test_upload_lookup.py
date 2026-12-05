"""Indexed uploads retain the same denial rules as legacy attachment references."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from mongomock_motor import AsyncMongoMockClient

from lib import privacy
from lib.db import INDEXES

pytestmark = pytest.mark.asyncio


async def test_indexed_lookup_does_not_iterate_unrelated_new_registrations(monkeypatch):
    isolated = AsyncMongoMockClient()["upload_lookup_only"]
    key = "uploads/target.pdf"
    await isolated.registrations.insert_many([
        {"id": f"unrelated-{i}", "attachment_keys": [f"uploads/{i}.pdf"], "data": {}}
        for i in range(10_000)
    ] + [{"id": "target", "attachment_keys": [key], "created_at": datetime.now(timezone.utc),
          "data": {"f_proof": {"url": "/api/media-files/" + key}}},
         {"id": "legacy", "data": {"f_name": "Legacy without attachments"}}])
    visited = []

    def find(query, projection):
        async def records():
            async for record in isolated.registrations.find(query, projection):
                visited.append(record["_id"])
                yield record
        return records()

    monkeypatch.setattr(privacy.database, "db", SimpleNamespace(
        registrations=SimpleNamespace(find=find), privacy_jobs=isolated.privacy_jobs))
    monkeypatch.setattr("lib.settings.get_settings", AsyncMock(return_value={"retention_days": 90}))
    assert await privacy.upload_is_servable(key)
    assert len(visited) == 2
    index = next(m.document for m in INDEXES["registrations"] if m.document["name"] == "registration_attachment_keys")
    assert list(index["key"].items()) == [("attachment_keys", 1)]


@pytest.mark.parametrize("legacy_block", ["privacy_pending", "anonymized", "expired"])
async def test_indexed_match_cannot_bypass_a_blocked_shared_legacy_reference(mock_db, legacy_block):
    key = "uploads/shared-indexed-" + legacy_block + ".pdf"
    reference = {"f_proof": {"url": "/api/media-files/" + key}}
    now = datetime.now(timezone.utc)
    await mock_db.registrations.insert_one({"id": "indexed-" + legacy_block, "attachment_keys": [key],
                                           "data": reference, "created_at": now})
    blocked = {"id": "legacy-" + legacy_block, "data": reference, "created_at": now}
    if legacy_block == "expired":
        blocked["created_at"] = now - timedelta(days=365)
    else:
        blocked[legacy_block] = True
    await mock_db.registrations.insert_one(blocked)
    assert not await privacy.upload_is_servable(key)


async def test_new_registration_indexes_upload_intent_before_file_write(async_client, mock_db, policy_fields,
                                                                       monkeypatch, tmp_path):
    monkeypatch.setenv("MEDIA_DIR", str(tmp_path))
    await mock_db.events.insert_one({"id": "indexed-upload-event", "slug": "indexed-upload-event",
        "title": "Upload fixture", "status": "published", "capacity": 0,
        "start_date": "2099-01-01", "end_date": "2099-01-02", "registration_deadline": "2099-01-02",
        "reg_open_date": "2000-01-01", "registration_open": True,
        "form_fields": [{"label": "Proof", "type": "file", "required": True}]})
    response = await async_client.post("/registrations/indexed-upload-event",
        data={**policy_fields, "consent": "1"}, files={"f_proof": ("proof.pdf", b"%PDF-test", "application/pdf")})
    assert response.status_code == 200, response.text
    row = await mock_db.registrations.find_one({"id": response.json()["id"]})
    assert row["attachment_keys"] == privacy.upload_keys(row)
    assert len(row["attachment_keys"]) == 1
    assert (tmp_path / row["attachment_keys"][0]).is_file()
