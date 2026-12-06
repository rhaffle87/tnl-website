"""Tests for Event extended registration deadline validation, availability, and API behavior."""

from datetime import datetime, timedelta, timezone

import pytest
from pydantic import ValidationError

from lib.consent import current_policy
from lib.registration_dates import event_registration_availability
from models.content import Event, FormField


def test_event_model_validates_extended_deadline_and_normalizes_blanks():
    ev = Event(
        title="Extended Workshop",
        registration_deadline="2026-12-10",
        registration_extended_deadline=" 2026-12-20 ",
        registration_extended_note="More slots opened until 20 December.",
        registration_extended_note_id="Pendaftaran diperpanjang hingga 20 Desember.",
    )
    assert ev.registration_extended_deadline == "2026-12-20"
    assert ev.registration_extended_note == "More slots opened until 20 December."

    blank = Event(title="Blank Ext", registration_deadline="2026-12-10", registration_extended_deadline="   ")
    assert blank.registration_extended_deadline is None

    with pytest.raises(ValidationError):
        Event(title="Bad Format", registration_extended_deadline="20-12-2026")

    with pytest.raises(ValidationError):
        Event(title="Same Day", registration_deadline="2026-12-10", registration_extended_deadline="2026-12-10")

    with pytest.raises(ValidationError):
        Event(title="Earlier Day", registration_deadline="2026-12-10", registration_extended_deadline="2026-12-09")


def test_event_registration_availability_tracks_extended_window():
    ev = {
        "start_date": "2026-12-25",
        "end_date": "2026-12-26",
        "registration_deadline": "2026-12-01",
        "registration_extended_deadline": "2026-12-15",
        "registration_open": True,
        "capacity": 20,
    }
    mid = event_registration_availability(ev, registered_count=4, today="2026-12-06")
    assert mid["registration_state"] == "open"
    assert mid["is_deadline_passed"] is False
    assert mid["is_registration_extended"] is True
    assert mid["original_registration_deadline"] == "2026-12-01"
    assert mid["effective_registration_deadline"] == "2026-12-15"

    past = event_registration_availability(ev, registered_count=4, today="2026-12-16")
    assert past["registration_state"] == "closed_deadline"
    assert past["is_deadline_passed"] is True
    assert past["is_registration_extended"] is True


async def test_public_event_and_registration_respect_extended_deadline(async_client, mock_db):
    wib_today = datetime.now(timezone(timedelta(hours=7))).date()
    orig = (wib_today - timedelta(days=3)).isoformat()
    ext = (wib_today + timedelta(days=3)).isoformat()
    ev = Event(
        id="ext-event-1",
        slug="ext-event-slug",
        title="Extended Event Portal",
        title_id="Portal Acara Diperpanjang",
        status="published",
        start_date=(wib_today + timedelta(days=10)).isoformat(),
        end_date=(wib_today + timedelta(days=11)).isoformat(),
        registration_deadline=orig,
        registration_extended_deadline=ext,
        registration_extended_note="Extended window for final applicants.",
        registration_extended_note_id="Waktu tambahan bagi pendaftar.",
        form_fields=[
            FormField(key="full_name", label="Full Name", type="text", required=True),
            FormField(key="email", label="Email", type="email", required=True),
        ],
    )
    await mock_db.events.insert_one(ev.model_dump())
    policy = await current_policy()
    rev = policy["revision"]

    detail = await async_client.get("/public/events/ext-event-slug")
    assert detail.status_code == 200
    body = detail.json()
    assert body["is_registration_extended"] is True
    assert body["original_registration_deadline"] == orig
    assert body["effective_registration_deadline"] == ext
    assert body["registration_extended_deadline"] == ext
    assert body["registration_extended_note"] == "Extended window for final applicants."
    assert body["registration_extended_note_id"] == "Waktu tambahan bagi pendaftar."
    assert body["registration_state"] == "open"

    ok = await async_client.post(
        "/registrations/ext-event-1",
        data={
            "f_full-name": "Budi Santoso",
            "f_email": "budi@example.com",
            "consent": "true",
            "consent_locale": "en",
            "consent_policy_revision": rev,
        },
    )
    assert ok.status_code == 200

    # Once extended deadline passes, submission returns 409
    expired = (wib_today - timedelta(days=1)).isoformat()
    await mock_db.events.update_one(
        {"id": "ext-event-1"},
        {"$set": {"registration_extended_deadline": expired}},
    )
    closed = await async_client.post(
        "/registrations/ext-event-1",
        data={
            "f_full-name": "Siti Aminah",
            "f_email": "siti@example.com",
            "consent": "true",
            "consent_locale": "en",
            "consent_policy_revision": rev,
        },
    )
    assert closed.status_code == 409
