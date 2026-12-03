"""Browser-origin and cache boundaries reproduced during the whole-repository audit."""

from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from lib.auth import session_query


@pytest.mark.asyncio
async def test_cross_origin_cookie_logout_cannot_destroy_session(async_client, mock_db, admin_cookies):
    token = admin_cookies["tnl_session"]
    response = await async_client.post("/auth/logout", cookies=admin_cookies,
                                       headers={"Origin": "https://untrusted.invalid"})
    assert response.status_code == 403
    assert await mock_db.sessions.find_one(session_query(token))


@pytest.mark.asyncio
async def test_same_site_subdomain_is_not_automatically_trusted(async_client, admin_cookies):
    response = await async_client.post("/auth/logout", cookies=admin_cookies,
                                       headers={"Origin": "http://untrusted.test", "Sec-Fetch-Site": "same-site"})
    assert response.status_code == 403


@pytest.mark.asyncio
async def test_cross_site_fetch_metadata_blocks_cookie_mutation_without_origin(async_client, admin_cookies):
    response = await async_client.post("/auth/logout", cookies=admin_cookies,
                                       headers={"Sec-Fetch-Site": "cross-site"})
    assert response.status_code == 403


@pytest.mark.asyncio
@pytest.mark.parametrize("origin", ["http://test", "https://cms.example.org"])
async def test_same_origin_or_explicit_cors_origin_can_logout(async_client, admin_cookies, monkeypatch, origin):
    monkeypatch.setenv("CORS_ORIGINS", "https://cms.example.org")
    response = await async_client.post("/auth/logout", cookies=admin_cookies, headers={"Origin": origin})
    assert response.status_code == 200


@pytest.mark.asyncio
@pytest.mark.parametrize("path", ["/auth/me", "/admin/users", "/admin/settings"])
async def test_private_responses_are_not_cacheable_without_edge_proxy(async_client, admin_cookies, path):
    response = await async_client.get(path, cookies=admin_cookies)
    assert response.status_code == 200
    assert "no-store" in response.headers.get("cache-control", "")
    assert response.headers.get("x-robots-tag") == "noindex, nofollow"


@pytest.mark.asyncio
async def test_registration_rate_limit_runs_before_multipart_parse(async_client, mock_db, monkeypatch, policy_fields):
    from fastapi import HTTPException
    from starlette.requests import Request
    import routers.public

    event_id = "audit-" + uuid4().hex
    await mock_db.events.insert_one({
        "id": event_id, "slug": event_id, "title": "Audit fixture", "status": "published", "registration_open": True,
        "start_date": "2099-01-01", "registration_deadline": "2099-01-01",
        "form_fields": [{"label": "Email", "type": "email", "required": True}],
    })
    limit = AsyncMock(side_effect=HTTPException(429, "Too many attempts"))
    parse = AsyncMock(side_effect=AssertionError("multipart should not be parsed after rate limit"))
    monkeypatch.setattr(routers.public, "rate_limit_async", limit)
    monkeypatch.setattr(Request, "form", parse)
    try:
        response = await async_client.post(f"/registrations/{event_id}", data={**policy_fields, "consent": "true"})
        assert response.status_code == 429
        parse.assert_not_called()
        assert limit.await_args.args[0] == "registration_try"
    finally:
        await mock_db.events.delete_one({"id": event_id})
