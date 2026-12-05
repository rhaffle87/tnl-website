"""Contact acceptance is validated on the server, without inventing old evidence."""

from datetime import datetime, timezone
from uuid import uuid4

import pytest

pytestmark = pytest.mark.asyncio


def contact_payload(**changes):
    return {"name": "Test visitor", "email": "visitor@example.org", "subject": uuid4().hex,
            "message": "May we arrange a laboratory visit?", "consent": True,
            "consent_locale": "en", "consent_notice_version": "contact-page-v1", **changes}


@pytest.mark.parametrize("value", [None, False, "true", "false", "on", 0, 1, [], {}])
async def test_contact_rejects_nonaffirmative_or_coerced_consent(async_client, mock_db, value):
    payload = contact_payload(consent=value)
    response = await async_client.post("/contact", json=payload)
    assert response.status_code == 422, response.text
    assert "no-store" in response.headers["Cache-Control"]
    assert await mock_db.messages.count_documents({"subject": payload["subject"]}) == 0


@pytest.mark.parametrize("field", ["consent", "consent_locale", "consent_notice_version"])
async def test_contact_requires_explicit_acceptance_metadata(async_client, mock_db, field):
    payload = contact_payload()
    payload.pop(field)
    response = await async_client.post("/contact", json=payload)
    assert response.status_code == 422, response.text
    assert await mock_db.messages.count_documents({"subject": payload["subject"]}) == 0


@pytest.mark.parametrize("locale,version", [("en", "contact-page-v1"), ("id", "contact-page-v1"),
                                           ("en", "contact-block-v1"), ("id", "contact-block-v1")])
async def test_contact_records_server_time_locale_and_notice_without_backfill(async_client, mock_db, locale, version):
    legacy = {"id": uuid4().hex, "subject": uuid4().hex, "body": "Historical message"}
    await mock_db.messages.insert_one(legacy)
    payload = contact_payload(consent_locale=locale, consent_notice_version=version,
                              consent_timestamp="1900-01-01T00:00:00Z")
    start = datetime.now(timezone.utc)
    response = await async_client.post("/contact", json=payload)
    assert response.status_code == 200, response.text
    assert "no-store" in response.headers["Cache-Control"]
    row = await mock_db.messages.find_one({"subject": payload["subject"]})
    assert row["consent"] is True
    assert row["consent_locale"] == locale
    assert row["consent_notice_version"] == version
    assert start <= datetime.fromisoformat(row["consent_timestamp"]) <= datetime.now(timezone.utc)
    assert "consent_policy_revision" not in row
    assert (await mock_db.messages.find_one({"id": legacy["id"]})) == legacy


@pytest.mark.parametrize("changes", [{"consent_locale": "xx"}, {"consent_notice_version": "obsolete"},
                                    {"company_website": "spam.example"}])
async def test_contact_invalid_metadata_and_honeypot_never_store_messages(async_client, mock_db, changes):
    payload = contact_payload(**changes)
    response = await async_client.post("/contact", json=payload)
    assert response.status_code == (400 if "company_website" in changes else 422)
    assert await mock_db.messages.count_documents({"subject": payload["subject"]}) == 0
