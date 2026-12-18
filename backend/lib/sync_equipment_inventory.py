"""Idempotent insert-only sync for the 62 Room B-301 cabinet equipment items.

Dry-run by default. Pass ``--apply`` to insert missing cabinet items into
MongoDB and invalidate the public equipment read cache. Existing records are
never overwritten so CMS edits (specs, quantity, category, photos, or
unpublished visibility) remain the source of truth across deployments.
"""

from __future__ import annotations

import argparse
import asyncio
from datetime import datetime, timezone
from typing import Any

from pymongo import ASCENDING, IndexModel

from data.equipment_inventory import build_cabinet_equipment
from lib.cache import invalidate_public_cache
from lib.db import db


async def _ensure_cabinet_unique_index(target_db: Any) -> None:
    """Enforce unique (location, name) for Room B-301 cabinet items atomically."""
    try:
        await target_db.equipment.create_indexes(
            [
                IndexModel(
                    [("location", ASCENDING), ("name", ASCENDING)],
                    name="cabinet_location_name_unique",
                    unique=True,
                    partialFilterExpression={
                        "location": {
                            "$gte": "Ruang B-301 · Lemari ",
                            "$lt": "Ruang B-301 · Lemari ~",
                        }
                    },
                )
            ]
        )
    except NotImplementedError:
        # Mock DB engines (e.g., older mongomock builds) may not support partialFilterExpression.
        pass


async def sync_cabinet_equipment(*, apply: bool = False, database: Any = None) -> dict[str, int]:
    target_db = database if database is not None else db
    items = build_cabinet_equipment()
    inserted = 0
    unchanged = 0
    wrote = False
    now = datetime.now(timezone.utc)

    if apply:
        await _ensure_cabinet_unique_index(target_db)

    try:
        for eq in items:
            # Match by deterministic catalog ID first, falling back to (location, name)
            # for items seeded prior to deterministic IDs.
            existing = await target_db.equipment.find_one(
                {"$or": [{"id": eq.id}, {"location": eq.location, "name": eq.name}]},
                {"_id": 1},
            )
            if existing is not None:
                unchanged += 1
                continue

            if not apply:
                inserted += 1
                continue

            insert_doc: dict[str, Any] = {
                "id": eq.id,
                "name": eq.name,
                "name_id": eq.name_id,
                "category": eq.category,
                "category_id": eq.category_id,
                "specs": eq.specs,
                "specs_id": eq.specs_id,
                "quantity": eq.quantity,
                "location": eq.location,
                "location_id": eq.location_id,
                "status": eq.status,
                "photo_url": eq.photo_url,
                "photo_alt": eq.photo_alt,
                "gallery_images": list(eq.gallery_images),
                "order": eq.order,
                "published": True,
                "needs_review": False,
                "issues": [],
                "created_at": now,
                "updated_at": now,
            }
            res = await target_db.equipment.update_one(
                {"id": eq.id},
                {"$setOnInsert": insert_doc},
                upsert=True,
            )
            if res.upserted_id is not None:
                inserted += 1
                wrote = True
            else:
                unchanged += 1
    finally:
        if apply and wrote:
            await invalidate_public_cache("equipment")

    total_published = await target_db.equipment.count_documents({"published": True})
    return {
        "catalog_size": len(items),
        "inserted": inserted,
        "updated": 0,
        "unchanged": unchanged,
        "total_published": total_published,
        "applied": int(apply),
    }


async def _main() -> None:
    parser = argparse.ArgumentParser(description="Sync missing Room B-301 cabinet equipment into MongoDB.")
    parser.add_argument("--apply", action="store_true", help="Write changes instead of running dry-run.")
    args = parser.parse_args()
    summary = await sync_cabinet_equipment(apply=args.apply)
    mode = "APPLIED" if args.apply else "DRY RUN"
    print(
        f"[{mode}] catalog={summary['catalog_size']} "
        f"inserted={summary['inserted']} updated={summary['updated']} "
        f"unchanged={summary['unchanged']} total_published={summary['total_published']}"
    )


if __name__ == "__main__":
    asyncio.run(_main())
