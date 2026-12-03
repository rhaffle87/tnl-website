import pytest

from lib.consent import archive_policy, current_policy, policy_by_revision


@pytest.mark.asyncio
async def test_policy_archive_survives_published_edit_and_excludes_draft(mock_db):
    await mock_db.pages.update_one({"slug": "privacy"}, {"$set": {"status": "published",
        "title": "Privacy", "blocks": [], "draft": {"title": "PRIVATE DRAFT"}}})
    original = await current_policy()
    assert "PRIVATE DRAFT" not in str(original)
    await archive_policy(original)
    await mock_db.pages.update_one({"slug": "privacy"}, {"$set": {"title": "Updated privacy"}})
    changed = await current_policy()
    assert changed["revision"] != original["revision"]
    assert (await policy_by_revision(original["revision"])) == original
    await archive_policy(original)
    assert await mock_db.consent_policies.count_documents({"_id": original["revision"]}) == 1


@pytest.mark.asyncio
async def test_draft_only_changes_do_not_change_policy_revision(mock_db):
    before = await current_policy()
    await mock_db.pages.update_one({"slug": "privacy"}, {"$set": {"draft": {"title": "Not published", "blocks": []}}})
    assert (await current_policy())["revision"] == before["revision"]


@pytest.mark.asyncio
async def test_registration_binds_revision_and_rejects_stale_acceptance(async_client, mock_db):
    await mock_db.events.insert_one({"id": "consent-event", "slug": "consent-event", "title": "Consent event",
        "status": "published", "capacity": 0, "start_date": "2099-01-01", "end_date": "2099-01-02",
        "reg_open_date": "2000-01-01", "registration_deadline": "2099-01-02", "registration_open": True,
        "form_fields": [{"label": "Full name", "type": "text", "required": True}]})
    policy = await current_policy()
    data = {"f_full-name": "Consent Test", "consent": "1", "consent_policy_revision": policy["revision"], "consent_locale": "id"}
    response = await async_client.post("/registrations/consent-event", data=data)
    assert response.status_code == 200, response.text
    registration = await mock_db.registrations.find_one({"event_id": "consent-event"})
    assert registration["consent_policy_revision"] == policy["revision"]
    assert registration["consent_revision_verified"] is True
    assert registration["consent_locale"] == "id"
    assert await mock_db.consent_policies.find_one({"_id": policy["revision"]})
    await mock_db.pages.update_one({"slug": "privacy"}, {"$set": {"title": "New policy"}})
    response = await async_client.post("/registrations/consent-event", data=data)
    assert response.status_code == 409
    assert await mock_db.registrations.count_documents({"event_id": "consent-event"}) == 1


@pytest.mark.asyncio
async def test_tampered_archive_fails_closed_and_malformed_revision_is_not_found(async_client, mock_db):
    policy = await current_policy()
    await archive_policy(policy)
    await mock_db.consent_policies.update_one({"_id": policy["revision"]}, {"$set": {"payload.schema": 999}})
    response = await async_client.get("/public/consent-policies/" + policy["revision"])
    assert response.status_code == 503
    response = await async_client.get("/public/consent-policies/not-a-revision")
    assert response.status_code == 404
    # Restore only this isolated test archive so shared-fixture tests remain valid.
    await mock_db.consent_policies.delete_one({"_id": policy["revision"]})


@pytest.mark.asyncio
async def test_policy_revision_refreshes_even_when_event_detail_is_cached(async_client, mock_db):
    event = await mock_db.events.find_one({"status": "published"})
    before = await async_client.get("/public/events/" + event["id"])
    assert before.status_code == 200
    await mock_db.pages.update_one({"slug": "privacy"}, {"$set": {"title": "Cache rollover policy"}})
    after = await async_client.get("/public/events/" + event["id"])
    assert after.status_code == 200
    assert before.json()["registration_policy"]["revision"] != after.json()["registration_policy"]["revision"]
