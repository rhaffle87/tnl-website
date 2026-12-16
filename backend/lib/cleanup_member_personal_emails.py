"""Move personal webmail addresses on assistant profiles out of public `email_public`.

Dry-run by default. When `--apply` is passed, writes a 0600 JSON preimage
backup before moving personal emails into `email_personal` (when empty) and
clearing `email_public` (plus `draft.email_public` if present).
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
from datetime import datetime, timezone
from pathlib import Path

PERSONAL_WEBMAIL_DOMAINS = (
    "@gmail.com",
    "@yahoo.com",
    "@yahoo.co.id",
    "@outlook.com",
    "@hotmail.com",
    "@icloud.com",
    "@live.com",
)


def is_personal_webmail(value: object) -> bool:
    if not isinstance(value, str):
        return False
    lowered = value.strip().lower()
    return "@" in lowered and any(lowered.endswith(domain) for domain in PERSONAL_WEBMAIL_DOMAINS)


def _default_backup_dir() -> Path:
    prod = Path("/var/backups/tnl")
    if prod.exists() and os.access(prod, os.W_OK):
        return prod
    return Path(__file__).resolve().parents[2] / "backups" / "db"


async def cleanup_assistant_public_emails(
    database,
    *,
    apply: bool = False,
    backup_dir: Path | None = None,
) -> dict:
    cursor = database.members.find({"role": "assistant"})
    docs = await cursor.to_list(None)
    targets = []
    for doc in docs:
        pub = doc.get("email_public")
        draft = doc.get("draft") if isinstance(doc.get("draft"), dict) else None
        draft_pub = draft.get("email_public") if draft else None
        if is_personal_webmail(pub) or is_personal_webmail(draft_pub):
            targets.append(doc)

    if not apply:
        return {"matched": len(targets), "updated": 0, "applied": False}

    backup_path = None
    if targets:
        dest_dir = Path(backup_dir) if backup_dir else _default_backup_dir()
        os.makedirs(dest_dir, mode=0o700, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        backup_path = dest_dir / f"member-email-cleanup-{stamp}.json"
        preimages = [
            {
                "id": d.get("id"),
                "name": d.get("name"),
                "email_public": d.get("email_public"),
                "email_personal": d.get("email_personal"),
                "draft_email_public": (d.get("draft") or {}).get("email_public") if isinstance(d.get("draft"), dict) else None,
                "draft_email_personal": (d.get("draft") or {}).get("email_personal") if isinstance(d.get("draft"), dict) else None,
            }
            for d in targets
        ]
        fd = os.open(backup_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(json.dumps(preimages, indent=2, ensure_ascii=False))

    updated = 0
    for doc in targets:
        patch: dict = {}
        pub = doc.get("email_public")
        if is_personal_webmail(pub):
            patch["email_public"] = ""
            if not str(doc.get("email_personal") or "").strip():
                patch["email_personal"] = str(pub).strip()
        draft = doc.get("draft") if isinstance(doc.get("draft"), dict) else None
        if draft and is_personal_webmail(draft.get("email_public")):
            patch["draft.email_public"] = ""
            if not str(draft.get("email_personal") or "").strip():
                patch["draft.email_personal"] = str(draft["email_public"]).strip()
        if patch:
            res = await database.members.update_one({"id": doc["id"]}, {"$set": patch})
            updated += int(getattr(res, "modified_count", 0))

    if updated:
        from lib.cache import invalidate_public_cache
        await invalidate_public_cache("members")

    return {
        "matched": len(targets),
        "updated": updated,
        "applied": True,
        "backup": str(backup_path) if backup_path else None,
    }


async def _cli(apply: bool, backup_dir: str | None) -> int:
    from lib.db import db
    result = await cleanup_assistant_public_emails(
        db,
        apply=apply,
        backup_dir=Path(backup_dir) if backup_dir else None,
    )
    print(result)
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Scrub personal emails from assistant email_public.")
    parser.add_argument("--apply", action="store_true", help="Apply database updates (dry-run by default).")
    parser.add_argument("--backup-dir", default=None, help="Directory for preimage JSON backup.")
    args = parser.parse_args()
    raise SystemExit(asyncio.run(_cli(args.apply, args.backup_dir)))
