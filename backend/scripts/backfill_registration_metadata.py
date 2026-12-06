"""Backfill derived attachment keys and classify legacy consent without inventing evidence.

Dry-run is the default. No acceptance, timestamp, locale, policy revision or private
upload URL is changed. A reviewed private backup is required before applying.
"""
from __future__ import annotations

import argparse
import asyncio
import os
from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from lib.privacy import upload_keys  # noqa: E402


def metadata_patch(row: dict) -> dict:
    patch = {}
    keys = [] if row.get("anonymized") else upload_keys(row)
    if row.get("attachment_keys") != keys:
        patch["attachment_keys"] = keys
    # Absence of a recorded revision cannot be repaired by assigning today's
    # policy to an old acceptance. Make that uncertainty explicit instead.
    if not row.get("consent_policy_revision"):
        if row.get("consent_revision_verified") is not False:
            patch["consent_revision_verified"] = False
        if row.get("consent_evidence_status") != "legacy_unverified":
            patch["consent_evidence_status"] = "legacy_unverified"
    return patch


async def backfill_registration_metadata(database, *, apply: bool = False) -> dict:
    result = {"scanned": 0, "changed": 0, "attachment_keys": 0, "legacy_consent_classified": 0}
    async for row in database.registrations.find({}):
        result["scanned"] += 1
        patch = metadata_patch(row)
        if not patch:
            continue
        result["changed"] += 1
        result["attachment_keys"] += "attachment_keys" in patch
        result["legacy_consent_classified"] += "consent_evidence_status" in patch
        if apply:
            # Fence every source and destination field used by the transform.
            # A concurrent privacy action or registration edit must win.
            query = {"_id": row["_id"]}
            for key in ["data", "anonymized", "privacy_pending", "consent_policy_revision", *patch]:
                query[key] = row[key] if key in row else {"$exists": False}
            updated = await database.registrations.update_one(query, {"$set": patch})
            if not updated.matched_count:
                raise RuntimeError("A registration changed during backfill; inspect before retrying.")
    return result


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true")
    parsed = parser.parse_args(argv)
    if parsed.apply and os.environ.get("ALLOW_REGISTRATION_METADATA_BACKFILL") != "1":
        parser.error("--apply requires ALLOW_REGISTRATION_METADATA_BACKFILL=1")
    return parsed


async def main(args: argparse.Namespace) -> None:
    import json
    from lib.db import client, db
    try:
        print(json.dumps({"apply": args.apply, **await backfill_registration_metadata(db, apply=args.apply)}))
    finally:
        client.close()


if __name__ == "__main__":
    asyncio.run(main(parse_args()))
