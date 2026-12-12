"""Verification for the itemized Room B-301 cabinet equipment catalog and sync script."""

from __future__ import annotations

import pytest
from mongomock_motor import AsyncMongoMockClient

from data.equipment_inventory import CABINET_EQUIPMENT_SPECS, build_cabinet_equipment
from lib.sync_equipment_inventory import sync_cabinet_equipment


def test_cabinet_equipment_catalog_completeness_and_uniqueness():
    assert len(CABINET_EQUIPMENT_SPECS) == 62

    models = build_cabinet_equipment()
    assert len(models) == 62

    by_cabinet = {
        "Ruang B-301 · Lemari 1": 0,
        "Ruang B-301 · Lemari 2": 0,
        "Ruang B-301 · Lemari 3": 0,
    }
    seen_keys: set[tuple[str, str]] = set()
    for eq in models:
        assert eq.location in by_cabinet
        by_cabinet[eq.location] += 1
        assert eq.name.strip()
        assert (eq.name_id or "").strip()
        assert eq.specs.strip()
        assert (eq.specs_id or "").strip()
        assert eq.published is True
        assert eq.quantity >= 1
        key = (eq.location, eq.name)
        assert key not in seen_keys, f"Duplicate cabinet equipment key: {key}"
        seen_keys.add(key)

    assert by_cabinet == {
        "Ruang B-301 · Lemari 1": 21,
        "Ruang B-301 · Lemari 2": 23,
        "Ruang B-301 · Lemari 3": 18,
    }


@pytest.mark.asyncio
async def test_sync_cabinet_equipment_is_idempotent_and_preserves_featured(monkeypatch):
    mock_db = AsyncMongoMockClient()["test_sync_equipment_db"]
    monkeypatch.setattr("lib.sync_equipment_inventory.invalidate_public_cache", lambda *_a, **_kw: _noop())

    await mock_db.equipment.insert_one(
        {
            "id": "featured-1",
            "name": "Proxmox Virtualization 3-Node Cluster",
            "category": "server",
            "location": "Ruang B-301 (Server Rack 1)",
            "photo_url": "/api/media-files/illustrative/hero-network-rack.jpg",
            "published": True,
            "order": 1,
        }
    )

    dry = await sync_cabinet_equipment(apply=False, database=mock_db)
    assert dry["inserted"] == 62
    assert dry["total_published"] == 1

    first = await sync_cabinet_equipment(apply=True, database=mock_db)
    assert first["inserted"] == 62
    assert first["updated"] == 0
    assert first["total_published"] == 63

    second = await sync_cabinet_equipment(apply=True, database=mock_db)
    assert second["inserted"] == 0
    assert second["updated"] == 0
    assert second["unchanged"] == 62
    assert second["total_published"] == 63

    featured = await mock_db.equipment.find_one({"id": "featured-1"})
    assert featured is not None
    assert featured["photo_url"] == "/api/media-files/illustrative/hero-network-rack.jpg"

    # Admin CMS edits (name, location, visibility, specs, quantity, category, photos) must survive later syncs
    # without creating duplicate records or modifying existing timestamps.
    ip_phone_before = await mock_db.equipment.find_one({"location": "Ruang B-301 · Lemari 1", "name": "IP Phone"})
    assert ip_phone_before is not None
    original_updated_at = ip_phone_before["updated_at"]

    await mock_db.equipment.update_one(
        {"_id": ip_phone_before["_id"]},
        {
            "$set": {
                "name": "Mitel IP Phone (Renamed in CMS)",
                "location": "Ruang B-301 · Lemari 3",
                "published": False,
                "quantity": 24,
                "specs": "Brand: Mitel · Custom CMS edited specs.",
                "category": "VoIP Hardware",
                "photo_url": "/api/media-files/equipment/custom.webp",
            }
        },
    )
    after_edit = await sync_cabinet_equipment(apply=True, database=mock_db)
    assert after_edit["inserted"] == 0
    assert after_edit["updated"] == 0
    assert after_edit["unchanged"] == 62
    assert after_edit["total_published"] == 62
    assert await mock_db.equipment.count_documents({}) == 63

    ip_phone = await mock_db.equipment.find_one({"_id": ip_phone_before["_id"]})
    assert ip_phone is not None
    assert ip_phone["name"] == "Mitel IP Phone (Renamed in CMS)"
    assert ip_phone["location"] == "Ruang B-301 · Lemari 3"
    assert ip_phone["updated_at"] == original_updated_at
    assert ip_phone["published"] is False
    assert ip_phone["quantity"] == 24
    assert ip_phone["specs"] == "Brand: Mitel · Custom CMS edited specs."
    assert ip_phone["category"] == "VoIP Hardware"
    assert ip_phone["photo_url"] == "/api/media-files/equipment/custom.webp"


@pytest.mark.asyncio
async def test_admin_equipment_bilingual_search_and_location_filter(async_client, admin_cookies):
    items = [
        {
            "name": "Unique Probe Adapter",
            "name_id": "Adaptor Probe Unik Bahasa Indonesia",
            "category": "other",
            "specs": "Unbranded / Lab Inventory · Power cords.",
            "specs_id": "Inventaris Lab · Beragam kabel daya dalam satu kotak.",
            "location": "Ruang B-301 · Lemari 1",
            "quantity": 1,
            "published": True,
        },
        {
            "name": "Unique Lemari 2 Router",
            "name_id": "Router Lemari 2 Unik",
            "category": "networking",
            "specs": "Brand: MikroTik · RouterOS.",
            "specs_id": "Merk: MikroTik · Router RouterOS.",
            "location": "Ruang B-301 · Lemari 2",
            "quantity": 6,
            "published": True,
        },
        {
            "name": "Legacy Cabinet 10 Item",
            "name_id": "Perangkat Lemari 10",
            "category": "other",
            "specs": "Stored in cabinet 10.",
            "location": "Ruang B-301 · Lemari 10",
            "quantity": 1,
            "published": True,
        },
    ]
    for item in items:
        r = await async_client.post("/admin/content/equipment", cookies=admin_cookies, json=item)
        assert r.status_code == 201, r.text

    # Search by Indonesian localized name_id
    q_id = await async_client.get("/admin/content/equipment", params={"q": "Adaptor Probe Unik"}, cookies=admin_cookies)
    assert q_id.status_code == 200
    assert [row["name"] for row in q_id.json()["items"]] == ["Unique Probe Adapter"]

    # Filter by Lemari 1 with boundary precision (must not match Lemari 2 or Lemari 10)
    loc_res = await async_client.get("/admin/content/equipment", params={"location": "Lemari 1"}, cookies=admin_cookies)
    assert loc_res.status_code == 200
    names = [row["name"] for row in loc_res.json()["items"]]
    assert "Unique Probe Adapter" in names
    assert "Unique Lemari 2 Router" not in names
    assert "Legacy Cabinet 10 Item" not in names


@pytest.mark.asyncio
async def test_sync_cabinet_equipment_invalidates_cache_on_partial_failure(monkeypatch):
    mock_db = AsyncMongoMockClient()["test_sync_equipment_fail_db"]
    coll = mock_db.equipment
    invalidations: list[str] = []

    async def _track_invalidate(bucket: str = "") -> None:
        invalidations.append(bucket)

    monkeypatch.setattr("lib.sync_equipment_inventory.invalidate_public_cache", _track_invalidate)

    calls = 0
    orig_update = coll.update_one

    async def _failing_update(*args, **kwargs):
        nonlocal calls
        calls += 1
        if calls == 3:
            raise RuntimeError("simulated transient write failure")
        return await orig_update(*args, **kwargs)

    monkeypatch.setattr(coll, "update_one", _failing_update)

    class _ProxyDb:
        equipment = coll

    with pytest.raises(RuntimeError, match="simulated transient write failure"):
        await sync_cabinet_equipment(apply=True, database=_ProxyDb())

    assert invalidations == ["equipment"]


async def _noop() -> None:
    return None
