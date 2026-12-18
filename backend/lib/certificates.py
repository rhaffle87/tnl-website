"""Minimal public certificate verification ledger decoupled from registration PII.

Only the fields needed for `/verify/{code}` and certificate PDF generation are
stored here (recipient display name, event title/date, code, issued timestamp).
Registration PII (email, NRP, uploads, notes) stays in `registrations` and is
anonymized on the 90-day retention schedule while valid verification records
remain active unless explicitly revoked by a UU PDP erasure request.
"""

from __future__ import annotations

import argparse
import asyncio
import logging

logger = logging.getLogger(__name__)


def participant_display_name(reg: dict) -> str:
    """Display name for a certificate; never falls back to an email address."""
    for key, value in (reg.get("data") or {}).items():
        if ("name" in key or "nama" in key) and isinstance(value, str) and value.strip():
            return value.strip()
    return "Participant"


async def upsert_certificate_record(database, reg: dict, event_doc: dict | None = None) -> dict | None:
    """Persist or refresh the minimal verification entry for an attended registration."""
    if not reg or reg.get("status") != "attended" or reg.get("anonymized") or reg.get("privacy_delete"):
        return None
    recipient_name = participant_display_name(reg)
    if recipient_name == "[anonymized]":
        return None
    code = str(reg.get("certificate_code") or "").strip().upper()
    issued_at = reg.get("certificate_issued_at")
    if not code or not issued_at:
        return None
    if event_doc is None and reg.get("event_id"):
        event_doc = await database.events.find_one(
            {"id": reg.get("event_id")},
            {"title": 1, "title_id": 1, "start_date": 1},
        )
    ev = event_doc or {}
    doc = {
        "code": code,
        "registration_id": reg.get("id") or "",
        "event_id": reg.get("event_id") or "",
        "recipient_name": recipient_name,
        "event_title": reg.get("event_title") or ev.get("title") or "",
        "event_title_id": reg.get("event_title_id") or ev.get("title_id") or "",
        "event_date": ev.get("start_date") or "",
        "issued_at": issued_at,
        "revoked": False,
    }
    await database.certificates.update_one({"code": code}, {"$set": doc}, upsert=True)
    return doc


async def revoke_certificate_for_registration(database, reg_id: str) -> int:
    """Remove any minimal certificate record tied to an erased registration."""
    if not reg_id:
        return 0
    res = await database.certificates.delete_many({"registration_id": reg_id})
    return int(getattr(res, "deleted_count", 0))


async def backfill_certificates(database, *, apply: bool = False) -> dict:
    """Copy existing issued non-anonymized certificates into the minimal ledger."""
    query = {
        "status": "attended",
        "anonymized": {"$ne": True},
        "privacy_pending": {"$ne": True},
        "certificate_code": {"$type": "string", "$gt": ""},
        "certificate_issued_at": {"$ne": None},
    }
    rows = await database.registrations.find(query).to_list(None)
    if not apply:
        return {"eligible": len(rows), "upserted": 0, "applied": False}
    events_by_id: dict[str, dict] = {}
    event_ids = sorted({r.get("event_id") for r in rows if r.get("event_id")})
    if event_ids:
        async for ev in database.events.find({"id": {"$in": event_ids}}, {"id": 1, "title": 1, "title_id": 1, "start_date": 1}):
            events_by_id[ev["id"]] = ev
    upserted = 0
    for reg in rows:
        if await upsert_certificate_record(database, reg, event_doc=events_by_id.get(reg.get("event_id") or "")):
            upserted += 1
    return {"eligible": len(rows), "upserted": upserted, "applied": True}


async def _cli(apply: bool) -> int:
    from lib.db import db
    result = await backfill_certificates(db, apply=apply)
    print(result)
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Backfill minimal certificate verification records.")
    parser.add_argument("--backfill", action="store_true", help="Inspect or backfill attended certificates.")
    parser.add_argument("--apply", action="store_true", help="Write records to MongoDB (dry-run by default).")
    args = parser.parse_args()
    if not args.backfill:
        parser.error("Pass --backfill (with optional --apply).")
    raise SystemExit(asyncio.run(_cli(args.apply)))
