"""Regression tests for the CMS backend audit fixes."""

from uuid import uuid4

import pytest

import lib.auth
from lib.publishing import public_page_projection, sanitize_block
from lib.quality import publish_blockers, run_scan
from models.content import MemberProject, MemberSocial


@pytest.mark.asyncio
async def test_member_orcid_website_and_empty_funding_pass_quality_gates():
    social = MemberSocial(orcid="https://orcid.org/0000-0002-1825-0097", website="https://lab.example.com")
    project = MemberProject(title="SDN Testbed", role="Lead", year="2026", funding=None)
    doc = {
        "id": f"mem-{uuid4().hex[:8]}",
        "slug": "test-member",
        "name": "Dr. Test Researcher",
        "role": "Lecturer",
        "bio": "Network research engineer working on programmable testbeds.",
        "photo": "/api/media-files/members/test.webp",
        "social": social.model_dump(),
        "projects": [project.model_dump()],
        "status": "active",
    }
    issues = run_scan("members", doc)
    codes = {i["code"] for i in issues}
    assert "unverified_claim" not in codes
    assert "phone_format" not in codes
    assert publish_blockers(issues) == []


def test_news_feed_block_with_count_has_no_unverified_claim_and_cta_band_preserves_ampersand():
    feed_block = sanitize_block({
        "type": "news_feed",
        "props": {"heading": "Latest News", "count": 6, "show_filters": False},
    })
    cta_block = sanitize_block({
        "type": "cta_band",
        "props": {
            "heading": "Research & Innovation",
            "body": "Join TNL & Partners",
            "cta_label": "Apply & Learn",
            "cta_url": "/activity",
        },
    })
    assert cta_block["props"]["heading"] == "Research & Innovation"
    assert cta_block["props"]["body"] == "Join TNL & Partners"
    assert cta_block["props"]["cta_label"] == "Apply & Learn"

    page_doc = {
        "id": "home-test",
        "slug": "test-blocks",
        "title": "Test Blocks",
        "blocks": [feed_block, cta_block],
    }
    issues = run_scan("pages", page_doc)
    assert publish_blockers(issues) == []
    projected = public_page_projection(page_doc)
    assert projected["blocks"][1]["props"]["heading"] == "Research & Innovation"


@pytest.mark.asyncio
async def test_contributor_forbidden_on_lab_photos_writes(async_client, mock_db):
    contrib_id = f"contrib-{uuid4().hex[:8]}"
    await mock_db.users.insert_one({
        "id": contrib_id,
        "name": "Contributor User",
        "email": f"{contrib_id}@its.ac.id",
        "role": "contributor",
        "divisions": [],
        "active": True,
    })
    token = await lib.auth.create_session(contrib_id)
    headers = {"Cookie": f"tnl_session={token}"}

    try:
        post_res = await async_client.post(
            "/admin/lab-photos/hero",
            data={"alt": "Lab", "media_id": "nonexistent"},
            headers=headers,
        )
        assert post_res.status_code == 403

        del_res = await async_client.delete("/admin/lab-photos/hero", headers=headers)
        assert del_res.status_code == 403
    finally:
        await mock_db.sessions.delete_many({"user_id": contrib_id})
        await mock_db.users.delete_one({"id": contrib_id})


@pytest.mark.asyncio
async def test_drafted_slug_preserved_on_publish_and_registration_deadline_clears_legacy(
    async_client, admin_headers, mock_db,
):
    post_id = None
    event_id = None
    try:
        # 1. Drafted slug preserved when publishing a staged draft
        create_res = await async_client.post(
            "/admin/content/posts",
            json={
                "title": "Initial Post Title",
                "slug": f"initial-slug-{uuid4().hex[:6]}",
                "body": "<p>First version body content here.</p>",
                "status": "published",
            },
            headers=admin_headers,
        )
        assert create_res.status_code in (200, 201), create_res.text
        post_id = create_res.json()["id"]

        new_slug = f"drafted-slug-{uuid4().hex[:6]}"
        draft_res = await async_client.put(
            f"/admin/content/posts/{post_id}",
            json={
                "title": "Updated Post Title",
                "slug": new_slug,
                "body": "<p>Updated draft body content here.</p>",
                "save_as_draft": True,
            },
            headers=admin_headers,
        )
        assert draft_res.status_code == 200, draft_res.text

        pub_res = await async_client.put(
            f"/admin/content/posts/{post_id}",
            json={"status": "published"},
            headers=admin_headers,
        )
        assert pub_res.status_code == 200, pub_res.text
        assert pub_res.json()["slug"] == new_slug

        # 2. Setting registration_deadline clears legacy reg_close_date
        ev_res = await async_client.post(
            "/admin/content/events",
            json={
                "title": "Legacy Close Date Event",
                "slug": f"legacy-ev-{uuid4().hex[:6]}",
                "description": "Testing reg_close_date cleanup.",
                "date": "2027-02-01",
                "end_date": "2027-02-05",
                "reg_close_date": "2027-01-10",
                "status": "draft",
            },
            headers=admin_headers,
        )
        assert ev_res.status_code in (200, 201), ev_res.text
        event_id = ev_res.json()["id"]

        upd_ev = await async_client.put(
            f"/admin/content/events/{event_id}",
            json={"registration_deadline": "2027-01-25"},
            headers=admin_headers,
        )
        assert upd_ev.status_code == 200, upd_ev.text
        assert upd_ev.json()["registration_deadline"] == "2027-01-25"
        assert upd_ev.json().get("reg_close_date") is None
    finally:
        if post_id:
            await mock_db.posts.delete_one({"id": post_id})
        if event_id:
            await mock_db.events.delete_one({"id": event_id})


@pytest.mark.asyncio
async def test_public_publications_hides_unpublished_members(async_client, mock_db):
    mem_id = f"hidden-mem-{uuid4().hex[:8]}"
    pub_id = f"pub-{uuid4().hex[:8]}"
    try:
        await mock_db.members.insert_one({
            "id": mem_id,
            "slug": mem_id,
            "name": "Hidden Draft Researcher",
            "role": "Assistant",
            "status": "active",
            "published": False,
        })
        await mock_db.publications.insert_one({
            "id": pub_id,
            "title": "Audit Visibility Study",
            "authors": ["Hidden Draft Researcher"],
            "linked_member_ids": [mem_id],
            "venue": "IEEE Audit",
            "year": 2026,
            "type": "journal",
            "status": "published",
            "published": True,
        })
        res = await async_client.get("/public/publications")
        assert res.status_code == 200, res.text
        items = res.json()
        target = next((p for p in items if p["id"] == pub_id), None)
        assert target is not None
        assert target["linked_members"] == []
    finally:
        await mock_db.publications.delete_one({"id": pub_id})
        await mock_db.members.delete_one({"id": mem_id})


@pytest.mark.asyncio
async def test_checkin_validation_override_and_bulk_email_status_filter(
    async_client, admin_headers, mock_db,
):
    event_id = f"ev-chk-{uuid4().hex[:8]}"
    reg1_id = f"reg1-{uuid4().hex[:8]}"
    reg2_id = f"reg2-{uuid4().hex[:8]}"
    code2 = f"CHK-{uuid4().hex[:6]}".upper()
    try:
        await mock_db.events.insert_one({
            "id": event_id,
            "slug": event_id,
            "title": "Capacity Check Event",
            "capacity": 1,
            "published": True,
            "status": "published",
        })
        await mock_db.registrations.insert_many([
            {
                "id": reg1_id,
                "event_id": event_id,
                "event_title": "Capacity Check Event",
                "name": "First Attendee",
                "email": "first@its.ac.id",
                "status": "attended",
                "checkin_code": f"CHK1-{uuid4().hex[:6]}",
                "consent": True,
            },
            {
                "id": reg2_id,
                "event_id": event_id,
                "event_title": "Capacity Check Event",
                "name": "Second Attendee",
                "email": "second@its.ac.id",
                "status": "waitlisted",
                "checkin_code": code2,
                "consent": True,
            },
        ])

        empty_res = await async_client.post(
            "/admin/registrations/checkin",
            json={"code": "   "},
            headers=admin_headers,
        )
        assert empty_res.status_code == 422

        # Over-capacity check-in with override still respects capacity safety (409)
        await mock_db.registrations.update_one({"id": reg2_id}, {"$set": {"certificate_code": code2}})
        override_res = await async_client.post(
            "/admin/registrations/checkin",
            json={"code": code2, "override": True, "override_reason": "Approved by the event organizer"},
            headers=admin_headers,
        )
        assert override_res.status_code == 409, override_res.text

        bad_bulk = await async_client.post(
            "/admin/registrations/bulk-email",
            json={
                "event_id": event_id,
                "status_filter": "not_a_real_status",
                "subject": "Hello",
                "body": "Body",
            },
            headers=admin_headers,
        )
        assert bad_bulk.status_code == 422
    finally:
        await mock_db.registrations.delete_many({"id": {"$in": [reg1_id, reg2_id]}})
        await mock_db.workflow_events.delete_many({"event_id": event_id})
        await mock_db.events.delete_one({"id": event_id})


@pytest.mark.asyncio
async def test_create_user_rejects_invalid_email_without_inserting(async_client, admin_headers, mock_db):
    bad_email = "invalid-email-without-domain"
    res = await async_client.post(
        "/admin/users",
        json={"name": "Bad Email User", "email": bad_email, "role": "contributor", "divisions": []},
        headers=admin_headers,
    )
    assert res.status_code == 422
    assert await mock_db.users.find_one({"email": bad_email}) is None


@pytest.mark.asyncio
async def test_settings_update_preserves_announcement_version_when_unchanged(async_client, admin_headers):
    initial = (await async_client.get("/admin/settings", headers=admin_headers)).json()
    ann = {
        "enabled": True,
        "text": "Welcome banner",
        "text_id": "Spanduk selamat datang",
        "cta_label": "Read",
        "cta_label_id": "Baca",
        "url": "/activity",
        "version": 1,
    }
    first_res = await async_client.put(
        "/admin/settings",
        json={"announcement": ann},
        headers=admin_headers,
    )
    assert first_res.status_code == 200, first_res.text
    version_after_first = first_res.json()["announcement"]["version"]

    second_res = await async_client.put(
        "/admin/settings",
        json={"short_name": initial.get("short_name", "TNL"), "announcement": {**ann, "version": version_after_first}},
        headers=admin_headers,
    )
    assert second_res.status_code == 200, second_res.text
    assert second_res.json()["announcement"]["version"] == version_after_first
