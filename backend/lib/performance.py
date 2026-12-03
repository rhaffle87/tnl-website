"""Retention prerequisite for optional aggregate performance collection."""

from fastapi import HTTPException
from pymongo.errors import PyMongoError

from lib import db as database


async def require_performance_retention():
    try:
        indexes = await database.db.performance_daily.index_information()
    except PyMongoError:
        raise HTTPException(503, "Performance retention is unavailable.") from None
    if not any(
        list(index.get("key", [])) == [("expires_at", 1)]
        and index.get("expireAfterSeconds") == 0
        and not index.get("partialFilterExpression")
        for index in indexes.values()
    ):
        raise HTTPException(503, "Performance retention must be configured before collection.")
