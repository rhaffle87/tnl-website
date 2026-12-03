"""Tests for ADR-004 Redis public API response caching, invalidation, isolation, and fail-open behavior."""

from datetime import datetime, timezone
from uuid import uuid4

import pytest
from redis.exceptions import RedisError

import lib.auth
import lib.cache


@pytest.mark.asyncio
async def test_public_cache_hit_and_invalidation_on_post_update(async_client, mock_db, admin_cookies):
    slug = f"cache-post-{uuid4().hex[:8]}"
    post_res = await async_client.post(
        "/admin/content/posts",
        cookies=admin_cookies,
        json={
            "title": "Initial Cached Post",
            "title_id": "Pos Awal",
            "slug": slug,
            "excerpt": "Network lab benchmark report on optical links.",
            "body": "<p>Detailed fiber optics measurement at Lab TNL Room B-301.</p>",
            "category": "Research",
            "status": "published",
        },
    )
    assert post_res.status_code == 201, post_res.text
    post_id = post_res.json()["id"]

    try:
        first = await async_client.get(f"/public/posts/{slug}")
        assert first.status_code == 200
        assert first.headers.get("X-Cache") == "MISS"
        assert first.json()["title"] == "Initial Cached Post"

        second = await async_client.get(f"/public/posts/{slug}")
        assert second.status_code == 200
        assert second.headers.get("X-Cache") == "HIT"
        assert second.json()["title"] == "Initial Cached Post"

        update_res = await async_client.patch(
            f"/admin/content/posts/{post_id}",
            cookies=admin_cookies,
            json={"title": "Updated Post Title", "status": "published"},
        )
        assert update_res.status_code == 200, update_res.text

        third = await async_client.get(f"/public/posts/{slug}")
        assert third.status_code == 200
        assert third.headers.get("X-Cache") == "MISS"
        assert third.json()["title"] == "Updated Post Title"
    finally:
        await mock_db.posts.delete_one({"id": post_id})


@pytest.mark.asyncio
async def test_public_settings_and_pages_cache_lifecycle(async_client, admin_cookies):
    r1 = await async_client.get("/public/settings")
    assert r1.status_code == 200
    assert r1.headers.get("X-Cache") == "MISS"

    r2 = await async_client.get("/public/settings")
    assert r2.status_code == 200
    assert r2.headers.get("X-Cache") == "HIT"

    p1 = await async_client.get("/public/pages/home")
    assert p1.status_code == 200
    assert p1.headers.get("X-Cache") == "MISS"

    p2 = await async_client.get("/public/pages/home")
    assert p2.status_code == 200
    assert p2.headers.get("X-Cache") == "HIT"

    # Settings mutation invalidates settings & stats caches
    original_short = r1.json().get("short_name") or "TNL"
    upd = await async_client.put(
        "/admin/settings",
        cookies=admin_cookies,
        json={"short_name": original_short},
    )
    assert upd.status_code == 200
    r3 = await async_client.get("/public/settings")
    assert r3.status_code == 200
    assert r3.headers.get("X-Cache") == "MISS"


@pytest.mark.asyncio
async def test_public_practicum_never_cached_across_user_roles(async_client, mock_db):
    user_id = f"asst-cache-{uuid4().hex[:8]}"
    email = f"{user_id}@student.its.ac.id"
    await mock_db.users.insert_one({
        "id": user_id,
        "name": "Lab Assistant",
        "email": email,
        "role": "contributor",
        "divisions": ["Academic"],
        "active": True,
        "password_hash": lib.auth.hash_password("TempPass123!"),
        "created_at": datetime.now(timezone.utc),
    })
    token = await lib.auth.create_session(user_id)
    try:
        anon = await async_client.get("/public/practicum")
        assert anon.status_code == 200
        assert "X-Cache" not in anon.headers
        assert all(item.get("can_access_modules") is False for item in anon.json())

        authed = await async_client.get("/public/practicum", cookies={"tnl_session": token})
        assert authed.status_code == 200
        assert "X-Cache" not in authed.headers
        assert all(item.get("can_access_modules") is True for item in authed.json())
    finally:
        await mock_db.sessions.delete_many({"user_id": user_id})
        await mock_db.users.delete_one({"id": user_id})


@pytest.mark.asyncio
async def test_public_cache_fails_open_when_redis_is_unavailable(async_client, monkeypatch):
    class BrokenRedis:
        async def get(self, *args, **kwargs):
            raise RedisError("redis down")

        async def set(self, *args, **kwargs):
            raise RedisError("redis down")

        def pipeline(self, *args, **kwargs):
            raise RedisError("redis down")

        async def aclose(self):
            return None

    monkeypatch.setattr(lib.cache, "_cache", None)
    monkeypatch.setattr(lib.cache.redis, "from_url", lambda *args, **kwargs: BrokenRedis())

    res = await async_client.get("/public/stats")
    assert res.status_code == 200
    assert res.headers.get("X-Cache") == "MISS"
    assert "room" in res.json()


@pytest.mark.asyncio
async def test_business_midnight_refreshes_cached_settings_and_event_states(async_client, mock_db, monkeypatch):
    from routers import public

    today = ["2026-12-01"]
    monkeypatch.setattr(public, "today_iso", lambda: today[0])
    ev = {"id": uuid4().hex, "slug": uuid4().hex, "title": "Midnight registration window",
          "status": "published", "start_date": "2026-12-02", "end_date": "2026-12-05",
          "reg_open_date": "2026-12-02", "registration_deadline": "2026-12-06", "registration_open": True}
    await mock_db.events.insert_one(ev)
    try:
        paths = ["/public/settings", "/public/events", f"/public/events/{ev['slug']}"]
        for path in paths:
            assert (await async_client.get(path)).headers["X-Cache"] == "MISS"
            assert (await async_client.get(path)).headers["X-Cache"] == "HIT"

        today[0] = "2026-12-02"
        for path in paths:
            response = await async_client.get(path)
            assert response.headers["X-Cache"] == "MISS"
            body = response.json()
            if isinstance(body, list):
                body = next(item for item in body if item["id"] == ev["id"])
            assert body["server_today"] == "2026-12-02"
            if path != "/public/settings":
                assert body["registration_state"] == "open"
            assert (await async_client.get(path)).headers["X-Cache"] == "HIT"
    finally:
        await mock_db.events.delete_one({"id": ev["id"]})
        await mock_db.workflow_events.delete_one({"_id": ev["id"]})


@pytest.mark.asyncio
async def test_event_registration_draft_stays_private_until_publish_then_invalidates_cache(
        async_client, mock_db, admin_cookies):
    ev = {"id": uuid4().hex, "slug": uuid4().hex, "title": "Routing workshop registration",
          "description": "Hands-on network routing workshop at the telecommunications laboratory.",
          "status": "published", "type": "training", "start_date": "2099-12-02", "end_date": "2099-12-05",
          "reg_open_date": "2020-01-01", "registration_deadline": "2099-12-06",
          "registration_open": True, "capacity": 1, "form_fields": [{"type": "text", "label": "Name"}]}
    await mock_db.events.insert_one(ev)
    path = f"/public/events/{ev['slug']}"
    try:
        assert (await async_client.get(path)).json()["registration_open"] is True
        assert (await async_client.get(path)).headers["X-Cache"] == "HIT"
        changed = {"registration_open": False, "reg_open_date": "2099-12-02",
                   "registration_deadline": "2099-12-07", "capacity": 2}
        staged = await async_client.patch(f"/admin/content/events/{ev['id']}", cookies=admin_cookies,
                                          json={**changed, "save_as_draft": True})
        assert staged.status_code == 200, staged.text
        still_live = await async_client.get(path)
        assert still_live.headers["X-Cache"] == "MISS"
        assert still_live.json()["registration_open"] is True
        assert still_live.json()["capacity"] == 1
        assert "draft" not in still_live.json()
        assert (await async_client.get(path)).headers["X-Cache"] == "HIT"

        published = await async_client.patch(f"/admin/content/events/{ev['id']}", cookies=admin_cookies,
                                             json={"status": "published"})
        assert published.status_code == 200, published.text
        fresh = await async_client.get(path)
        assert fresh.headers["X-Cache"] == "MISS"
        for field, value in changed.items():
            assert fresh.json()[field] == value
        assert fresh.json()["closed_reason"] == "closed"
    finally:
        await mock_db.events.delete_one({"id": ev["id"]})
        await mock_db.workflow_events.delete_one({"_id": ev["id"]})
