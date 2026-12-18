"""Bounded synchronization between `members` (public/HR profile) and `users` (CMS RBAC).

Never duplicates auth secrets into `members`, never copies private member PII
(phone, NIM, birth_info, address) into `users`, and never modifies `super_admin`.
Privilege-bearing attributes (`divisions` and active status) propagate from member edits
ONLY when triggered by an explicitly authorized privileged actor (`super_admin`).
"""

from collections.abc import Awaitable, Callable
from datetime import datetime, timedelta, timezone
import secrets
from uuid import uuid4

from pymongo.errors import DuplicateKeyError

from lib.auth import hash_password
from lib.db import db
from lib.publishing import working_document
from lib.quality import EMAIL_OK

MEMBER_TO_USER_DIVISION = {
    "bph": "bph",
    "external": "external",
    "eksternal": "external",
    "divisi eksternal": "external",
    "academic": "academic",
    "akademik": "academic",
    "divisi akademik": "academic",
    "research": "research",
    "riset": "research",
    "divisi riset": "research",
    "social": "social",
    "sosial": "social",
    "divisi sosial": "social",
    "internal": "internal",
    "divisi internal": "internal",
}


def division_scopes_for_member(raw_division: str | None) -> list[str]:
    key = (raw_division or "").strip().lower()
    mapped = MEMBER_TO_USER_DIVISION.get(key)
    return [mapped] if mapped else []


async def sync_linked_user_from_member(
    member_doc: dict,
    previous_doc: dict | None = None,
    *,
    allow_privilege_sync: bool = False,
) -> dict | None:
    """Propagate bounded profile changes from a member record to its linked staff account."""
    member_id = member_doc.get("id")
    if not member_id:
        return None
    user = await db.users.find_one({"member_id": member_id})
    if not user or user.get("role") == "super_admin":
        return None

    patch: dict = {}
    name = (member_doc.get("name") or "").strip()
    if name and name != user.get("name"):
        patch["name"] = name

    deactivating = False
    if allow_privilege_sync:
        mapped_divisions = division_scopes_for_member(member_doc.get("division"))
        if mapped_divisions and [str(d).lower() for d in (user.get("divisions") or [])] != mapped_divisions:
            patch["divisions"] = mapped_divisions

        deactivating = member_doc.get("status") == "alumni" and user.get("active", True) is True
        if deactivating:
            patch["active"] = False
            patch["invite_token"] = None
            patch["invite_expires_at"] = None
            patch["password_reset_hash"] = None
            patch["password_reset_expires_at"] = None
            patch["email_change_hash"] = None
            patch["email_change_pending"] = None
            patch["email_change_expires_at"] = None

    prev_email = ((previous_doc or {}).get("email_personal") or "").strip().lower()
    next_email = (member_doc.get("email_personal") or "").strip().lower()
    user_email = (user.get("email") or "").strip().lower()
    if prev_email and prev_email == user_email and next_email and next_email != user_email and EMAIL_OK.fullmatch(next_email):
        conflict = await db.users.find_one({"email": next_email, "id": {"$ne": user["id"]}})
        if not conflict:
            patch["email"] = next_email
            patch["google_sub"] = None

    if not patch and not deactivating:
        return None

    update_ops: dict = {"$set": patch} if patch else {}
    if deactivating or "email" in patch:
        update_ops["$inc"] = {"auth_version": 1}

    try:
        await db.users.update_one({"id": user["id"]}, update_ops)
    except DuplicateKeyError:
        patch.pop("email", None)
        patch.pop("google_sub", None)
        if not patch and not deactivating:
            return None
        fallback_ops: dict = {"$set": patch} if patch else {}
        if deactivating:
            fallback_ops["$inc"] = {"auth_version": 1}
        await db.users.update_one({"id": user["id"]}, fallback_ops)

    if deactivating or "email" in patch:
        await db.sessions.delete_many({"user_id": user["id"]})
    return {"user_id": user["id"], "updated_fields": sorted(patch.keys())}


async def sync_member_email_from_user(user_doc: dict, new_email: str) -> None:
    """Keep linked member's private personal email aligned after self-service email verification."""
    member_id = user_doc.get("member_id")
    if not member_id:
        return
    now = datetime.now(timezone.utc)
    member = await db.members.find_one({"id": member_id})
    if not member:
        return
    patch: dict = {"email_personal": new_email, "updated_at": now}
    if isinstance(member.get("draft"), dict):
        patch["draft.email_personal"] = new_email
        patch["draft.updated_at"] = now
    await db.members.update_one({"id": member_id}, {"$set": patch})


async def sync_all_active_assistants(
    *,
    create_missing: bool = False,
    default_password: str | None = None,
    on_invite: Callable[[dict], Awaitable[object]] | None = None,
) -> dict:
    """Link and reconcile assistant member records with staff user accounts."""
    members = await db.members.find({"role": "assistant"}).to_list(length=None)
    linked = 0
    updated = 0
    created = 0
    deactivated = 0
    skipped = 0
    now = datetime.now(timezone.utc)
    default_hash = hash_password(default_password) if default_password is not None else None

    for raw in members:
        member = working_document(raw)
        member_id = member.get("id")
        if not member_id:
            skipped += 1
            continue
        status = member.get("status", "active")
        user = await db.users.find_one({"member_id": member_id})
        email = (member.get("email_personal") or "").strip().lower()

        if status == "alumni":
            if user and user.get("role") != "super_admin" and user.get("active", True) is True:
                await db.users.update_one(
                    {"id": user["id"]},
                    {
                        "$set": {
                            "active": False,
                            "invite_token": None,
                            "invite_expires_at": None,
                            "password_reset_hash": None,
                            "password_reset_expires_at": None,
                            "email_change_hash": None,
                            "email_change_pending": None,
                            "email_change_expires_at": None,
                        },
                        "$inc": {"auth_version": 1},
                    },
                )
                await db.sessions.delete_many({"user_id": user["id"]})
                deactivated += 1
            continue

        if status != "active":
            continue

        matched_by_email = False
        if not user and email and EMAIL_OK.fullmatch(email):
            user = await db.users.find_one({"email": email})
            matched_by_email = bool(user)

        if user:
            if user.get("role") == "super_admin":
                skipped += 1
                continue
            if user.get("member_id") and user.get("member_id") != member_id:
                skipped += 1
                continue
            patch: dict = {}
            if not user.get("member_id"):
                patch["member_id"] = member_id
                linked += 1
            name = (member.get("name") or "").strip()
            if name and name != user.get("name"):
                patch["name"] = name
            mapped_divs = division_scopes_for_member(member.get("division"))
            if mapped_divs and [str(d).lower() for d in (user.get("divisions") or [])] != mapped_divs:
                patch["divisions"] = mapped_divs
            if patch:
                await db.users.update_one({"id": user["id"]}, {"$set": patch})
                if not matched_by_email or len(patch) > 1:
                    updated += 1
            continue

        if not create_missing:
            continue

        if not email or not EMAIL_OK.fullmatch(email):
            skipped += 1
            continue
        if await db.users.find_one({"email": email}):
            skipped += 1
            continue

        new_user: dict = {
            "id": str(uuid4()),
            "name": (member.get("name") or email).strip(),
            "email": email,
            "role": "editor",
            "divisions": division_scopes_for_member(member.get("division")),
            "member_id": member_id,
            "active": True,
            "totp_secret": None,
            "totp_enabled": False,
            "created_at": now,
            "last_login_at": None,
        }
        if default_hash is not None:
            new_user["password_hash"] = default_hash
            new_user["must_change_password"] = True
            new_user["invite_token"] = None
            new_user["invite_expires_at"] = None
        else:
            new_user["password_hash"] = ""
            new_user["must_change_password"] = False
            new_user["invite_token"] = secrets.token_urlsafe(24)
            new_user["invite_expires_at"] = now + timedelta(days=7)

        try:
            await db.users.insert_one(new_user)
            created += 1
            if on_invite is not None and new_user.get("invite_token"):
                await on_invite(new_user)
        except DuplicateKeyError:
            skipped += 1

    return {
        "linked": linked,
        "updated": updated,
        "created": created,
        "deactivated": deactivated,
        "skipped": skipped,
    }
