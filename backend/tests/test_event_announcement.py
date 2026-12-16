"""Selection announcement verification API, privacy boundaries, and SSR meta routes."""
from uuid import uuid4

import pytest


@pytest.mark.asyncio
async def test_event_announcement_privacy_and_nrp_verification(async_client, mock_db):
    ev_id = "pkm-ann-" + uuid4().hex[:6]
    slug = f"tnl-pkm-{ev_id[-4:]}"
    wa_url = "https://chat.whatsapp.com/GNph9kI6XTKFz6wniu4q1S"
    await mock_db.events.insert_one({
        "id": ev_id,
        "slug": slug,
        "title": "TNL PKM PROJECT 2027",
        "title_id": "TNL PKM PROJECT 2027",
        "type": "recruitment",
        "status": "published",
        "registration_open": False,
        "announcement_enabled": True,
        "announcement_title": "Selection Announcement",
        "announcement_title_id": "Pengumuman Seleksi",
        "announcement_accepted_headline": "CONGRATULATIONS!",
        "announcement_accepted_headline_id": "SELAMAT!",
        "announcement_accepted_subtitle": "You Have Passed the Selection",
        "announcement_accepted_subtitle_id": "Kamu Dinyatakan Lolos Seleksi",
        "announcement_rejected_headline": "Thank You for Applying",
        "announcement_rejected_headline_id": "Terima kasih sudah mendaftar",
        "announcement_rejected_subtitle": "We Regret to Inform You That You Were Not Selected",
        "announcement_rejected_subtitle_id": "Mohon Maaf, Kamu Belum Lolos Seleksi",
        "announcement_whatsapp_url": wa_url,
        "announcement_accepted_list": [
            {"name": "Maesiela P", "nrp": "5028241051"},
            {"name": "Hafidh Ghazy Putra Fladi", "nrp": "5048261038"},
        ],
        "announcement_next_steps": [
            {"title": "Onboarding Briefing", "title_id": "Briefing Onboarding", "date": "2026-12-10", "detail": "Join the WhatsApp group for details."},
        ],
    })

    # Public event JSON must NEVER expose the accepted NRP list, private WhatsApp URL, or accepted-only next steps
    pub_detail = await async_client.get(f"/public/events/{slug}")
    assert pub_detail.status_code == 200
    body = pub_detail.json()
    assert body["announcement_enabled"] is True
    assert "announcement_accepted_list" not in body
    assert "announcement_whatsapp_url" not in body
    assert "announcement_next_steps" not in body
    assert wa_url not in pub_detail.text
    assert "5028241051" not in pub_detail.text
    assert "Onboarding Briefing" not in pub_detail.text

    pub_list = await async_client.get("/public/events")
    assert pub_list.status_code == 200
    assert wa_url not in pub_list.text
    assert "5028241051" not in pub_list.text

    # Accepted NRP + matching name (case/spacing tolerant) reveals name, WhatsApp link, and next steps
    acc = await async_client.post(
        f"/public/events/{slug}/announcement/check",
        json={"nrp": " 5028-241051 ", "name": "maesiela p"},
    )
    assert acc.status_code == 200, acc.text
    acc_data = acc.json()
    assert acc_data["status"] == "accepted"
    assert acc_data["name"] == "Maesiela P"
    assert acc_data["nrp"] == "5028241051"
    assert acc_data["headline_id"] == "SELAMAT!"
    assert acc_data["whatsapp_group_url"] == wa_url
    assert len(acc_data["next_steps"]) == 1

    # Accepted NRP with non-matching name must NOT leak WhatsApp link or accepted name
    wrong_name = await async_client.post(
        f"/public/events/{slug}/announcement/check",
        json={"nrp": "5028241051", "name": "Impostor Name"},
    )
    assert wrong_name.status_code == 200, wrong_name.text
    wrong_data = wrong_name.json()
    assert wrong_data["status"] == "not_selected"
    assert wrong_data["name"] is None
    assert wrong_data["whatsapp_group_url"] == ""
    assert wrong_data["next_steps"] == []

    # Non-selected NRP returns dignified not_selected response without WhatsApp link
    rej = await async_client.post(
        f"/public/events/{slug}/announcement/check",
        json={"nrp": "5099999999", "name": "Some Applicant"},
    )
    assert rej.status_code == 200, rej.text
    rej_data = rej.json()
    assert rej_data["status"] == "not_selected"
    assert rej_data["nrp"] == "5099999999"
    assert rej_data["whatsapp_group_url"] == ""
    assert rej_data["headline_id"] == "Terima kasih sudah mendaftar"
    assert rej_data["subtitle_id"] == "Mohon Maaf, Kamu Belum Lolos Seleksi"

    # Invalid short NRP or missing/short name returns 422
    bad = await async_client.post(f"/public/events/{slug}/announcement/check", json={"nrp": "123", "name": "Alice"})
    assert bad.status_code == 422
    bad_name = await async_client.post(f"/public/events/{slug}/announcement/check", json={"nrp": "5028241051", "name": "A"})
    assert bad_name.status_code == 422

    # SSR shell returns HTTP 200 for both announcement routes
    for route in (f"/activity/events/{slug}/announcement", f"/announcement/{slug}"):
        ssr = await async_client.get("/seo/render", params={"path": route})
        assert ssr.status_code == 200
        assert "TNL PKM PROJECT 2027" in ssr.text


@pytest.mark.asyncio
async def test_event_announcement_returns_404_when_disabled(async_client, mock_db):
    ev_id = "pkm-off-" + uuid4().hex[:6]
    await mock_db.events.insert_one({
        "id": ev_id,
        "slug": ev_id,
        "title": "Closed Announcement Event",
        "status": "published",
        "announcement_enabled": False,
        "announcement_title": "Secret Draft Announcement",
        "announcement_accepted_list": [{"name": "Test", "nrp": "5028241051"}],
    })
    res = await async_client.post(
        f"/public/events/{ev_id}/announcement/check",
        json={"nrp": "5028241051", "name": "Test"},
    )
    assert res.status_code == 404

    ssr = await async_client.get("/seo/render", params={"path": f"/announcement/{ev_id}"})
    assert ssr.status_code == 404
    assert "Secret Draft Announcement" not in ssr.text


@pytest.mark.asyncio
async def test_audit_regressions_privacy_xss_nim_and_settings(async_client, mock_db, admin_cookies):
    from lib.privacy import erase_notifications
    from lib.registration_forms import is_nim_field

    # 1. Word-boundary NIM detection ignores words like "Minimum" / "Animasi" and file fields
    assert is_nim_field({"label": "NRP", "type": "text"}) is True
    assert is_nim_field({"label": "Nomor NIM / NRP", "type": "text"}) is True
    assert is_nim_field({"label": "Minimal Pengalaman", "type": "text"}) is False
    assert is_nim_field({"label": "Animasi Favorit", "type": "text"}) is False
    assert is_nim_field({"label": "Scan KTM (NRP)", "type": "file"}) is False

    # 2. Public google config never exposes allowed_emails
    cfg = await async_client.get("/auth/google/config")
    assert cfg.status_code == 200
    assert "allowed_emails" not in cfg.json()

    # 3. Admin settings omits figma_sync_token_hash
    await mock_db.settings.update_one(
        {"id": "settings"},
        {"$set": {"figma_sync_token_hash": "secret-hash-123"}},
        upsert=True,
    )
    settings_res = await async_client.get("/admin/settings", cookies=admin_cookies)
    assert settings_res.status_code == 200
    assert "figma_sync_token_hash" not in settings_res.json()

    # 4. Member.social.* blocks javascript: URIs
    bad_member = await async_client.post(
        "/admin/content/members",
        cookies=admin_cookies,
        json={"name": "XSS Test", "social": {"linkedin": "javascript:alert('https://linkedin.com')"}},
    )
    assert bad_member.status_code == 422

    # 5. duplicate_event resets announcement PII, WA link, and enabled flag
    src_id = "dup-src-" + uuid4().hex[:6]
    await mock_db.events.insert_one({
        "id": src_id,
        "slug": src_id,
        "title": "Source Event",
        "type": "recruitment",
        "status": "published",
        "announcement_enabled": True,
        "announcement_whatsapp_url": "https://chat.whatsapp.com/SECRET",
        "announcement_accepted_list": [{"name": "Alice", "nrp": "5028241051"}],
        "announcement_next_steps": [{"title": "Step 1"}],
    })
    dup_res = await async_client.post(f"/admin/content/events/{src_id}/duplicate", cookies=admin_cookies)
    assert dup_res.status_code == 201, dup_res.text
    dup = dup_res.json()
    assert dup["announcement_enabled"] is False
    assert dup["announcement_whatsapp_url"] == ""
    assert dup["announcement_accepted_list"] == []
    assert dup["announcement_next_steps"] == []

    # 6. erase_notifications scoped by message_id does not erase unrelated outbox rows for same email
    await mock_db.outbox.insert_many([
        {"id": "ob-msg", "message_id": "msg-1", "to": "alice@example.org", "status": "queued", "subject": "Reply"},
        {"id": "ob-reg", "registration_id": "reg-1", "to": "alice@example.org", "status": "queued", "subject": "Confirm"},
    ])
    await erase_notifications(message_id="msg-1", email="alice@example.org")
    ob_msg = await mock_db.outbox.find_one({"id": "ob-msg"})
    ob_reg = await mock_db.outbox.find_one({"id": "ob-reg"})
    assert ob_msg["status"] == "erased"
    assert ob_reg["status"] == "queued" and ob_reg["to"] == "alice@example.org"

    # 7. Adding and patching a video in default "video" folder succeeds
    vid_res = await async_client.post(
        "/admin/media/video",
        cookies=admin_cookies,
        json={"url": "https://youtu.be/dQw4w9WgXcQ", "alt": "Demo lab tour"},
    )
    assert vid_res.status_code == 201, vid_res.text
    vid_id = vid_res.json()["id"]
    patch_res = await async_client.patch(
        f"/admin/media/{vid_id}",
        cookies=admin_cookies,
        json={"alt": "Updated demo lab tour", "folder": "video"},
    )
    assert patch_res.status_code == 200, patch_res.text

    # 8. Public practicum sends private no-store + Vary: Cookie
    prac = await async_client.get("/public/practicum")
    assert prac.status_code == 200
    assert "no-store" in prac.headers.get("cache-control", "")
    assert "cookie" in prac.headers.get("vary", "").lower()


@pytest.mark.asyncio
async def test_gallery_removal_prunes_legacy_images_and_event_media(async_client, mock_db, admin_cookies):
    # Activity with legacy `images` entries surfaced in gallery_images
    act_id = "act-gal-" + uuid4().hex[:6]
    await mock_db.activities.insert_one({
        "id": act_id,
        "title": "Open House Laboratory",
        "category": "academic",
        "published": True,
        "gallery_images": ["/api/media-files/events/keep1.webp", "/api/media-files/events/keep2.webp"],
        "images": [
            {"url": "/api/media-files/illustrative/old1.jpg", "alt": "Stock 1"},
            {"url": "/api/media-files/events/keep2.webp", "alt": "Kept caption"},
        ],
    })
    res = await async_client.patch(
        f"/admin/content/activities/{act_id}",
        cookies=admin_cookies,
        json={
            "gallery_images": ["/api/media-files/events/keep1.webp", "/api/media-files/events/keep2.webp"],
            "save_as_draft": True,
        },
    )
    assert res.status_code == 200, res.text
    saved = res.json()
    assert saved["gallery_images"] == ["/api/media-files/events/keep1.webp", "/api/media-files/events/keep2.webp"]
    assert saved["images"] == [{"url": "/api/media-files/events/keep2.webp", "alt": "Kept caption"}]

    # Event with legacy poster_urls and documentation
    ev_id = "ev-gal-" + uuid4().hex[:6]
    await mock_db.events.insert_one({
        "id": ev_id,
        "slug": ev_id,
        "title": "Legacy Gallery Event",
        "type": "workshop",
        "status": "published",
        "gallery_images": ["/api/media-files/events/keep.webp"],
        "poster_urls": ["/api/media-files/events/remove-poster.webp", "/api/media-files/events/keep.webp"],
        "documentation": [
            {"url": "/api/media-files/events/remove-doc.webp", "alt": "Remove me"},
            {"url": "/api/media-files/events/keep.webp", "alt": "Keep me"},
        ],
    })
    ev_res = await async_client.patch(
        f"/admin/content/events/{ev_id}",
        cookies=admin_cookies,
        json={"gallery_images": ["/api/media-files/events/keep.webp"], "save_as_draft": True},
    )
    assert ev_res.status_code == 200, ev_res.text
    ev_saved = ev_res.json()
    assert ev_saved["poster_urls"] == ["/api/media-files/events/keep.webp"]
    assert ev_saved["documentation"] == [{"url": "/api/media-files/events/keep.webp", "alt": "Keep me"}]


@pytest.mark.asyncio
async def test_equipment_custom_category_persists_and_filters(async_client, admin_cookies):
    res = await async_client.post(
        "/admin/content/equipment",
        cookies=admin_cookies,
        json={
            "name": "gNodeB 5G Core Node",
            "category": " 5G Testbed ",
            "category_id": " Testbed 5G ",
            "specs": "OpenAirInterface + USRP N310",
            "published": True,
        },
    )
    assert res.status_code == 201, res.text
    created = res.json()
    assert created["category"] == "5G Testbed"
    assert created["category_id"] == "Testbed 5G"

    pub = await async_client.get("/public/equipment", params={"category": "5G Testbed"})
    assert pub.status_code == 200
    items = pub.json()
    assert any(item["id"] == created["id"] and item["category_id"] == "Testbed 5G" for item in items)
