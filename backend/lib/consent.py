"""Content-addressed registration policy evidence; never backfill historic consent."""

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

from fastapi import HTTPException

from lib import db as database
from lib.publishing import public_page_projection

FALLBACK = json.loads((Path(__file__).parent.parent / "policies/registration-fallback.json").read_text(encoding="utf-8"))
NOTICE = {
    "en": {
        "label": "I agree that my personal data may be used to manage my participation in this programme.",
        "detail": "Your data is used only for this programme and removed or anonymised after the retention period. Participant lists are never published.",
    },
    "id": {
        "label": "Persetujuan UU PDP: Saya setuju data pribadi saya digunakan untuk mengelola keikutsertaan pada program ini.",
        "detail": "Data Anda hanya digunakan untuk program ini dan akan dihapus atau dianonimkan setelah masa retensi. Daftar peserta tidak pernah dipublikasikan.",
    },
}


def revision_for(payload: dict) -> str:
    encoded = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


async def current_policy() -> dict:
    pages = {}
    async for row in database.db.pages.find(
        {"slug": {"$in": ["privacy", "terms"]}, "status": "published"},
        {"draft": 0, "revisions": 0, "ai_review": 0, "issues": 0},
    ):
        public = public_page_projection(row)
        pages[row["slug"]] = {k: public[k] for k in ("slug", "title", "title_id", "blocks") if k in public}
    payload = {"schema": 1, "notice": NOTICE, "fallback": FALLBACK, "cms_supplements": pages}
    return {"revision": revision_for(payload), "payload": payload}


def policy_summary(policy: dict) -> dict:
    return {"revision": policy["revision"], "notice": policy["payload"]["notice"]}


async def archive_policy(policy: dict) -> None:
    revision, payload = policy["revision"], policy["payload"]
    if revision_for(payload) != revision:
        raise HTTPException(503, "Policy evidence could not be verified.")
    await database.db.consent_policies.update_one({"_id": revision}, {"$setOnInsert": {
        "payload": payload, "recorded_at": datetime.now(timezone.utc),
    }}, upsert=True)
    stored = await database.db.consent_policies.find_one({"_id": revision})
    if not stored or revision_for(stored["payload"]) != revision:
        raise HTTPException(503, "Policy evidence could not be verified.")


async def policy_by_revision(revision: str) -> dict:
    if len(revision) != 64 or any(c not in "0123456789abcdef" for c in revision):
        raise HTTPException(404, "Policy revision not found.")
    stored = await database.db.consent_policies.find_one({"_id": revision})
    if stored:
        if revision_for(stored["payload"]) != revision:
            raise HTTPException(503, "Policy evidence could not be verified.")
        return {"revision": revision, "payload": stored["payload"]}
    current = await current_policy()
    if current["revision"] != revision:
        raise HTTPException(404, "Policy revision not found.")
    return current
