"""WebAuthn / Passkey registration, discoverable sign-in, and management endpoints.

Follows phishing-resistant standards:
- Challenges are cryptographically random, stored server-side with 5-minute TTL,
  bound to an httpOnly SameSite=Lax cookie, and consumed atomically on verify.
- User verification level ("preferred") is stored with the server challenge so
  clients cannot downgrade it.
- Credential IDs and user handles are unpadded Base64URL strings for Signal API
  compatibility.
- Public login verification returns explicit HTTP 404 when a credential ID is
  unknown so clients can invoke PublicKeyCredential.signalUnknownCredential().
"""

from __future__ import annotations

import logging
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
from pymongo.errors import DuplicateKeyError
from webauthn import (
    generate_authentication_options,
    generate_registration_options,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url, options_to_json_dict
from webauthn.helpers.exceptions import InvalidAuthenticationResponse, InvalidRegistrationResponse
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    AuthenticatorTransport,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from lib.auth import (
    _cookie_secure,
    audit,
    aware,
    client_ip,
    create_session,
    set_session_cookie,
    user_for_request,
)
from lib.db import db
from lib.rate_limit import rate_limit_async
from routers.auth import public_user

router = APIRouter(tags=["auth"])
logger = logging.getLogger(__name__)

CHALLENGE_COOKIE = "tnl_webauthn_challenge"
CHALLENGE_TTL_SECONDS = 300
_B64URL_RE = re.compile(r"^[A-Za-z0-9_-]+$")
_VALID_TRANSPORTS = {t.value: t for t in AuthenticatorTransport}
_ZERO_AAGUID = "00000000-0000-0000-0000-000000000000"


def _no_store(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"
    response.headers["Referrer-Policy"] = "no-referrer"


def _set_challenge_cookie(response: Response, challenge_id: str) -> None:
    response.set_cookie(
        CHALLENGE_COOKIE,
        challenge_id,
        max_age=CHALLENGE_TTL_SECONDS,
        httponly=True,
        samesite="lax",
        path="/",
        secure=_cookie_secure(),
    )
    _no_store(response)


def _clear_challenge_cookie(response: Response) -> None:
    response.delete_cookie(
        CHALLENGE_COOKIE,
        path="/",
        httponly=True,
        samesite="lax",
        secure=_cookie_secure(),
    )


def _is_valid_b64url(value: str) -> bool:
    return bool(value and len(value) % 4 != 1 and _B64URL_RE.fullmatch(value))


def _rp_config(request: Request) -> tuple[str, str, list[str]]:
    """Return (rp_id, rp_name, allowed_origins) from explicit env or site URL."""
    rp_name = (os.environ.get("WEBAUTHN_RP_NAME") or "TNL Studio").strip() or "TNL Studio"
    explicit_rp = (os.environ.get("WEBAUTHN_RP_ID") or "").strip().lower()
    explicit_origins = [
        o.strip().rstrip("/")
        for o in (os.environ.get("WEBAUTHN_ORIGIN") or "").split(",")
        if o.strip()
    ]
    site_base = (os.environ.get("PUBLIC_SITE_URL") or os.environ.get("APP_URL") or "").strip().rstrip("/")
    parsed_site = urlsplit(site_base) if site_base else None

    if explicit_rp and explicit_origins:
        return explicit_rp, rp_name, explicit_origins

    if parsed_site and parsed_site.hostname:
        site_origin = f"{parsed_site.scheme}://{parsed_site.netloc}"
        rp_id = explicit_rp or parsed_site.hostname.lower()
        origins = explicit_origins or [site_origin]
        if rp_id == "labtnl.site" and "https://www.labtnl.site" not in origins:
            origins.append("https://www.labtnl.site")
        return rp_id, rp_name, origins

    # Local dev / test fallback only for loopback hosts
    req_host = (request.url.hostname or "localhost").lower()
    if req_host in ("localhost", "127.0.0.1"):
        scheme = request.url.scheme or "http"
        port = request.url.port
        origin = f"{scheme}://{req_host}" + (f":{port}" if port else "")
        return explicit_rp or req_host, rp_name, explicit_origins or [origin]

    raise HTTPException(status_code=503, detail="Passkey origin is not configured.")


async def _ensure_passkey_user_id(user: dict) -> str:
    existing = str(user.get("passkey_user_id") or "")
    if _is_valid_b64url(existing):
        return existing
    handle = bytes_to_base64url(secrets.token_bytes(32))
    updated = await db.users.find_one_and_update(
        {"id": user["id"], "$or": [{"passkey_user_id": {"$exists": False}}, {"passkey_user_id": ""}, {"passkey_user_id": None}]},
        {"$set": {"passkey_user_id": handle}},
        return_document=False,
    )
    if updated is None:
        fresh = await db.users.find_one({"id": user["id"]}, {"passkey_user_id": 1}) or {}
        if _is_valid_b64url(str(fresh.get("passkey_user_id") or "")):
            return str(fresh["passkey_user_id"])
    return handle


def _public_credential(doc: dict) -> dict:
    created = doc.get("created_at")
    last_used = doc.get("last_used_at")
    return {
        "id": doc.get("id", ""),
        "name": doc.get("name") or "Passkey",
        "device_type": doc.get("device_type") or "multiDevice",
        "backed_up": bool(doc.get("backed_up")),
        "aaguid": doc.get("aaguid") or _ZERO_AAGUID,
        "transports": doc.get("transports") or [],
        "registered_at": int(aware(created).timestamp() * 1000) if isinstance(created, datetime) else None,
        "last_used_at": int(aware(last_used).timestamp() * 1000) if isinstance(last_used, datetime) else None,
    }


def _safe_transports(values: list | None) -> list[str]:
    if not isinstance(values, list):
        return []
    out: list[str] = []
    for item in values:
        if isinstance(item, str) and item in _VALID_TRANSPORTS and item not in out:
            out.append(item)
    return out


class PasskeyRenameIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class PasskeyVerifyIn(BaseModel):
    credential: dict
    name: str | None = Field(default=None, max_length=80)


async def _require_user(request: Request) -> dict:
    user = await user_for_request(request)
    if not user:
        raise HTTPException(status_code=401, detail="Not signed in.")
    return user


async def _consume_challenge(request: Request, purpose: str, *, user_id: str | None = None) -> dict:
    cid = (request.cookies.get(CHALLENGE_COOKIE) or "").strip()
    if not cid:
        raise HTTPException(status_code=400, detail="Passkey challenge missing or expired. Please try again.")
    query: dict = {"id": cid, "purpose": purpose}
    if user_id is not None:
        query["user_id"] = user_id
    record = await db.webauthn_challenges.find_one_and_delete(query)
    if not record:
        raise HTTPException(status_code=400, detail="Passkey challenge invalid or already used. Please try again.")
    expires = record.get("expires_at")
    if isinstance(expires, datetime) and aware(expires) < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Passkey challenge expired. Please try again.")
    return record


@router.get("/auth/passkeys/config")
async def passkey_config(request: Request, response: Response):
    _no_store(response)
    try:
        rp_id, rp_name, _ = _rp_config(request)
        return {"enabled": True, "rp_id": rp_id, "rp_name": rp_name}
    except HTTPException:
        return {"enabled": False, "rp_id": "", "rp_name": "TNL Studio"}


@router.get("/auth/passkeys")
async def list_passkeys(request: Request, response: Response):
    _no_store(response)
    user = await _require_user(request)
    rp_id, _, _ = _rp_config(request)
    user_handle = await _ensure_passkey_user_id(user)
    rows = await db.passkeys.find({"user_id": user["id"]}).sort("created_at", -1).to_list(100)
    return {
        "rp_id": rp_id,
        "user_id": user_handle,
        "credentials": [_public_credential(row) for row in rows],
    }


@router.post("/auth/passkeys/register/options")
async def register_passkey_options(request: Request, response: Response):
    _no_store(response)
    user = await _require_user(request)
    await rate_limit_async("passkey_reg_opts", f"pk-reg:{user['id']}", 15, 300)
    rp_id, rp_name, _ = _rp_config(request)
    user_handle = await _ensure_passkey_user_id(user)

    existing_rows = await db.passkeys.find({"user_id": user["id"]}, {"id": 1, "transports": 1}).to_list(100)
    exclude: list[PublicKeyCredentialDescriptor] = []
    for row in existing_rows:
        cred_id = str(row.get("id") or "")
        if not _is_valid_b64url(cred_id):
            continue
        transports = [_VALID_TRANSPORTS[t] for t in _safe_transports(row.get("transports"))]
        exclude.append(
            PublicKeyCredentialDescriptor(
                id=base64url_to_bytes(cred_id),
                transports=transports or None,
            )
        )

    challenge = secrets.token_bytes(32)
    options = generate_registration_options(
        rp_id=rp_id,
        rp_name=rp_name,
        user_id=base64url_to_bytes(user_handle),
        user_name=str(user.get("email") or user.get("id")),
        user_display_name=str(user.get("name") or user.get("email") or "TNL Staff"),
        challenge=challenge,
        exclude_credentials=exclude or None,
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.REQUIRED,
            user_verification=UserVerificationRequirement.PREFERRED,
        ),
    )

    challenge_id = secrets.token_urlsafe(24)
    now = datetime.now(timezone.utc)
    await db.webauthn_challenges.insert_one({
        "id": challenge_id,
        "purpose": "register",
        "user_id": user["id"],
        "passkey_user_id": user_handle,
        "challenge": bytes_to_base64url(challenge),
        "rp_id": rp_id,
        "expected_uv": "preferred",
        "created_at": now,
        "expires_at": now + timedelta(seconds=CHALLENGE_TTL_SECONDS),
    })
    _set_challenge_cookie(response, challenge_id)
    return options_to_json_dict(options)


@router.post("/auth/passkeys/register/verify")
async def register_passkey_verify(payload: PasskeyVerifyIn, request: Request, response: Response):
    _no_store(response)
    user = await _require_user(request)
    await rate_limit_async("passkey_reg_verify", f"pk-reg-v:{user['id']}", 15, 300)
    record = await _consume_challenge(request, "register", user_id=user["id"])
    _clear_challenge_cookie(response)
    _, _, allowed_origins = _rp_config(request)

    try:
        verified = verify_registration_response(
            credential=payload.credential,
            expected_challenge=base64url_to_bytes(record["challenge"]),
            expected_rp_id=record["rp_id"],
            expected_origin=allowed_origins,
            require_user_presence=True,
            require_user_verification=(record.get("expected_uv") == "required"),
        )
    except (InvalidRegistrationResponse, ValueError, TypeError, KeyError):
        raise HTTPException(status_code=400, detail="Could not verify passkey registration.")

    cred_id = bytes_to_base64url(verified.credential_id)
    resp_obj = payload.credential.get("response") if isinstance(payload.credential, dict) else {}
    transports = _safe_transports(resp_obj.get("transports") if isinstance(resp_obj, dict) else None)
    raw_name = (payload.name or "").strip()
    label = raw_name[:80] if raw_name else "Passkey"
    now = datetime.now(timezone.utc)
    doc = {
        "id": cred_id,
        "user_id": user["id"],
        "passkey_user_id": record["passkey_user_id"],
        "public_key": bytes_to_base64url(verified.credential_public_key),
        "sign_count": int(verified.sign_count or 0),
        "aaguid": str(verified.aaguid or _ZERO_AAGUID),
        "device_type": verified.credential_device_type.value if hasattr(verified.credential_device_type, "value") else str(verified.credential_device_type),
        "backed_up": bool(verified.credential_backed_up),
        "transports": transports,
        "name": label,
        "created_at": now,
        "last_used_at": None,
    }
    try:
        await db.passkeys.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="This passkey is already registered.")
    request.state.user = user
    await audit(request, "passkey-register", "users", user["id"], {"credential_prefix": cred_id[:12]})
    return _public_credential(doc)


@router.put("/auth/passkeys/{cred_id}")
async def rename_passkey(cred_id: str, payload: PasskeyRenameIn, request: Request, response: Response):
    _no_store(response)
    user = await _require_user(request)
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="A passkey name is required.")
    doc = await db.passkeys.find_one_and_update(
        {"id": cred_id, "user_id": user["id"]},
        {"$set": {"name": name}},
        return_document=True,
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Passkey not found.")
    request.state.user = user
    await audit(request, "passkey-rename", "users", user["id"], {"credential_prefix": cred_id[:12]})
    return _public_credential(doc)


@router.delete("/auth/passkeys/{cred_id}")
async def delete_passkey(cred_id: str, request: Request, response: Response):
    _no_store(response)
    user = await _require_user(request)
    res = await db.passkeys.delete_one({"id": cred_id, "user_id": user["id"]})
    if not res.deleted_count:
        raise HTTPException(status_code=404, detail="Passkey not found.")
    request.state.user = user
    await audit(request, "passkey-delete", "users", user["id"], {"credential_prefix": cred_id[:12]})
    return {"ok": True, "id": cred_id}


@router.post("/auth/passkeys/login/options")
async def login_passkey_options(request: Request, response: Response):
    _no_store(response)
    await rate_limit_async("passkey_login_opts", f"pk-login:{client_ip(request)}", 20, 300)
    rp_id, _, _ = _rp_config(request)
    challenge = secrets.token_bytes(32)
    options = generate_authentication_options(
        rp_id=rp_id,
        challenge=challenge,
        allow_credentials=[],
        user_verification=UserVerificationRequirement.PREFERRED,
    )
    challenge_id = secrets.token_urlsafe(24)
    now = datetime.now(timezone.utc)
    await db.webauthn_challenges.insert_one({
        "id": challenge_id,
        "purpose": "login",
        "challenge": bytes_to_base64url(challenge),
        "rp_id": rp_id,
        "expected_uv": "preferred",
        "created_at": now,
        "expires_at": now + timedelta(seconds=CHALLENGE_TTL_SECONDS),
    })
    _set_challenge_cookie(response, challenge_id)
    return options_to_json_dict(options)


@router.post("/auth/passkeys/login/verify")
async def login_passkey_verify(payload: PasskeyVerifyIn, request: Request, response: Response):
    _no_store(response)
    await rate_limit_async("passkey_login_verify", f"pk-login-v:{client_ip(request)}", 15, 300)
    record = await _consume_challenge(request, "login")
    _clear_challenge_cookie(response)
    _, _, allowed_origins = _rp_config(request)

    cred_id = str((payload.credential or {}).get("id") or "")
    if not _is_valid_b64url(cred_id):
        raise HTTPException(status_code=400, detail="Invalid passkey credential.")
    stored = await db.passkeys.find_one({"id": cred_id})
    if not stored:
        # Explicit 404 lets clients invoke PublicKeyCredential.signalUnknownCredential().
        raise HTTPException(status_code=404, detail="This passkey is not recognized. Please sign in with your password.")

    user = await db.users.find_one({"id": stored["user_id"], "active": True})
    if not user:
        raise HTTPException(status_code=401, detail="This account is inactive or no longer available.")

    # Verify user handle matches stored passkey_user_id when provided by authenticator.
    resp_obj = (payload.credential or {}).get("response") or {}
    user_handle = resp_obj.get("userHandle") if isinstance(resp_obj, dict) else None
    if user_handle and stored.get("passkey_user_id") and user_handle != stored["passkey_user_id"]:
        raise HTTPException(status_code=401, detail="Passkey verification failed.")

    try:
        verified = verify_authentication_response(
            credential=payload.credential,
            expected_challenge=base64url_to_bytes(record["challenge"]),
            expected_rp_id=record["rp_id"],
            expected_origin=allowed_origins,
            credential_public_key=base64url_to_bytes(stored["public_key"]),
            credential_current_sign_count=int(stored.get("sign_count") or 0),
            require_user_verification=(record.get("expected_uv") == "required"),
        )
    except (InvalidAuthenticationResponse, ValueError, TypeError, KeyError):
        raise HTTPException(status_code=401, detail="Passkey verification failed. Please try again.")

    now = datetime.now(timezone.utc)
    await db.passkeys.update_one(
        {"id": cred_id},
        {"$set": {
            "sign_count": int(verified.new_sign_count),
            "backed_up": bool(verified.credential_backed_up),
            "last_used_at": now,
        }},
    )
    token = await create_session(user["id"], auth_version=user.get("auth_version", 0))
    await db.users.update_one({"id": user["id"]}, {"$set": {"last_login_at": now}})
    request.state.user = user
    await audit(request, "login-passkey", "users", user["id"], {"credential_prefix": cred_id[:12]})
    set_session_cookie(response, token)
    return public_user(user)
