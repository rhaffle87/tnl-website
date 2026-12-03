import pytest

from lib.settings import invalidate_settings_cache


@pytest.mark.asyncio
async def test_performance_is_off_by_default(async_client, mock_db):
    response = await async_client.post("/public/performance", json={})
    assert response.status_code == 404
    assert await mock_db.performance_daily.count_documents({}) == 0


@pytest.mark.asyncio
async def test_performance_aggregates_without_visitor_records(async_client, mock_db):
    await mock_db.settings.update_one({"id": "settings"}, {"$set": {"web_vitals_enabled": True}})
    invalidate_settings_cache()
    data = {"page_kind": "event", "device": "mobile", "metrics": [{"name": "LCP", "value": 2200}]}
    for _ in range(2):
        response = await async_client.post("/public/performance", json=data)
        assert response.status_code == 204, response.text
    rows = await mock_db.performance_daily.find({}).to_list(10)
    assert len(rows) == 1 and rows[0]["count"] == 2 and rows[0]["sum"] == 4400
    assert set(rows[0]) == {"_id", "day", "metric", "page_kind", "device", "expires_at", "count", "sum", "buckets"}
    invalid = await async_client.post("/public/performance", json={**data, "url": "/private/person@example.test"})
    assert invalid.status_code == 422
    oversized = await async_client.post("/public/performance", content=b"x" * 2049)
    assert oversized.status_code == 413
    cross_site = await async_client.post("/public/performance", json=data, headers={"Origin": "https://untrusted.example"})
    assert cross_site.status_code == 403


@pytest.mark.asyncio
async def test_performance_summary_requires_permission_and_labels_histogram_bound(async_client, mock_db, admin_cookies):
    from datetime import datetime, timedelta, timezone
    day = datetime.now(timezone.utc).date().isoformat()
    await mock_db.performance_daily.insert_one({"_id": "summary-probe", "day": day,
        "metric": "LCP", "page_kind": "other", "device": "desktop", "count": 4,
        "sum": 6000, "buckets": {"b3": 2, "b10": 2}})
    old_day = (datetime.now(timezone.utc) - timedelta(days=7)).date().isoformat()
    await mock_db.performance_daily.insert_one({"_id": "outside-seven-calendar-days", "day": old_day,
        "metric": "LCP", "page_kind": "home", "device": "desktop", "count": 1,
        "sum": 1000, "buckets": {"b7": 1}})
    assert (await async_client.get("/admin/performance")).status_code == 401
    response = await async_client.get("/admin/performance", cookies=admin_cookies)
    assert response.status_code == 200
    report = response.json()
    assert all(row["day"] != old_day for row in report["rows"])
    row = next(row for row in report["rows"] if row["page_kind"] == "other")
    assert row["p75_upper_bound"] == 2500
    assert row["mean"] == 1500
    assert "not an exact percentile" in report["percentile_method"]
    assert "_id" not in row and "expires_at" not in row
