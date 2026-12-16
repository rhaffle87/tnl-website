"""Focused coverage for the event duplication workflow."""

from copy import deepcopy
from datetime import datetime, timedelta, timezone
from uuid import uuid4
from unittest.mock import AsyncMock

import pytest
from mongomock_motor import AsyncMongoMockClient

from lib import auth, db as database
from routers import content, public
from models.content import Event


pytestmark = pytest.mark.asyncio


@pytest.fixture
def cms_db(monkeypatch):
    memory = AsyncMongoMockClient()["event_duplication"]
    monkeypatch.setattr(database, "db", memory)
    monkeypatch.setattr(auth, "db", memory)
    monkeypatch.setattr(content, "db", memory)
    monkeypatch.setattr(content, "audit", AsyncMock())
    monkeypatch.setattr(content, "invalidate_public_cache", AsyncMock())
    monkeypatch.setattr(public, "db", memory)
    return memory


async def session(db, role="editor", divisions=None):
    token = uuid4().hex
    await db.users.insert_one({
        "id": token,
        "email": f"{role}-{token[:6]}@cms.invalid",
        "active": True,
        "role": role,
        "divisions": divisions or [],
    })
    await db.sessions.insert_one({
        "token": token,
        "user_id": token,
        "expires_at": datetime.now(timezone.utc) + timedelta(hours=1),
    })
    return {"tnl_session": token}


async def event(db, **changes):
    source = Event(
        id=uuid4().hex,
        title="Routing workshop",
        title_id="Lokakarya perutean",
        slug="routing-workshop-" + uuid4().hex[:6],
        description="A workshop for measuring laboratory network routing.",
        description_id="Lokakarya untuk mengukur perutean jaringan laboratorium.",
        start_date="2026-12-10",
        end_date="2026-12-12",
        reg_open_date="2026-12-01",
        reg_close_date="2026-12-09",
        registration_deadline="2026-12-09",
        registration_open=True,
        capacity=25,
        price=50000,
        location="Ruang B-301",
        location_id="Ruang B-301",
        modules=[{"title": "Routing measurement", "date": "2026-12-10"}],
        contacts=[{"name": "Lab coordinator", "email": "lab@example.org"}],
        form_fields=[{"type": "text", "label": "Full name", "required": True}],
        whatsapp_group_url="https://chat.whatsapp.com/private-source",
        status="published",
    ).model_dump()
    source.update(changes)
    await db.events.insert_one(source)
    return source


async def test_duplicate_copies_effective_authored_event_as_fresh_draft(async_client, cms_db):
    editor = await session(cms_db, divisions=["event"])
    source = await event(cms_db, _cms_version=4)
    source_before = deepcopy(source)
    source_before.pop("_id", None)
    await cms_db.events.update_one({"id": source["id"]}, {"$set": {
        "draft": {
            "description": "Staged routing workshop description.",
            "description_id": "Deskripsi lokakarya perutean bertahap.",
            "form_fields": [
                {"type": "text", "label": "Staged name", "required": True},
                {"type": "email", "label": "Staged email", "required": True},
            ],
            "title": "Staged routing workshop",
            "title_id": "Lokakarya perutean bertahap",
        },
        "revisions": [{"id": "do-not-copy", "title": "Old revision"}],
        "registration_count": 8,
        "published_at": datetime.now(timezone.utc),
    }})
    await cms_db.registrations.insert_one({"id": "source-registration", "event_id": source["id"], "status": "accepted"})
    await cms_db.workflow_events.insert_one({"_id": source["id"], "version": 9, "capacity": 25, "entries": [{"id": "source-registration"}]})

    response = await async_client.post(
        f"/admin/content/events/{source['id']}/duplicate",
        cookies=editor,
    )
    assert response.status_code == 201, response.text
    clone = response.json()
    stored = await cms_db.events.find_one({"id": clone["id"]})

    assert clone["id"] != source["id"]
    assert clone["title"] == "Staged routing workshop (copy)"
    assert clone["title_id"] == "Lokakarya perutean bertahap (salinan)"
    assert clone["description"] == "Staged routing workshop description."
    assert clone["form_fields"] == [
        {"type": "text", "label": "Staged name", "label_id": None, "required": True, "options": [], "options_id": [], "show_if_field": None, "show_if_value": None, "section": "auto"},
        {"type": "email", "label": "Staged email", "label_id": None, "required": True, "options": [], "options_id": [], "show_if_field": None, "show_if_value": None, "section": "auto"},
    ]
    assert clone["start_date"] == source["start_date"]
    assert clone["end_date"] == source["end_date"]
    assert clone["capacity"] == source["capacity"]
    assert clone["whatsapp_group_url"] == ""
    assert clone["status"] == "draft"
    assert clone["live_status"] == "draft"
    assert clone["has_draft"] is False
    assert clone["slug"] != source["slug"]
    assert "revisions" not in stored
    assert "draft" not in stored
    assert "published_at" not in stored
    assert "registration_count" not in stored
    assert "_cms_version" not in stored
    assert await cms_db.workflow_events.find_one({"_id": clone["id"]}) is None
    assert await cms_db.registrations.count_documents({"event_id": clone["id"]}) == 0

    unchanged = await cms_db.events.find_one({"id": source["id"]})
    unchanged.pop("_id", None)
    assert unchanged["title"] == source_before["title"]
    assert unchanged["whatsapp_group_url"] == source_before["whatsapp_group_url"]
    assert unchanged["draft"]["description"] == "Staged routing workshop description."
    assert unchanged["revisions"] == [{"id": "do-not-copy", "title": "Old revision"}]


async def test_duplicate_event_slugs_are_unique_and_published_clone_is_public(async_client, cms_db):
    editor = await session(cms_db, divisions=["event"])
    source = await event(cms_db)
    first = await async_client.post(f"/admin/content/events/{source['id']}/duplicate", cookies=editor)
    second = await async_client.post(f"/admin/content/events/{source['id']}/duplicate", cookies=editor)
    assert first.status_code == second.status_code == 201
    first_clone, second_clone = first.json(), second.json()
    assert first_clone["slug"] != second_clone["slug"]

    published = await async_client.patch(
        f"/admin/content/events/{first_clone['id']}",
        cookies=editor,
        json={"status": "published"},
    )
    assert published.status_code == 200, published.text
    public = await async_client.get(f"/public/events/{first_clone['slug']}")
    assert public.status_code == 200, public.text
    assert public.json()["id"] == first_clone["id"]
    assert public.json()["status"] == "published"
    assert "whatsapp_group_url" not in public.json()


async def test_duplicate_requires_event_edit_scope_and_existing_event(async_client, cms_db):
    source = await event(cms_db)
    editor = await session(cms_db, role="editor", divisions=["event"])
    viewer = await session(cms_db, role="viewer")
    outsider = await session(cms_db, role="contributor", divisions=["media"])

    denied_viewer = await async_client.post(
        f"/admin/content/events/{source['id']}/duplicate",
        cookies=viewer,
    )
    denied_outsider = await async_client.post(
        f"/admin/content/events/{source['id']}/duplicate",
        cookies=outsider,
    )
    missing = await async_client.post(
        f"/admin/content/events/missing-{uuid4().hex}/duplicate",
        cookies=editor,
    )
    outsider_request = await async_client.post(
        f"/admin/content/events/{source['id']}/duplicate",
        cookies=outsider,
    )
    unsupported = await async_client.post(
        f"/admin/content/posts/{source['id']}/duplicate",
        cookies=outsider,
    )

    assert denied_viewer.status_code == 403
    assert denied_outsider.status_code == 403
    assert outsider_request.status_code == 403
    assert missing.status_code == 404
    assert unsupported.status_code == 404


async def test_portal_settings_survive_create_publish_duplicate_and_public_read(async_client, cms_db):
    editor = await session(cms_db, divisions=["event"])
    authored = {
        "title": "Independent portal campaign", "slug": "portal-campaign", "status": "draft",
        "hero_image": "/uploads/clean-hero.jpg", "hero_position": "top", "portal_accent": "sage",
        "form_fields": [{"label": "Research idea", "type": "textarea", "section": "responses"}],
    }
    created = await async_client.post("/admin/content/events", cookies=editor, json=authored)
    assert created.status_code == 201, created.text
    item = created.json()
    published = await async_client.patch(f"/admin/content/events/{item['id']}", cookies=editor, json={"status": "published"})
    assert published.status_code == 200, published.text
    public_result = await async_client.get(f"/public/events/{item['slug']}")
    assert public_result.status_code == 200, public_result.text
    public_item = public_result.json()
    for field in ("hero_image", "hero_position", "portal_accent", "form_fields"):
        assert public_item[field] == item[field]
    duplicate = await async_client.post(f"/admin/content/events/{item['id']}/duplicate", cookies=editor)
    assert duplicate.status_code == 201, duplicate.text
    for field in ("hero_image", "hero_position", "portal_accent", "form_fields"):
        assert duplicate.json()[field] == item[field]
    assert duplicate.json()["status"] == "draft"


async def test_portal_settings_validate_presets_and_default_for_legacy_records(async_client, cms_db):
    legacy = Event(title="Legacy event")
    assert legacy.hero_image is None
    assert legacy.hero_position == "center"
    assert legacy.portal_accent == "sand"
    editor = await session(cms_db, divisions=["event"])
    for invalid in ({"hero_position": "arbitrary"}, {"portal_accent": "#ffffff"}, {"form_fields": [{"label": "Name", "section": "unknown"}]}):
        response = await async_client.post("/admin/content/events", cookies=editor, json={"title": "Invalid campaign", **invalid})
        assert response.status_code == 422, response.text
