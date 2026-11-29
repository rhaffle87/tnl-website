"""Canonical date fields used by both the public event view and admin summary."""


def registration_close_date(event: dict) -> str:
    """Prefer the current deadline field and retain the older close-date alias."""
    return (event.get("registration_deadline") or event.get("reg_close_date") or "").strip()
