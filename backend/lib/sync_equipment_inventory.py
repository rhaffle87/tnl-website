"""Idempotent upsert for the 62 Room B-301 cabinet equipment items.

Dry-run by default. Pass ``--apply`` to write to MongoDB and invalidate the
public equipment read cache. Existing featured testbeds and uploaded photos on
matching records are preserved intact.
"""

from __future__ import annotations

import argparse
import asyncio
from datetime import datetime, timezone
from typing import Any

from data.equipment_inventory import build_cabinet_equipment
from lib.cache import invalidate_public_cache
from lib.db import db


async def sync_cabinet_equipment(*, apply: bool = False, database: Any = None) -> dict[str, int]:
    target_db = database if database is not None else db
    items = build_cabinet_equipment()
    inserted = 0
    updated = 0
    unchanged = 0
    now = datetime.now(timezone.utc)

    for eq in items:
        existing = await target_db.equipment.find_one({"location": eq.location, "name": eq.name})
        if existing is None:
            inserted += 1
            if apply:
                doc = eq.model_dump()
                doc["created_at"] = now
                doc["updated_at"] = now
                await target_db.equipment.insert_one(doc)
            continue

        patch: dict[str, Any] = {
            "name_id": eq.name_id,
            "category": eq.category,
            "category_id": eq.category_id,
            "specs": eq.specs,
            "specs_id": eq.specs_id,
            "quantity": eq.quantity,
            "order": eq.order,
            "published": True,
        }
        changed = any(existing.get(k) != v for k, v in patch.items())
        if changed:
            updated += 1
            if apply:
                patch["updated_at"] = now
                await target_db.equipment.update_one({"_id": existing["_id"]}, {"$set": patch})
        else:
            unchanged += 1

    if apply and (inserted > 0 or updated > 0):
        await invalidate_public_cache("equipment")

    total_published = await target_db.equipment.count_documents({"published": True})
    return {
        "catalog_size": len(items),
        "inserted": inserted,
        "updated": updated,
        "unchanged": unchanged,
        "total_published": total_published,
        "applied": int(apply),
    }


async def _main() -> None:
    parser = argparse.ArgumentParser(description="Sync Room B-301 cabinet equipment into MongoDB.")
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
