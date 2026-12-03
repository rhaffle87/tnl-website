"""Business calendar dates, independent of the OS clock's timezone."""

import os
from datetime import datetime
from zoneinfo import ZoneInfo


def today_iso(tz: str | None = None) -> str:
    """Today's ISO date in `tz`, APP_TZ, or the lab's Asia/Jakarta timezone."""
    zone = tz or os.environ.get("APP_TZ") or "Asia/Jakarta"
    return datetime.now(ZoneInfo(zone)).strftime("%Y-%m-%d")
