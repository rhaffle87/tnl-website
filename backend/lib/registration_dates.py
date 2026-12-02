"""Canonical date fields used by both the public event view and admin summary."""

from lib.dates import today_iso


def registration_close_date(event: dict) -> str:
    """Prefer the current deadline field and retain the older close-date alias."""
    return (event.get("registration_deadline") or event.get("reg_close_date") or "").strip()


def event_registration_availability(event: dict, registered_count: int = 0, today: str | None = None) -> dict:
    """Evaluate date-only windows inclusively using the server's business date."""
    today = today if today is not None else today_iso()
    cap = int(event.get("capacity") or 0)
    is_full = bool(cap > 0 and registered_count >= cap)
    spots_left = max(0, cap - registered_count) if cap > 0 else None
    start = (event.get("start_date") or "").strip()
    end = (event.get("end_date") or start).strip()
    opens = (event.get("reg_open_date") or "").strip()
    deadline = registration_close_date(event)
    event_status = "past" if end and today > end else "upcoming" if start and today < start else "ongoing"
    is_deadline_passed = bool(deadline and today > deadline)

    if event.get("registration_open") is False:
        state, reason, status = "closed_manual", "closed", "closed"
    elif is_deadline_passed:
        state, reason, status = "closed_deadline", "deadline", "closed"
    elif opens and today < opens:
        state, reason, status = "not_yet_open", "upcoming", "upcoming"
    elif not deadline and event_status == "past":
        # An explicit registration deadline can extend beyond the event itself.
        state, reason, status = "closed_event", "past", "past"
    elif is_full:
        state, reason, status = "full", "full", "full"
    else:
        state, reason, status = "open", None, "open"

    return {
        "server_today": today,
        "event_status": event_status,
        "registration_state": state,
        "reg_status": status,
        "is_full": is_full,
        "is_deadline_passed": is_deadline_passed,
        "registration_closed": state != "open",
        "closed_reason": reason,
        "registered_count": registered_count,
        "seats_left": spots_left,
        "spots_left": spots_left,
        "waitlist_open": state in ("open", "full"),
    }
