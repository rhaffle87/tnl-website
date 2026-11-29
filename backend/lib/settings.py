"""Singleton settings record — the single source of truth for site identity,
contact details, social links, SEO defaults, language defaults, analytics,
maintenance mode, announcement popup and the theme tokens.

Reads are served from a short in-process TTL cache because the maintenance-mode
dependency reads settings on every public request; every admin route that
writes settings must call invalidate_settings_cache()."""

import time

from lib.db import db
from models.core import SettingsDoc

SETTINGS_TTL_SECONDS = 15.0
_cache: dict = {"doc": None, "at": 0.0}


def invalidate_settings_cache() -> None:
    _cache["doc"] = None
    _cache["at"] = 0.0


async def get_settings() -> dict:
    now = time.monotonic()
    cached = _cache["doc"]
    if cached is not None and now - _cache["at"] < SETTINGS_TTL_SECONDS:
        return cached
    await db.settings.update_one(
        {"id": "settings"},
        {"$setOnInsert": SettingsDoc().model_dump()},
        upsert=True,
    )
    doc = await db.settings.find_one({"id": "settings"})
    if doc:
        _cache["doc"] = doc
        _cache["at"] = now
    return doc or {}
