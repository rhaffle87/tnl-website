"""Announcement sources and safe optional manual calls to action.

Missing source defaults to the latest published event, including legacy records.
Manual content and CTA fields remain available, and admin-supplied targets must
never smuggle a `javascript:`/`data:` scheme into a rendered link.
"""

import pytest
from pydantic import ValidationError

from models.core import Announcement


def test_legacy_announcement_without_source_defaults_to_latest_event():
    legacy = Announcement(enabled=True, title="Cisco training", body="Room B-301.", version=3)
    assert legacy.source == "latest_event"
    assert legacy.enabled is True
    assert legacy.style == "modal"
    assert legacy.version == 3
    assert legacy.url is None
    assert legacy.cta_label is None
    assert legacy.cta_label_id is None


@pytest.mark.parametrize("source", ["latest_event", "manual"])
def test_announcement_source_roundtrips(source):
    announcement = Announcement(
        enabled=True,
        source=source,
        title="Cisco training",
        title_id="Pelatihan Cisco",
        body="Room B-301.",
        body_id="Ruang B-301.",
        cta_label="Latest news",
        cta_label_id="Lihat berita",
        url="/news",
        style="card",
        version=3,
    )
    restored = Announcement.model_validate_json(announcement.model_dump_json())
    assert restored.source == source
    assert restored == announcement


def test_invalid_announcement_source_is_rejected():
    with pytest.raises(ValidationError, match="source"):
        Announcement(source="unknown")


@pytest.mark.parametrize(
    "url",
    ["/news", "/activity?tab=events", "https://labtnl.site/news", "mailto:lab@its.ac.id"],
)
def test_safe_cta_targets_are_accepted(url):
    assert Announcement(url=url).url == url


@pytest.mark.parametrize(
    "url",
    [
        "javascript:alert(1)",
        "JavaScript:alert(1)",
        "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
        "vbscript:msgbox(1)",
        "//evil.example.test/phish",
    ],
)
def test_unsafe_cta_targets_are_rejected(url):
    with pytest.raises(ValidationError):
        Announcement(url=url)


def test_blank_cta_target_normalises_to_none():
    assert Announcement(url="   ").url is None


async def test_settings_update_persists_cta_and_public_api_serves_it(async_client, admin_cookies):
    payload = {
        "announcement": {
            "enabled": True,
            "source": "manual",
            "title": "Open House TNL 2026 registration is full",
            "title_id": "Kuota Open House TNL 2026 sudah penuh",
            "body": "Thank you for the enthusiasm.",
            "body_id": "Terima kasih atas antusiasmenya.",
            "cta_label": "Latest news",
            "cta_label_id": "Lihat berita",
            "url": "/news",
            "version": 1,
        }
    }
    res = await async_client.put("/admin/settings", json=payload, cookies=admin_cookies)
    assert res.status_code == 200, res.text
    assert res.json()["announcement"]["source"] == "manual"

    public = await async_client.get("/public/settings")
    assert public.status_code == 200, public.text
    announcement = public.json()["announcement"]
    assert announcement["source"] == "manual"
    assert announcement["url"] == "/news"
    assert announcement["cta_label_id"] == "Lihat berita"
    assert announcement["cta_label"] == "Latest news"
    # The endpoint bumps the version so a dismissed popup reappears with the new copy.
    assert announcement["version"] >= 2


async def test_settings_update_persists_latest_event_source(async_client, admin_cookies, mock_db):
    res = await async_client.put(
        "/admin/settings",
        json={"announcement": {"enabled": True, "source": "latest_event", "style": "card"}},
        cookies=admin_cookies,
    )
    assert res.status_code == 200, res.text
    assert res.json()["announcement"]["source"] == "latest_event"

    stored = await mock_db.settings.find_one({"id": "settings"})
    assert stored["announcement"]["source"] == "latest_event"

    public = await async_client.get("/public/settings")
    assert public.status_code == 200, public.text
    announcement = public.json()["announcement"]
    assert announcement["source"] == "latest_event"
    assert announcement["enabled"] is True
    assert announcement["style"] == "card"


async def test_settings_update_rejects_a_dangerous_cta_target(async_client, admin_cookies):
    res = await async_client.put(
        "/admin/settings",
        json={"announcement": {"enabled": True, "url": "javascript:alert(1)"}},
        cookies=admin_cookies,
    )
    assert res.status_code == 422
