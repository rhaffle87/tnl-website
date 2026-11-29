"""Shared slug normalization for content, CMS pages, Figma, and API imports."""

import re


def slugify(text: str, *, fallback: str = "item") -> str:
    return re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-") or fallback
