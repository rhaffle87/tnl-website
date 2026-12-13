"""Optional first-party Web Vitals: aggregate counters, never visitor records."""

import math
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, ValidationError
from pymongo.errors import PyMongoError

from lib import db as database
from lib.auth import client_ip, require
from lib.rate_limit import rate_limit_async
from lib.settings import get_settings
from lib.performance import require_performance_retention

router = APIRouter(tags=["performance"])
MILLISECOND_BOUNDS = [50, 100, 150, 200, 250, 500, 750, 1000, 1500, 2000, 2500,
                      3000, 4000, 5000, 7500, 10000, 30000, 60000, 600000]
CLS_BOUNDS = [.01, .025, .05, .075, .1, .15, .2, .25, .5, 1, 2, 5, 10, 100]


class Vital(BaseModel):
    model_config = {"extra": "forbid"}
    name: Literal["LCP", "INP", "CLS"]
    value: float = Field(ge=0, le=600000, allow_inf_nan=False)


class Sample(BaseModel):
    model_config = {"extra": "forbid"}
    page_kind: Literal["home", "event", "activity", "news", "publications", "member", "contact", "other"]
    device: Literal["mobile", "desktop"]
    metrics: list[Vital] = Field(min_length=1, max_length=3)


@router.post("/public/performance", status_code=204)
async def collect_performance(request: Request):
    if not (await get_settings()).get("web_vitals_enabled", False):
        raise HTTPException(404, "Performance collection is disabled.")
    origin = request.headers.get("origin")
    if request.headers.get("sec-fetch-site") == "cross-site" or (
        origin and origin.rstrip("/") != str(request.base_url).rstrip("/")
    ):
        raise HTTPException(403, "Same-origin reports only.")
    await rate_limit_async("performance", f"performance:{client_ip(request)}", 30, 3600)
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > 2048:
            raise HTTPException(413, "Performance report too large.")
    try:
        sample = Sample.model_validate_json(bytes(body))
    except ValidationError:
        raise HTTPException(422, "Invalid anonymous performance report.") from None
    if len({m.name for m in sample.metrics}) != len(sample.metrics) or any(
        m.name == "CLS" and m.value > 100 for m in sample.metrics
    ):
        raise HTTPException(422, "Invalid metric values.")
    try:
        await require_performance_retention()
        now = datetime.now(timezone.utc)
        day = now.date().isoformat()
        for metric in sample.metrics:
            bounds = CLS_BOUNDS if metric.name == "CLS" else MILLISECOND_BOUNDS
            bucket = next(i for i, limit in enumerate(bounds) if metric.value <= limit)
            key = f"{day}:{metric.name}:{sample.page_kind}:{sample.device}"
            await database.db.performance_daily.update_one({"_id": key}, {
                "$setOnInsert": {"day": day, "metric": metric.name, "page_kind": sample.page_kind,
                                 "device": sample.device, "expires_at": now + timedelta(days=31)},
                "$inc": {"count": 1, "sum": metric.value, f"buckets.b{bucket}": 1},
            }, upsert=True)
    except PyMongoError:
        raise HTTPException(status_code=503, detail="Metrics store temporarily unavailable.") from None
    return Response(status_code=204)


@router.get("/admin/performance", dependencies=[Depends(require("settings:read"))])
async def performance_summary():
    cutoff = (datetime.now(timezone.utc) - timedelta(days=6)).date().isoformat()
    try:
        rows = await database.db.performance_daily.find({"day": {"$gte": cutoff}}, {"_id": 0, "expires_at": 0}).limit(1000).to_list(1000)
    except PyMongoError:
        raise HTTPException(status_code=503, detail="Metrics store temporarily unavailable.") from None
    for row in rows:
        bounds = CLS_BOUNDS if row.get("metric") == "CLS" else MILLISECOND_BOUNDS
        count = int(row.get("count") or 0)
        buckets = row.get("buckets") or {}
        if count > 0:
            target, running = math.ceil(count * .75), 0
            for i, upper in enumerate(bounds):
                running += buckets.get(f"b{i}", 0)
                if running >= target:
                    row["p75_upper_bound"] = upper
                    break
            row["mean"] = float(row.get("sum") or 0) / count
        else:
            row["mean"] = 0.0
    return {"days": 7, "rows": rows, "percentile_method": "fixed-histogram upper bound; not an exact percentile"}
