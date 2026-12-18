"""Tests for 2026 divisional RBAC, private member fields, bounded member-user sync,
and login self-service recovery + username/default-password lifecycle."""

from datetime import datetime, timezone
import re
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import pytest

from lib.auth import hash_password, session_query, verify_password
from lib.mailer import redact_for_outbox
from lib.member_user_sync import sync_all_active_assistants
from models.content import Member, Post
from routers import auth as auth_router

pytestmark = pytest.mark.asyncio


async def _make_staff(mock_db, *, email: str, role: str = "editor", divisions=None,
                      member_id: str | None = None, password: str = "StaffPass123!",
                      must_change_password: bool = False, active: bool = True) -> tuple[dict, dict]:
    user_id = str(uuid4())
    user = {
        "id": user_id,
        "name": f"Staff {email}",
        "email": email,
        "role": role,
        "divisions": list(divisions or []),
        "member_id": member_id,
        "must_change_password": must_change_password,
        "active": active,
        "password_hash": hash_password(password),
        "totp_secret": None,
        "totp_enabled": False,
        "created_at": datetime.now(timezone.utc),
    }
    await mock_db.users.insert_one(user)
    login = await async_client_login(mock_db, user_id)
    return user, login


async def async_client_login(mock_db, user_id: str) -> dict:
    from lib.auth import create_session
    token = await create_session(user_id)
    return {"tnl_session": token}


async def test_divisional_rbac_enforced_across_all_2026_divisions(async_client, mock_db):
    _, bph_cookies = await _make_staff(mock_db, email="bph@test.invalid", role="editor", divisions=["bph"])
    _, ext_cookies = await _make_staff(mock_db, email="ext@test.invalid", role="editor", divisions=["external"])
    _, acad_cookies = await _make_staff(mock_db, email="acad@test.invalid", role="editor", divisions=["academic"])
    _, res_cookies = await _make_staff(mock_db, email="res@test.invalid", role="editor", divisions=["research"])
    _, soc_cookies = await _make_staff(mock_db, email="soc@test.invalid", role="editor", divisions=["social"])
    _, int_cookies = await _make_staff(mock_db, email="int@test.invalid", role="editor", divisions=["internal"])

    # Create fixtures for mutation probes
    post = Post(id="p-rbac-" + uuid4().hex[:6], title="Research lab update here", slug="p-" + uuid4().hex[:6],
                body="<p>Sufficient laboratory content body for validation and publish gates.</p>").model_dump()
    await mock_db.posts.insert_one(post)
    member = Member(id="m-rbac-" + uuid4().hex[:6], name="External Staff Probe", role="assistant", division="External",
                    nim="5048249999", phone="+6281234567890", email_personal="probe@example.com",
                    birth_info="Surabaya, 1 Jan 2005", address="Jl. Teknik Elektro").model_dump()
    await mock_db.members.insert_one(member)

    # BPH has full CMS content & page access, except super_admin-only /admin/users
    assert (await async_client.post("/admin/pages", json={"title": "BPH Page Title", "slug": "bph-page-" + uuid4().hex[:6]}, cookies=bph_cookies)).status_code == 201
    assert (await async_client.get("/admin/users", cookies=bph_cookies)).status_code == 403

    # External: allowed members, settings, theme, messages; blocked from posts, activities, pages
    assert (await async_client.put(f"/admin/content/members/{member['id']}", json={"photo_alt": "Updated portrait alt"}, cookies=ext_cookies)).status_code == 200
    assert (await async_client.post("/admin/pages", json={"title": "Ext Page", "slug": "ext-page-" + uuid4().hex[:6]}, cookies=ext_cookies)).status_code == 403
    assert (await async_client.put(f"/admin/content/posts/{post['id']}", json={"title": "Denied external post"}, cookies=ext_cookies)).status_code == 403
    assert (await async_client.post("/admin/content/activities", json={"title": "Denied external activity"}, cookies=ext_cookies)).status_code == 403
    assert (await async_client.get("/admin/messages", cookies=ext_cookies)).status_code == 200
    assert (await async_client.get("/admin/registrations", cookies=ext_cookies)).status_code == 403

    # Academic: allowed events, practicum, equipment, projects, registrations read; blocked from members & posts
    assert (await async_client.post("/admin/content/practicum", json={"name": "Mod 1", "code": "TNL-99"}, cookies=acad_cookies)).status_code == 201
    assert (await async_client.get("/admin/registrations", cookies=acad_cookies)).status_code == 200
    assert (await async_client.put(f"/admin/content/members/{member['id']}", json={"bio": "No"}, cookies=acad_cookies)).status_code == 403
    assert (await async_client.put(f"/admin/content/posts/{post['id']}", json={"title": "Denied academic post"}, cookies=acad_cookies)).status_code == 403

    # Research: allowed posts, publications, projects; blocked from practicum & activities & registrations
    assert (await async_client.put(f"/admin/content/posts/{post['id']}", json={"title": "Research updated title"}, cookies=res_cookies)).status_code == 200
    assert (await async_client.post("/admin/content/practicum", json={"name": "Mod X"}, cookies=res_cookies)).status_code == 403
    assert (await async_client.get("/admin/registrations", cookies=res_cookies)).status_code == 403

    # Social: allowed posts, publications; blocked from projects, equipment, activities
    assert (await async_client.put(f"/admin/content/posts/{post['id']}", json={"title": "Social updated title"}, cookies=soc_cookies)).status_code == 200
    assert (await async_client.post("/admin/content/projects", json={"title": "Denied project"}, cookies=soc_cookies)).status_code == 403
    assert (await async_client.post("/admin/content/activities", json={"title": "Denied activity"}, cookies=soc_cookies)).status_code == 403

    # Internal: allowed activities; blocked from posts, publications, members, messages
    assert (await async_client.post("/admin/content/activities", json={"title": "Internal Welcome Gathering"}, cookies=int_cookies)).status_code == 201
    assert (await async_client.put(f"/admin/content/posts/{post['id']}", json={"title": "Denied internal post"}, cookies=int_cookies)).status_code == 403
    assert (await async_client.get("/admin/messages", cookies=int_cookies)).status_code == 403


async def test_member_private_fields_hidden_from_public_and_non_bph_and_preserved_on_external_save(async_client, mock_db):
    member = Member(
        id="m-priv-" + uuid4().hex[:6],
        name="Private Member Probe",
        role="assistant",
        division="Academic",
        nim="5048231999",
        phone="+628111222333",
        email_personal="private.probe@example.com",
        birth_info="Surabaya, 12 Mei 2005",
        address="Jl. Keputih Perintis 99",
        published=True,
    ).model_dump()
    await mock_db.members.insert_one(member)

    public_list = (await async_client.get("/public/members")).json()
    pub_row = next(r for r in public_list if r["id"] == member["id"])
    for private_key in ("phone", "email_personal", "nim", "birth_info", "address"):
        assert private_key not in pub_row

    _, bph_cookies = await _make_staff(mock_db, email="bph-priv@test.invalid", role="editor", divisions=["bph"])
    _, ext_cookies = await _make_staff(mock_db, email="ext-priv@test.invalid", role="editor", divisions=["external"])

    ext_view = (await async_client.get(f"/admin/content/members/{member['id']}", cookies=ext_cookies)).json()
    for private_key in ("phone", "email_personal", "nim", "birth_info", "address"):
        assert private_key not in ext_view

    bph_view = (await async_client.get(f"/admin/content/members/{member['id']}", cookies=bph_cookies)).json()
    assert bph_view["phone"] == "+628111222333"
    assert bph_view["birth_info"] == "Surabaya, 12 Mei 2005"
    assert bph_view["address"] == "Jl. Keputih Perintis 99"

    # External updates photo_alt (and even attempts injecting phone) — stored private fields must stay intact
    saved = await async_client.put(
        f"/admin/content/members/{member['id']}",
        json={"photo_alt": "Latest studio portrait", "phone": "+620000000", "published": True},
        cookies=ext_cookies,
    )
    assert saved.status_code == 200
    stored = await mock_db.members.find_one({"id": member["id"]})
    assert stored["photo_alt"] == "Latest studio portrait"
    assert stored["phone"] == "+628111222333"
    assert stored["birth_info"] == "Surabaya, 12 Mei 2005"
    assert stored["address"] == "Jl. Keputih Perintis 99"


async def test_bounded_member_user_sync_and_alumni_deactivation(async_client, mock_db, admin_cookies):
    member = Member(
        id="m-sync-" + uuid4().hex[:6],
        name="Sync Assistant Original",
        role="assistant",
        division="Social",
        email_personal="sync.assistant@example.com",
        status="active",
        published=True,
    ).model_dump()
    await mock_db.members.insert_one(member)

    summary = await sync_all_active_assistants(create_missing=True, default_password="1234")
    assert summary["created"] >= 1
    user = await mock_db.users.find_one({"member_id": member["id"]})
    assert user is not None
    assert user["role"] == "editor"
    assert user["divisions"] == ["social"]
    assert user["must_change_password"] is True
    assert "phone" not in user and "nim" not in user and "address" not in user

    # Editing member division + name propagates to user; changing to alumni deactivates user & revokes sessions
    token = (await async_client_login(mock_db, user["id"]))["tnl_session"]
    assert await mock_db.sessions.find_one(session_query(token)) is not None

    upd = await async_client.put(
        f"/admin/content/members/{member['id']}",
        json={"name": "Sync Assistant Renamed", "division": "Research", "status": "alumni"},
        cookies=admin_cookies,
    )
    assert upd.status_code == 200
    fresh_user = await mock_db.users.find_one({"id": user["id"]})
    assert fresh_user["name"] == "Sync Assistant Renamed"
    assert fresh_user["divisions"] == ["research"]
    assert fresh_user["active"] is False
    assert await mock_db.sessions.find_one(session_query(token)) is None

    # P1: Scoped non-super_admin editor modifying a linked member's division="BPH" CANNOT escalate user divisions
    ext_member = Member(
        id="m-esc-" + uuid4().hex[:6],
        name="External Editor Self",
        role="assistant",
        division="External",
        email_personal="ext.self@example.com",
        status="active",
        published=True,
    ).model_dump()
    await mock_db.members.insert_one(ext_member)
    ext_user, ext_cookies = await _make_staff(
        mock_db,
        email="ext.self@example.com",
        role="editor",
        divisions=["external"],
        member_id=ext_member["id"],
    )
    esc = await async_client.put(
        f"/admin/content/members/{ext_member['id']}",
        json={"division": "BPH", "published": True},
        cookies=ext_cookies,
    )
    assert esc.status_code == 200
    after_esc = await mock_db.users.find_one({"id": ext_user["id"]})
    assert after_esc["divisions"] == ["external"]
    assert (await async_client.post("/admin/pages", json={"title": "Denied Escalation", "slug": "esc-" + uuid4().hex[:6]}, cookies=ext_cookies)).status_code == 403

    # POST /admin/users/sync-members endpoint triggers cleanly for Super Admin and exposes no hashes/tokens
    sync_res = await async_client.post("/admin/users/sync-members", json={"create_missing": False}, cookies=admin_cookies)
    assert sync_res.status_code == 200
    assert sync_res.json()["ok"] is True
    assert "created_users" not in sync_res.json()


async def test_admin_username_default_password_and_self_service_credential_recovery(async_client, mock_db, monkeypatch):
    sent = []

    async def capture(*args, **kwargs):
        sent.append(args)
        return {"status": "queued"}

    monkeypatch.setattr(auth_router, "send_email", capture)
    monkeypatch.setenv("PUBLIC_SITE_URL", "https://lab.example.test")

    # 1. Non-email username login ("admin") + no-store header + default-password flag
    await mock_db.users.insert_one({
        "id": "super-admin-plain",
        "name": "Super Admin",
        "email": "admin",
        "role": "super_admin",
        "divisions": [],
        "active": True,
        "must_change_password": True,
        "password_hash": hash_password("1234"),
        "created_at": datetime.now(timezone.utc),
    })
    login_res = await async_client.post("/auth/login", json={"email": "admin", "password": "1234"})
    assert login_res.status_code == 200
    assert login_res.json()["email"] == "admin"
    assert login_res.json()["must_change_password"] is True
    assert "no-store" in (login_res.headers.get("cache-control") or "")

    # 2. Self-service password change from Login page (no prior session, works with "admin")
    pw_res = await async_client.post(
        "/auth/self-service/change-password",
        json={"email": "admin", "current_password": "1234", "password": "NewStrongPassword9!"},
    )
    assert pw_res.status_code == 200
    updated_admin = await mock_db.users.find_one({"id": "super-admin-plain"})
    assert updated_admin["must_change_password"] is False
    assert verify_password("NewStrongPassword9!", updated_admin["password_hash"])
    assert (await async_client.post("/auth/login", json={"email": "admin", "password": "1234"})).status_code == 401
    assert (await async_client.post("/auth/login", json={"email": "admin", "password": "NewStrongPassword9!"})).status_code == 200

    # 3. Assistant self-service email change (queues outbox confirm-email link + redacts outbox URL + syncs Member)
    member = Member(id="m-email-" + uuid4().hex[:6], name="Email Switch Assistant", role="assistant",
                    division="External", email_personal="old.assistant@example.com").model_dump()
    await mock_db.members.insert_one(member)
    user, _ = await _make_staff(
        mock_db,
        email="old.assistant@example.com",
        role="editor",
        divisions=["external"],
        member_id=member["id"],
        password="1234",
        must_change_password=True,
    )

    req_res = await async_client.post(
        "/auth/email-change/request",
        json={"current_email": "old.assistant@example.com", "current_password": "1234", "new_email": "new.assistant@example.com"},
    )
    assert req_res.status_code == 200
    assert sent[0][0] == "new.assistant@example.com"
    assert "[REDACTED INVITE LINK]" in redact_for_outbox(sent[0][2])
    link = re.search(r'href="([^"]+)"', sent[0][2]).group(1)
    token = parse_qs(urlsplit(link).query)["token"][0]

    # Single-use confirmation updates users.email, syncs members.email_personal, clears sessions
    conf_res = await async_client.post("/auth/email-change/confirm", json={"token": token})
    assert conf_res.status_code == 200
    assert conf_res.json()["email"] == "new.assistant@example.com"
    assert (await async_client.post("/auth/email-change/confirm", json={"token": token})).status_code == 400

    fresh_user = await mock_db.users.find_one({"id": user["id"]})
    fresh_member = await mock_db.members.find_one({"id": member["id"]})
    assert fresh_user["email"] == "new.assistant@example.com"
    assert fresh_member["email_personal"] == "new.assistant@example.com"
