"""Tests for WebAuthn / Passkey registration, discoverable login, and management."""

from __future__ import annotations

import types
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url
from webauthn.helpers.structs import CredentialDeviceType

from lib.auth import hash_password
from routers import passkey_auth


async def _make_user(mock_db, email="staff.pk@its.ac.id", active=True):
    uid = "u-" + uuid4().hex[:8]
    doc = {
        "id": uid,
        "name": "Passkey Staff",
        "email": email,
        "role": "editor",
        "divisions": ["bph"],
        "active": active,
        "password_hash": hash_password("StrongPass123!"),
        "auth_version": 0,
        "created_at": datetime.now(timezone.utc),
    }
    await mock_db.users.insert_one(doc)
    return doc


@pytest.mark.asyncio
async def test_passkey_config_and_unauth_guard(async_client, monkeypatch):
    monkeypatch.setenv("PUBLIC_SITE_URL", "https://labtnl.site")
    monkeypatch.delenv("WEBAUTHN_RP_ID", raising=False)
    monkeypatch.delenv("WEBAUTHN_ORIGIN", raising=False)

    cfg = await async_client.get("/auth/passkeys/config")
    assert cfg.status_code == 200
    assert cfg.json() == {"enabled": True, "rp_id": "labtnl.site", "rp_name": "TNL Studio"}

    assert (await async_client.get("/auth/passkeys")).status_code == 401
    assert (await async_client.post("/auth/passkeys/register/options")).status_code == 401


@pytest.mark.asyncio
async def test_passkey_register_list_rename_delete_and_isolation(async_client, mock_db, monkeypatch):
    monkeypatch.setenv("PUBLIC_SITE_URL", "https://labtnl.site")
    monkeypatch.setenv("COOKIE_SECURE", "false")
    user_a = await _make_user(mock_db, "alice.pk@its.ac.id")
    user_b = await _make_user(mock_db, "bob.pk@its.ac.id")

    login_a = await async_client.post("/auth/login", json={"email": user_a["email"], "password": "StrongPass123!"})
    assert login_a.status_code == 200
    cookies_a = dict(login_a.cookies)

    login_b = await async_client.post("/auth/login", json={"email": user_b["email"], "password": "StrongPass123!"})
    assert login_b.status_code == 200
    cookies_b = dict(login_b.cookies)

    # 1. Registration options return valid unpadded Base64URL challenge & user handle
    opts_res = await async_client.post("/auth/passkeys/register/options", cookies=cookies_a)
    assert opts_res.status_code == 200
    opts = opts_res.json()
    assert opts["rp"]["id"] == "labtnl.site"
    assert opts["authenticatorSelection"]["residentKey"] == "required"
    assert opts["authenticatorSelection"]["userVerification"] == "preferred"
    assert passkey_auth.CHALLENGE_COOKIE in opts_res.cookies
    reg_cookie = opts_res.cookies[passkey_auth.CHALLENGE_COOKIE]

    fake_cred_bytes = b"test-cred-alice-001"
    fake_cred_id = bytes_to_base64url(fake_cred_bytes)
    fake_pubkey = b"\xa5\x01\x02\x03\x26\x20\x01"
    seen_args = {}

    def fake_verify_reg(**kwargs):
        seen_args.update(kwargs)
        return types.SimpleNamespace(
            credential_id=fake_cred_bytes,
            credential_public_key=fake_pubkey,
            sign_count=0,
            aaguid="ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4",
            credential_device_type=CredentialDeviceType.MULTI_DEVICE,
            credential_backed_up=True,
        )

    monkeypatch.setattr(passkey_auth, "verify_registration_response", fake_verify_reg)

    verify_res = await async_client.post(
        "/auth/passkeys/register/verify",
        cookies={**cookies_a, passkey_auth.CHALLENGE_COOKIE: reg_cookie},
        json={
            "name": "MacBook Touch ID",
            "credential": {
                "id": fake_cred_id,
                "rawId": fake_cred_id,
                "type": "public-key",
                "response": {"transports": ["internal", "hybrid", "invalid-transport"]},
            },
        },
    )
    assert verify_res.status_code == 200
    saved = verify_res.json()
    assert saved["id"] == fake_cred_id
    assert saved["name"] == "MacBook Touch ID"
    assert saved["transports"] == ["internal", "hybrid"]
    assert "public_key" not in saved
    assert seen_args["require_user_verification"] is False
    assert seen_args["expected_rp_id"] == "labtnl.site"
    assert "https://labtnl.site" in seen_args["expected_origin"]
    assert "https://www.labtnl.site" in seen_args["expected_origin"]
    assert seen_args["expected_challenge"] == base64url_to_bytes(opts["challenge"])

    # 2. Replaying the same challenge cookie fails
    replay_res = await async_client.post(
        "/auth/passkeys/register/verify",
        cookies={**cookies_a, passkey_auth.CHALLENGE_COOKIE: reg_cookie},
        json={"credential": {"id": fake_cred_id}},
    )
    assert replay_res.status_code == 400

    # 3. Duplicate credential ID rejected (409)
    opts_res2 = await async_client.post("/auth/passkeys/register/options", cookies=cookies_a)
    assert opts_res2.json()["excludeCredentials"][0]["id"] == fake_cred_id
    dup_res = await async_client.post(
        "/auth/passkeys/register/verify",
        cookies={**cookies_a, passkey_auth.CHALLENGE_COOKIE: opts_res2.cookies[passkey_auth.CHALLENGE_COOKIE]},
        json={"credential": {"id": fake_cred_id}},
    )
    assert dup_res.status_code == 409

    # 4. List returns rp_id and valid unpadded Base64URL user_id
    list_res = await async_client.get("/auth/passkeys", cookies=cookies_a)
    assert list_res.status_code == 200
    listed = list_res.json()
    assert listed["rp_id"] == "labtnl.site"
    assert passkey_auth._is_valid_b64url(listed["user_id"])
    assert len(listed["credentials"]) == 1

    # 5. Another user cannot rename or delete Alice's passkey
    assert (await async_client.put(f"/auth/passkeys/{fake_cred_id}", cookies=cookies_b, json={"name": "Hijack"})).status_code == 404
    assert (await async_client.delete(f"/auth/passkeys/{fake_cred_id}", cookies=cookies_b)).status_code == 404

    # 6. Owner can rename and delete
    ren = await async_client.put(f"/auth/passkeys/{fake_cred_id}", cookies=cookies_a, json={"name": "Office Key"})
    assert ren.status_code == 200 and ren.json()["name"] == "Office Key"
    dlt = await async_client.delete(f"/auth/passkeys/{fake_cred_id}", cookies=cookies_a)
    assert dlt.status_code == 200
    assert (await async_client.get("/auth/passkeys", cookies=cookies_a)).json()["credentials"] == []


@pytest.mark.asyncio
async def test_passkey_discoverable_login_and_unknown_404(async_client, mock_db, monkeypatch):
    monkeypatch.setenv("PUBLIC_SITE_URL", "https://labtnl.site")
    monkeypatch.setenv("COOKIE_SECURE", "false")
    user = await _make_user(mock_db, "charlie.pk@its.ac.id")
    cred_id = bytes_to_base64url(b"charlie-passkey-1")
    user_handle = bytes_to_base64url(b"charlie-user-handle-0123456789ab")
    await mock_db.passkeys.insert_one({
        "id": cred_id,
        "user_id": user["id"],
        "passkey_user_id": user_handle,
        "public_key": bytes_to_base64url(b"fake-cose-pubkey"),
        "sign_count": 3,
        "aaguid": "00000000-0000-0000-0000-000000000000",
        "device_type": "multiDevice",
        "backed_up": True,
        "transports": ["internal"],
        "name": "Phone",
        "created_at": datetime.now(timezone.utc),
        "last_used_at": None,
    })

    # Unknown credential returns explicit 404 for Signal API cleanup
    opt_unknown = await async_client.post("/auth/passkeys/login/options")
    assert opt_unknown.status_code == 200
    assert opt_unknown.json()["allowCredentials"] == []
    assert opt_unknown.json()["rpId"] == "labtnl.site"
    unknown_id = bytes_to_base64url(b"missing-cred-xyz")
    miss = await async_client.post(
        "/auth/passkeys/login/verify",
        cookies={passkey_auth.CHALLENGE_COOKIE: opt_unknown.cookies[passkey_auth.CHALLENGE_COOKIE]},
        json={"credential": {"id": unknown_id, "response": {}}},
    )
    assert miss.status_code == 404

    # Valid discoverable login updates sign_count, last_used_at, and sets tnl_session cookie
    opt_ok = await async_client.post("/auth/passkeys/login/options")
    captured = {}

    def fake_verify_auth(**kwargs):
        captured.update(kwargs)
        return types.SimpleNamespace(
            credential_id=b"charlie-passkey-1",
            new_sign_count=4,
            credential_device_type=CredentialDeviceType.MULTI_DEVICE,
            credential_backed_up=True,
            user_verified=True,
        )

    monkeypatch.setattr(passkey_auth, "verify_authentication_response", fake_verify_auth)
    ok = await async_client.post(
        "/auth/passkeys/login/verify",
        cookies={passkey_auth.CHALLENGE_COOKIE: opt_ok.cookies[passkey_auth.CHALLENGE_COOKIE]},
        json={"credential": {"id": cred_id, "response": {"userHandle": user_handle}}},
    )
    assert ok.status_code == 200
    assert ok.json()["email"] == user["email"]
    assert "tnl_session" in ok.cookies
    assert captured["credential_current_sign_count"] == 3
    assert captured["require_user_verification"] is False

    stored = await mock_db.passkeys.find_one({"id": cred_id})
    assert stored["sign_count"] == 4
    assert stored["last_used_at"] is not None

    # Expired challenge rejected
    expired_cid = "expired-cid-1"
    await mock_db.webauthn_challenges.insert_one({
        "id": expired_cid,
        "purpose": "login",
        "challenge": bytes_to_base64url(b"0" * 32),
        "rp_id": "labtnl.site",
        "expected_uv": "preferred",
        "expires_at": datetime.now(timezone.utc) - timedelta(minutes=1),
    })
    exp = await async_client.post(
        "/auth/passkeys/login/verify",
        cookies={passkey_auth.CHALLENGE_COOKIE: expired_cid},
        json={"credential": {"id": cred_id, "response": {}}},
    )
    assert exp.status_code == 400
    await mock_db.passkeys.delete_one({"id": cred_id})
