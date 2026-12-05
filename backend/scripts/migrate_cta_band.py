"""Idempotent migration to attach a default `cta_band` block to existing public CMS pages.

Dry-run by default; pass `--apply` to persist changes. Never run automatically against
production without explicit operator authorization.
"""

from __future__ import annotations

import argparse
import asyncio
import os
import sys
from pathlib import Path
from uuid import uuid4

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from lib.publishing import sanitize_block  # noqa: E402
from seed import DEFAULT_CTA_BAND_PROPS  # noqa: E402

PUBLIC_CTA_SLUGS = ("home", "member", "activity", "news", "publications", "contact", "terms", "privacy")


def _new_cta_block() -> dict:
    block = sanitize_block({"id": str(uuid4()), "type": "cta_band", "props": dict(DEFAULT_CTA_BAND_PROPS)})
    block["hidden"] = False
    return block


def ensure_cta_band_in_blocks(blocks: list[dict] | None) -> tuple[list[dict], bool]:
    existing = list(blocks or [])
    if any(isinstance(b, dict) and b.get("type") == "cta_band" for b in existing):
        return existing, False
    existing.append(_new_cta_block())
    return existing, True


async def migrate_cta_band_pages(
    database,
    *,
    slugs: tuple[str, ...] = PUBLIC_CTA_SLUGS,
    apply: bool = False,
) -> dict[str, list[str]]:
    """Inspect or update `pages` documents so each target slug contains a `cta_band` block."""
    updated: list[str] = []
    skipped: list[str] = []
    missing: list[str] = []

    for slug in slugs:
        page = await database.pages.find_one({"slug": slug})
        if not page:
            missing.append(slug)
            continue

        new_blocks, changed_live = ensure_cta_band_in_blocks(page.get("blocks"))
        draft = page.get("draft")
        changed_draft = False
        new_draft = draft
        if isinstance(draft, dict) and "blocks" in draft:
            draft_blocks, changed_draft = ensure_cta_band_in_blocks(draft.get("blocks"))
            if changed_draft:
                new_draft = {**draft, "blocks": draft_blocks}

        if not changed_live and not changed_draft:
            skipped.append(slug)
            continue

        updated.append(slug)
        if apply:
            patch: dict = {}
            if changed_live:
                patch["blocks"] = new_blocks
            if changed_draft:
                patch["draft"] = new_draft
            await database.pages.update_one({"_id": page["_id"]}, {"$set": patch})

    return {"updated": updated, "skipped": skipped, "missing": missing}


async def _main(args: argparse.Namespace) -> int:
    from lib.db import db  # delayed import so script parses flags cleanly

    result = await migrate_cta_band_pages(db, apply=args.apply)
    mode = "APPLY" if args.apply else "DRY-RUN"
    print(f"[{mode}] updated={result['updated']} skipped={result['skipped']} missing={result['missing']}")
    return 0


def _parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Idempotently seed default cta_band blocks onto public CMS pages.")
    parser.add_argument("--apply", action="store_true", help="Write changes to MongoDB (default is dry-run).")
    parsed = parser.parse_args(argv)
    if parsed.apply and os.environ.get("ALLOW_CTA_MIGRATION") != "1":
        parser.error("--apply requires ALLOW_CTA_MIGRATION=1 in the process environment")
    return parsed


if __name__ == "__main__":
    parsed = _parse_args()
    raise SystemExit(asyncio.run(_main(parsed)))
