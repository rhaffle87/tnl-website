from copy import deepcopy
from types import SimpleNamespace

import pytest

from scripts.backfill_registration_metadata import backfill_registration_metadata, metadata_patch, parse_args


def test_metadata_patch_preserves_original_consent_and_signed_urls():
    row = {"consent": True, "consent_timestamp": "2025-01-01", "data": {
        "proof": {"url": "/api/media-files/uploads/proof.png?sig=original"}}}
    before = deepcopy(row)
    patch = metadata_patch(row)
    assert row == before
    assert patch == {"attachment_keys": ["uploads/proof.png"], "consent_revision_verified": False,
                     "consent_evidence_status": "legacy_unverified"}
    assert not {"consent", "consent_timestamp", "consent_locale", "consent_policy_revision", "data"} & patch.keys()


def test_verified_evidence_is_untouched_and_anonymized_keys_stay_empty():
    assert metadata_patch({"data": {}, "attachment_keys": [], "consent_policy_revision": "a" * 64,
                           "consent_revision_verified": True}) == {}
    patch = metadata_patch({"anonymized": True, "data": {"proof": {"url": "/api/media-files/uploads/erased.png"}}})
    assert patch["attachment_keys"] == []


def test_apply_requires_explicit_authorization(monkeypatch):
    monkeypatch.delenv("ALLOW_REGISTRATION_METADATA_BACKFILL", raising=False)
    assert not parse_args([]).apply
    with pytest.raises(SystemExit):
        parse_args(["--apply"])


async def test_dry_run_and_apply_are_idempotent(mock_db):
    await mock_db.registrations.delete_many({})
    await mock_db.registrations.insert_one({"id": "legacy", "consent": True, "data": {}})
    dry = await backfill_registration_metadata(mock_db)
    assert dry["changed"] == 1
    assert "attachment_keys" not in await mock_db.registrations.find_one({"id": "legacy"})
    applied = await backfill_registration_metadata(mock_db, apply=True)
    assert applied == dry
    assert (await backfill_registration_metadata(mock_db, apply=True))["changed"] == 0
    row = await mock_db.registrations.find_one({"id": "legacy"})
    assert row["consent"] is True and row["consent_revision_verified"] is False
    assert "consent_policy_revision" not in row and "consent_timestamp" not in row


async def test_concurrent_privacy_change_prevents_backfill(mock_db, monkeypatch):
    await mock_db.registrations.delete_many({})
    await mock_db.registrations.insert_one({"id": "concurrent", "data": {}})
    collection = mock_db.registrations
    update = collection.update_one

    async def race(query, patch):
        await update({"id": "concurrent"}, {"$set": {"privacy_pending": True}})
        return await update(query, patch)

    monkeypatch.setattr(collection, "update_one", race)
    with pytest.raises(RuntimeError, match="changed during backfill"):
        await backfill_registration_metadata(SimpleNamespace(registrations=collection), apply=True)
    row = await mock_db.registrations.find_one({"id": "concurrent"})
    assert row["privacy_pending"] and "attachment_keys" not in row
