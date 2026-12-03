"""Session storage must not itself become a reusable authentication credential."""

from datetime import datetime, timedelta, timezone

import pytest

from lib.auth import create_session, destroy_session, session_query


@pytest.mark.asyncio
async def test_new_sessions_store_digest_not_cookie_value(mock_db, async_client):
    user = await mock_db.users.find_one({"email": "admin@its.ac.id"})
    token = await create_session(user["id"])
    row = await mock_db.sessions.find_one(session_query(token))
    assert row["token"] != token
    assert row["token"].startswith("sha256:")
    response = await async_client.get("/auth/me", cookies={"tnl_session": token})
    assert response.status_code == 200
    # A database dump's digest cannot be replayed as a bearer cookie.
    response = await async_client.get("/auth/me", cookies={"tnl_session": row["token"]})
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_legacy_session_migrates_without_extending_expiry(mock_db, async_client):
    user = await mock_db.users.find_one({"email": "admin@its.ac.id"})
    now = datetime.now(timezone.utc)
    count_before = await mock_db.sessions.count_documents({"user_id": user["id"]})
    await mock_db.sessions.insert_one({"token": "legacy-existing-cookie", "user_id": user["id"],
        "auth_version": user.get("auth_version", 0),
        "created_at": now, "expires_at": now + timedelta(hours=2)})
    before = await mock_db.sessions.find_one({"token": "legacy-existing-cookie"})
    response = await async_client.get("/auth/me", cookies={"tnl_session": "legacy-existing-cookie"})
    assert response.status_code == 200
    after = await mock_db.sessions.find_one({"_id": before["_id"]})
    assert after["token"].startswith("sha256:")
    assert after["expires_at"] == before["expires_at"]
    assert after["created_at"] == before["created_at"]
    assert await mock_db.sessions.count_documents({"user_id": user["id"]}) == count_before + 1


@pytest.mark.asyncio
async def test_destroy_digest_session_accepts_cookie_only(mock_db):
    user = await mock_db.users.find_one({"email": "admin@its.ac.id"})
    token = await create_session(user["id"])
    row = await mock_db.sessions.find_one(session_query(token))
    await destroy_session(row["token"])
    assert await mock_db.sessions.find_one({"_id": row["_id"]})
    await destroy_session(token)
    assert not await mock_db.sessions.find_one({"_id": row["_id"]})


@pytest.mark.asyncio
async def test_expired_legacy_session_is_not_revived(mock_db, async_client):
    user = await mock_db.users.find_one({"email": "admin@its.ac.id"})
    expired = datetime.now(timezone.utc) - timedelta(hours=1)
    result = await mock_db.sessions.insert_one({"token": "legacy-expired-cookie", "user_id": user["id"],
        "auth_version": user.get("auth_version", 0), "created_at": expired - timedelta(days=1), "expires_at": expired})
    response = await async_client.get("/auth/me", cookies={"tnl_session": "legacy-expired-cookie"})
    assert response.status_code == 401
    assert await mock_db.sessions.find_one({"_id": result.inserted_id}) is None
