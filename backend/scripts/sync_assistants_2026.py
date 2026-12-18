"""Idempotent 2026 Assistant Roster Population, Super Admin Rename & Account Provisioning.

Reads private roster data from a local untracked JSON file (--roster-file) so no PII
or default credentials ever enter source control. Defaults to --dry-run.
"""

from __future__ import annotations

import argparse
import asyncio
from datetime import datetime, timezone
import json
from pathlib import Path
import sys

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from lib.cache import close_public_cache, invalidate_public_cache  # noqa: E402
from lib.db import db  # noqa: E402
from lib.member_user_sync import sync_all_active_assistants  # noqa: E402
from lib.quality import EMAIL_OK  # noqa: E402

DIVISION_ID_MAP = {
    "BPH": "BPH",
    "Academic": "Divisi Akademik",
    "Research": "Divisi Riset",
    "Social": "Divisi Sosial",
    "Internal": "Divisi Internal",
    "External": "Divisi Eksternal",
}

POSITION_LABEL_ID_MAP = {
    "Laboratory Coordinator": "Koordinator Laboratorium",
    "Vice Coordinator": "Wakil Koordinator",
    "Secretary & Treasurer": "Sekretaris & Bendahara",
    "Head of Academic": "Kepala Divisi Akademik",
    "Expert Staff of Academic": "Staf Ahli Divisi Akademik",
    "Head of Research": "Kepala Divisi Riset",
    "Expert Staff of Research": "Staf Ahli Divisi Riset",
    "Head of Social": "Kepala Divisi Sosial",
    "Expert Staff of Social": "Staf Ahli Divisi Sosial",
    "Head of Internal": "Kepala Divisi Internal",
    "Expert Staff of Internal": "Staf Ahli Divisi Internal",
    "Head of External": "Kepala Divisi Eksternal",
    "Expert Staff of External": "Staf Ahli Divisi Eksternal",
    "Staff": "Staf",
}


def _normalize_instagram(raw: str | None) -> str | None:
    text = (raw or "").strip()
    if not text:
        return None
    if text.startswith(("http://", "https://")):
        return text
    if "instagram.com/" in text:
        handle = text.split("instagram.com/", 1)[1].split("?", 1)[0].strip("/").lstrip("@")
        return f"https://instagram.com/{handle}" if handle else None
    handle = text.lstrip("@").strip()
    return f"https://instagram.com/{handle}" if handle else None


def _normalize_wa(raw: str | None) -> str:
    text = (raw or "").strip()
    if not text:
        return ""
    for prefix in ("https://wa.me/", "http://wa.me/", "wa.me/"):
        if prefix in text:
            text = text.split(prefix, 1)[1]
    digits = "".join(ch for ch in text if ch.isdigit())
    if not digits:
        return ""
    if digits.startswith("62"):
        return f"+{digits}"
    if digits.startswith("0"):
        return f"+62{digits[1:]}"
    return f"+62{digits}"


async def run_migration(
    roster_file: Path,
    *,
    default_password: str | None,
    rename_superadmin: str | None,
    apply: bool,
) -> dict:
    entries = json.loads(roster_file.read_text(encoding="utf-8"))
    if not isinstance(entries, list):
        raise ValueError("Roster file must be a JSON array of assistant objects.")

    members = await db.members.find({"role": "assistant"}).to_list(1000)
    by_name = {(m.get("name") or "").strip().lower(): m for m in members}

    superadmin_status = "skipped"
    if rename_superadmin:
        target_username = rename_superadmin.strip().lower()
        legacy = await db.users.find_one({"email": "admin@its.ac.id"})
        target_existing = await db.users.find_one({"email": target_username})
        if legacy and not target_existing:
            if apply:
                await db.users.update_one(
                    {"id": legacy["id"]},
                    {"$set": {"email": target_username, "google_sub": None}, "$inc": {"auth_version": 1}},
                )
                await db.sessions.delete_many({"user_id": legacy["id"]})
            superadmin_status = f"renamed:{legacy['email']}->{target_username}"
        elif target_existing and target_existing.get("role") == "super_admin":
            superadmin_status = f"already:{target_username}"
        elif target_existing:
            superadmin_status = f"collision:{target_username}"
        else:
            superadmin_status = "missing:admin@its.ac.id"

    matched = 0
    unmatched: list[str] = []
    would_update_members = 0
    now = datetime.now(timezone.utc)

    for row in entries:
        name = str(row.get("name") or "").strip()
        existing = by_name.get(name.lower())
        if not existing:
            unmatched.append(name)
            continue
        matched += 1
        division = str(row.get("division") or existing.get("division") or "").strip()
        division_id = DIVISION_ID_MAP.get(division, existing.get("division_id") or division)
        instagram_url = _normalize_instagram(row.get("instagram"))
        social = dict(existing.get("social") or {})
        if instagram_url:
            social["instagram"] = instagram_url

        email = str(row.get("email") or "").strip().lower()
        patch: dict = {
            "nim": str(row.get("nrp") or "").strip(),
            "batch": str(row.get("batch") or existing.get("batch") or "").strip(),
            "phone": _normalize_wa(row.get("phone")) or None,
            "birth_info": str(row.get("birth_info") or "").strip() or None,
            "email_personal": email if EMAIL_OK.fullmatch(email) else (existing.get("email_personal") or ""),
            "address": str(row.get("address") or "").strip() or None,
            "division": division,
            "division_id": division_id,
            "social": social,
            "updated_at": now,
        }
        current_pos_label = (existing.get("position_label") or "").strip()
        suggested_pos_label = str(row.get("position_label") or "").strip()
        if not current_pos_label and suggested_pos_label:
            patch["position_label"] = suggested_pos_label
            patch["position_label_id"] = POSITION_LABEL_ID_MAP.get(suggested_pos_label, suggested_pos_label)

        would_update_members += 1
        if apply:
            await db.members.update_one({"id": existing["id"]}, {"$set": patch})

    if apply:
        sync_summary = await sync_all_active_assistants(
            create_missing=True,
            default_password=default_password,
        )
        sync_out = {k: v for k, v in sync_summary.items() if k != "created_users"}
        await invalidate_public_cache("members", "stats")
    else:
        users = await db.users.find({}, {"id": 1, "email": 1, "member_id": 1, "role": 1}).to_list(1000)
        by_member = {u.get("member_id"): u for u in users if u.get("member_id")}
        by_email = {(u.get("email") or "").strip().lower(): u for u in users}
        would_link = 0
        would_create = 0
        for row in entries:
            existing = by_name.get(str(row.get("name") or "").strip().lower())
            if not existing:
                continue
            email = str(row.get("email") or "").strip().lower()
            user = by_member.get(existing["id"]) or by_email.get(email)
            if user:
                if not user.get("member_id") and user.get("role") != "super_admin":
                    would_link += 1
            elif EMAIL_OK.fullmatch(email):
                would_create += 1
        sync_out = {"would_link": would_link, "would_create": would_create}

    return {
        "mode": "apply" if apply else "dry-run",
        "superadmin": superadmin_status,
        "roster_entries": len(entries),
        "members_matched": matched,
        "members_unmatched": unmatched,
        "members_updated": would_update_members,
        "sync": sync_out,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync 2026 assistant roster, super admin username, and divisional accounts.")
    parser.add_argument("--roster-file", required=True, type=Path, help="Path to private assistant roster JSON.")
    parser.add_argument("--default-password", default=None, help="Initial password assigned only when creating missing staff accounts.")
    parser.add_argument("--rename-superadmin", default="admin", help="Target super_admin login identifier (default: admin).")
    parser.add_argument("--apply", action="store_true", help="Write changes to MongoDB (default is read-only --dry-run).")
    parser.add_argument("--dry-run", action="store_true", help="Preview changes without modifying MongoDB.")
    args = parser.parse_args()

    apply_mode = bool(args.apply and not args.dry_run)

    async def _run():
        try:
            result = await run_migration(
                args.roster_file,
                default_password=args.default_password,
                rename_superadmin=args.rename_superadmin,
                apply=apply_mode,
            )
            print(json.dumps(result, indent=2))
        finally:
            await close_public_cache()

    asyncio.run(_run())


if __name__ == "__main__":
    main()
