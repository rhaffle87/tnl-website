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

    # Public event JSON must NEVER expose the accepted NRP list or private WhatsApp URL
    pub_detail = await async_client.get(f"/public/events/{slug}")
    assert pub_detail.status_code == 200
    body = pub_detail.json()
    assert body["announcement_enabled"] is True
    assert "announcement_accepted_list" not in body
    assert "announcement_whatsapp_url" not in body
    assert wa_url not in pub_detail.text
    assert "5028241051" not in pub_detail.text

    pub_list = await async_client.get("/public/events")
    assert pub_list.status_code == 200
    assert wa_url not in pub_list.text
    assert "5028241051" not in pub_list.text

    # Accepted NRP (with spaces/dashes) reveals name, WhatsApp link, and next steps
    acc = await async_client.post(f"/public/events/{slug}/announcement/check", json={"nrp": " 5028-241051 "})
    assert acc.status_code == 200, acc.text
    acc_data = acc.json()
    assert acc_data["status"] == "accepted"
    assert acc_data["name"] == "Maesiela P"
    assert acc_data["nrp"] == "5028241051"
    assert acc_data["headline_id"] == "SELAMAT!"
    assert acc_data["whatsapp_group_url"] == wa_url
    assert len(acc_data["next_steps"]) == 1

    # Non-selected NRP returns dignified not_selected response without WhatsApp link
    rej = await async_client.post(f"/public/events/{slug}/announcement/check", json={"nrp": "5099999999"})
    assert rej.status_code == 200, rej.text
    rej_data = rej.json()
    assert rej_data["status"] == "not_selected"
    assert rej_data["nrp"] == "5099999999"
    assert rej_data["whatsapp_group_url"] == ""
    assert rej_data["headline_id"] == "Terima kasih sudah mendaftar"
    assert rej_data["subtitle_id"] == "Mohon Maaf, Kamu Belum Lolos Seleksi"

    # Invalid short NRP returns 422
    bad = await async_client.post(f"/public/events/{slug}/announcement/check", json={"nrp": "123"})
    assert bad.status_code == 422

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
        "announcement_accepted_list": [{"name": "Test", "nrp": "5028241051"}],
    })
    res = await async_client.post(f"/public/events/{ev_id}/announcement/check", json={"nrp": "5028241051"})
    assert res.status_code == 404
