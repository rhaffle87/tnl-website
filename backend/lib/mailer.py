"""Encrypted durable outbox with atomic claims, bounded retry and honest states."""

import asyncio
import base64
import hashlib
import html as _html
import json
import logging
import os
import re
import smtplib
import socket
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from email.utils import parseaddr

from cryptography.fernet import Fernet
from fastapi import HTTPException
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from lib import db as database

logger = logging.getLogger(__name__)

_INVITE_URL = re.compile(r'https?://[^\s"\'<>]+?(?:invite|invitation|reset-password|confirm-email|verify)[^\s"\'<>]*', re.I)
_SECRET_PARAM = re.compile(r'\b(invite[_-]?token|reset[_-]?token|token|code)(["\']?\s*[=:]\s*["\']?)([A-Za-z0-9._~+/=-]{8,})', re.I)
_RESEND_EVENTS_URL = "https://api.resend.com/emails"
_BREVO_EMAIL_URL = "https://api.brevo.com/v3/smtp/email"
_CATEGORIES = ("auth", "transactional", "event", "bulk")


def redact_for_outbox(html: str) -> str:
    """Keep the human-readable message but strip live credentials from stored mail.

    Delivery uses the original HTML; only the outbox copy is redacted."""
    out = _INVITE_URL.sub("[REDACTED INVITE LINK]", html or "")
    out = _SECRET_PARAM.sub(lambda m: f"{m.group(1)}{m.group(2)}[REDACTED]", out)
    return out


def _html_to_text(markup: str) -> str:
    cleaned = markup or ""
    cleaned = re.sub(r"(?is)<(?:head|style|script)\b[^>]*>.*?</(?:head|style|script)>", "", cleaned)
    cleaned = re.sub(r'(?is)<div\b[^>]*data-preheader="true"[^>]*>.*?</div>', "", cleaned)
    text = re.sub(r"(?i)<br\s*/?>", "\n", cleaned)
    text = re.sub(r"(?i)</(?:p|div|li|h[1-6]|tr)>", "\n", text)
    text = re.sub(r"<[^>]+>", "", text)
    text = _html.unescape(text)
    lines = [re.sub(r"[ \t\u00a0]+", " ", line).strip() for line in text.splitlines()]
    lines = [line for line in lines if line]
    return "\n".join(lines) or (
        "Please view this message in an HTML-capable email client. / "
        "Silakan buka pesan ini pada aplikasi email yang mendukung HTML."
    )


class MailProviderError(RuntimeError):
    """Safe, machine-readable mail delivery failure without leaking PII or secrets."""

    def __init__(self, code: str, *, ambiguous: bool = False):
        super().__init__(code)
        self.code = code
        self.ambiguous = ambiguous


def _is_ambiguous_delivery_error(exc: Exception) -> bool:
    if isinstance(exc, MailProviderError):
        return exc.ambiguous
    if isinstance(exc, (TimeoutError, socket.timeout)):
        return True
    if isinstance(exc, urllib.error.URLError) and isinstance(getattr(exc, "reason", None), (TimeoutError, socket.timeout)):
        return True
    return False


def _stable_idempotency_key(record: dict) -> str:
    created = record.get("created_at")
    stamp = int(created.timestamp()) if isinstance(created, datetime) else 0
    return f"tnl-{record['id']}-{stamp}"


def _smtp_send(host: str, port: int, user: str, password: str, sender: str, to: str,
               subject: str, html: str, reply_to: str | None) -> None:
    msg = EmailMessage()
    msg["From"] = sender
    msg["To"] = to
    msg["Subject"] = subject
    if reply_to:
        msg["Reply-To"] = reply_to
    msg.set_content(_html_to_text(html))
    msg.add_alternative(html, subtype="html")
    if port == 465:
        with smtplib.SMTP_SSL(host, port, timeout=15) as smtp:
            if user:
                smtp.login(user, password)
            smtp.send_message(msg)
        return
    with smtplib.SMTP(host, port, timeout=15) as smtp:
        if user:
            smtp.starttls()
            smtp.login(user, password)
        smtp.send_message(msg)


def _split_sender(sender: str, default_name: str = "TNL Studio") -> tuple[str, str]:
    display, addr = parseaddr(sender or "")
    email = addr or sender.strip() or "noreply@labtnl.site"
    return (display or default_name), email


def _resend_send(api_key: str, sender: str, to: str, subject: str, html: str,
                 reply_to: str | None, idempotency_key: str | None = None) -> str | None:
    body: dict = {
        "from": sender,
        "to": [to],
        "subject": subject,
        "html": html,
        "text": _html_to_text(html),
    }
    if reply_to:
        body["reply_to"] = reply_to
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "User-Agent": "tnl-studio/1.0",
    }
    if idempotency_key:
        headers["Idempotency-Key"] = idempotency_key
    req = urllib.request.Request(_RESEND_EVENTS_URL, data=json.dumps(body).encode("utf-8"), method="POST", headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            parsed = json.loads(resp.read().decode("utf-8"))
            return parsed.get("id")
    except urllib.error.HTTPError as exc:
        raise MailProviderError(f"resend_http_{exc.code}", ambiguous=(exc.code in (408, 504))) from None


def _brevo_send(api_key: str, sender: str, to: str, subject: str, html: str,
                reply_to: str | None) -> str | None:
    sender_name, sender_email = _split_sender(sender)
    body: dict = {
        "sender": {"name": sender_name, "email": sender_email},
        "to": [{"email": to}],
        "subject": subject,
        "htmlContent": html,
        "textContent": _html_to_text(html),
    }
    if reply_to:
        _, reply_email = _split_sender(reply_to)
        body["replyTo"] = {"email": reply_email}
    headers = {
        "api-key": api_key,
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "tnl-studio/1.0",
    }
    req = urllib.request.Request(_BREVO_EMAIL_URL, data=json.dumps(body).encode("utf-8"), method="POST", headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            parsed = json.loads(resp.read().decode("utf-8"))
            return parsed.get("messageId")
    except urllib.error.HTTPError as exc:
        raise MailProviderError(f"brevo_http_{exc.code}", ambiguous=(exc.code in (408, 504))) from None


def configured_providers() -> list[str]:
    """Return active mail providers in deterministic capability order."""
    active: list[str] = []
    if os.environ.get("RESEND_API_KEY") or os.environ.get("RESEND_SMTP_PASS"):
        active.append("resend")
    if os.environ.get("BREVO_API_KEY") or (os.environ.get("BREVO_SMTP_USER") and os.environ.get("BREVO_SMTP_PASS")):
        active.append("brevo")
    if os.environ.get("SMTP_HOST"):
        active.append("smtp")
    return active


def is_mail_configured() -> bool:
    return bool(configured_providers())


def _normalize_category(category: str | None) -> str:
    value = (category or "transactional").strip().lower()
    return value if value in _CATEGORIES else "transactional"


def _provider_order(category: str | None) -> list[str]:
    """Segment transactional/auth traffic through Resend and bulk/event blasts through Brevo."""
    configured = set(configured_providers())
    cat = _normalize_category(category)
    preferred = ["brevo", "resend", "smtp"] if cat in ("event", "bulk") else ["resend", "brevo", "smtp"]
    return [name for name in preferred if name in configured]


def _cipher() -> Fernet:
    dedicated = os.environ.get("MAILER_ENCRYPTION_KEY")
    if dedicated:
        return Fernet(dedicated.encode())
    secret = (os.environ.get("SESSION_SECRET") or os.environ.get("UPLOAD_SIGNING_SECRET")
              or os.environ.get("JWT_SECRET"))
    if not secret:
        from lib.auth import _upload_signing_secret
        secret = _upload_signing_secret().hex()
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(("tnl-mail-v1:" + secret).encode()).digest()))


def public_delivery(record: dict) -> dict:
    return {key: value for key, value in record.items() if key not in ("_id", "payload", "claim", "lease_until")}


async def send_email(to: str, subject: str, html: str, reply_to: str | None = None, *,
                     notification_id: str | None = None, registration_id: str | None = None,
                     message_id: str | None = None, expires_at: datetime | None = None,
                     expected_status: str | None = None, replace_cancelled: bool = False,
                     category: str = "transactional") -> dict:
    now = datetime.now(timezone.utc)
    if (not to or len(to) > 254 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", to.strip())
            or not subject.strip() or len(subject) > 500 or "\n" in subject or "\r" in subject
            or not html.strip() or len(html) > 200_000):
        raise HTTPException(422, "A valid email recipient and subject are required.")
    norm_category = _normalize_category(category)
    payload = {"to": to.strip(), "subject": subject, "html": html, "reply_to": reply_to}
    record = {
        "id": notification_id or str(uuid.uuid4()), "to": to.strip(), "subject": redact_for_outbox(subject),
        "html": redact_for_outbox(html), "category": norm_category, "created_at": now, "status": "queued",
        "attempts": 0, "next_attempt_at": now, "expires_at": expires_at or now + timedelta(days=7),
        "payload": _cipher().encrypt(json.dumps(payload).encode()).decode(),
    }
    if registration_id:
        record["registration_id"] = registration_id
    if expected_status:
        record["expected_status"] = expected_status
    if message_id:
        record["message_id"] = message_id
    try:
        await database.db.outbox.insert_one(record)
    except DuplicateKeyError:
        replacement = None
        if replace_cancelled:
            replacement = await database.db.outbox.find_one_and_update(
                {"id": record["id"], "status": "cancelled"},
                {"$set": {key: value for key, value in record.items() if key != "_id"},
                 "$unset": {"claim": "", "lease_until": "", "error_code": "", "delivered_at": ""}},
                return_document=ReturnDocument.AFTER,
            )
        existing = replacement or await database.db.outbox.find_one({"id": record["id"]})
        if existing is None:
            raise HTTPException(409, "Notification conflict; please retry.")
        record = existing
    return public_delivery(record)


async def retry_email(notification_id: str) -> dict:
    now = datetime.now(timezone.utc)
    result = await database.db.outbox.find_one_and_update({
        "id": notification_id, "status": {"$in": ["failed", "queued"]}, "payload": {"$exists": True},
        "expires_at": {"$gt": now},
    }, {"$set": {"status": "queued", "next_attempt_at": now, "attempts": 0},
        "$unset": {"error_code": "", "claim": "", "lease_until": ""}}, return_document=ReturnDocument.AFTER)
    if not result:
        raise HTTPException(409, "Notification is delivered, expired, erased, in progress, or has no retry payload.")
    return {"ok": True, "id": notification_id, "status": "queued"}


async def deliver_pending(limit: int = 25, *, notification_id: str | None = None) -> dict:
    db = database.db
    counts = {"delivered": 0, "failed": 0}
    for _ in range(limit):
        now = datetime.now(timezone.utc)
        claim = uuid.uuid4().hex
        query = {"payload": {"$exists": True}, "$or": [
            {"status": {"$in": ["queued", "failed"]}, "next_attempt_at": {"$lte": now},
             "attempts": {"$lt": int(os.environ.get("MAIL_MAX_ATTEMPTS", "8"))}},
            {"status": "delivering", "lease_until": {"$lt": now}},
        ]}
        if notification_id:
            query["id"] = notification_id
        record = await db.outbox.find_one_and_update(query, {"$set": {"status": "delivering", "claim": claim, "lease_until": now + timedelta(seconds=120)},
             "$inc": {"attempts": 1}}, sort=[("created_at", 1)], return_document=ReturnDocument.AFTER)
        if not record:
            break
        fence = {"id": record["id"], "claim": claim, "status": "delivering"}
        try:
            expires = record["expires_at"]
            if expires.tzinfo is None:
                expires = expires.replace(tzinfo=timezone.utc)
            if expires <= now:
                await db.outbox.update_one(fence, {"$set": {"status": "expired", "error_code": "expired"},
                                                   "$unset": {"payload": "", "claim": "", "lease_until": ""}})
                continue
            if record.get("registration_id"):
                row = await db.registrations.find_one({"id": record["registration_id"],
                                                       "anonymized": {"$ne": True}, "privacy_pending": {"$ne": True}})
                if not row:
                    from lib.privacy import erase_notifications
                    await erase_notifications(registration_id=record["registration_id"])
                    continue
                if record.get("expected_status") and row.get("status") != record["expected_status"]:
                    await db.outbox.update_one(fence, {"$set": {"status": "cancelled", "error_code": "registration_changed"},
                                                       "$unset": {"payload": "", "claim": "", "lease_until": ""}})
                    continue
            if record.get("message_id") and not await db.messages.find_one({"id": record["message_id"]}):
                from lib.privacy import erase_notifications
                await erase_notifications(message_id=record["message_id"])
                continue
            order = _provider_order(record.get("category"))
            if not order:
                raise RuntimeError("smtp_not_configured")
            payload = json.loads(_cipher().decrypt(record["payload"].encode()))
            default_sender = os.environ.get("SMTP_FROM", "TNL Studio <noreply@labtnl.site>")
            chosen_provider: str | None = None
            provider_msg_id: str | None = None
            last_exc: Exception | None = None
            for provider in order:
                try:
                    if provider == "resend":
                        api_key = os.environ.get("RESEND_API_KEY", "")
                        sender = os.environ.get("RESEND_FROM", default_sender)
                        if api_key:
                            idem = _stable_idempotency_key(record)
                            provider_msg_id = await asyncio.to_thread(
                                _resend_send, api_key, sender,
                                payload["to"], payload["subject"], payload["html"], payload["reply_to"], idem,
                            )
                        else:
                            await asyncio.to_thread(
                                _smtp_send,
                                os.environ.get("RESEND_SMTP_HOST", "smtp.resend.com"),
                                int(os.environ.get("RESEND_SMTP_PORT", "587")),
                                os.environ.get("RESEND_SMTP_USER", "resend"),
                                os.environ.get("RESEND_SMTP_PASS", ""),
                                sender, payload["to"], payload["subject"], payload["html"], payload["reply_to"],
                            )
                    elif provider == "brevo":
                        api_key = os.environ.get("BREVO_API_KEY", "")
                        sender = os.environ.get("BREVO_FROM", default_sender)
                        if api_key:
                            provider_msg_id = await asyncio.to_thread(
                                _brevo_send, api_key, sender,
                                payload["to"], payload["subject"], payload["html"], payload["reply_to"],
                            )
                        else:
                            await asyncio.to_thread(
                                _smtp_send,
                                os.environ.get("BREVO_SMTP_HOST", "smtp-relay.brevo.com"),
                                int(os.environ.get("BREVO_SMTP_PORT", "587")),
                                os.environ.get("BREVO_SMTP_USER", ""),
                                os.environ.get("BREVO_SMTP_PASS", ""),
                                sender, payload["to"], payload["subject"], payload["html"], payload["reply_to"],
                            )
                    else:
                        await asyncio.to_thread(
                            _smtp_send,
                            os.environ.get("SMTP_HOST", ""),
                            int(os.environ.get("SMTP_PORT", "587")),
                            os.environ.get("SMTP_USER", ""),
                            os.environ.get("SMTP_PASS", ""),
                            default_sender,
                            payload["to"], payload["subject"], payload["html"], payload["reply_to"],
                        )
                    chosen_provider = provider
                    break
                except Exception as exc:
                    last_exc = exc
                    err_label = exc.code if isinstance(exc, MailProviderError) else type(exc).__name__
                    logger.warning("Mail provider %s failed (%s)", provider, err_label)
                    if _is_ambiguous_delivery_error(exc):
                        break
            if chosen_provider is None:
                raise last_exc or RuntimeError("smtp_not_configured")
            delivered_set: dict = {"status": "delivered", "delivered_at": datetime.now(timezone.utc), "provider": chosen_provider}
            if provider_msg_id:
                delivered_set["provider_message_id"] = provider_msg_id
            result = await db.outbox.update_one(fence, {"$set": delivered_set,
                                                       "$unset": {"payload": "", "claim": "", "lease_until": "", "error_code": ""}})
            if result.modified_count:
                counts["delivered"] += 1
                if record.get("message_id"):
                    await db.messages.update_one({"id": record["message_id"], "reply_notification_id": record["id"]},
                        {"$set": {"reply_delivery": "delivered", "replied_at": datetime.now(timezone.utc)}})
                    await db.messages.update_one({"id": record["message_id"], "reply_notification_id": record["id"],
                                                   "status": {"$ne": "archived"}}, {"$set": {"status": "replied"}})
        except Exception as exc:
            if not is_mail_configured():
                error = "smtp_not_configured"
            elif isinstance(exc, MailProviderError):
                error = exc.code
            else:
                error = type(exc).__name__
            logger.warning("Mail delivery failed (%s)", error)
            delay = min(3600, 30 * 2 ** min(record["attempts"], 7))
            result = await db.outbox.update_one(fence, {"$set": {"status": "failed", "error_code": error,
                "next_attempt_at": datetime.now(timezone.utc) + timedelta(seconds=delay)},
                "$unset": {"claim": "", "lease_until": ""}})
            if result.modified_count:
                counts["failed"] += 1
                if record.get("message_id"):
                    await db.messages.update_one({"id": record["message_id"], "reply_notification_id": record["id"]},
                                                 {"$set": {"reply_delivery": "failed"}})
    return counts


async def reconcile_reply_delivery() -> None:
    """Recover a crash between outbox completion and the inbox projection update."""
    db = database.db
    async for message in db.messages.find({"reply_notification_id": {"$exists": True}}):
        job = await db.outbox.find_one({"id": message["reply_notification_id"]})
        if not job or job.get("status") == "erased":
            continue
        patch = {"reply_delivery": job["status"]}
        if job["status"] == "delivered":
            patch["replied_at"] = (
                job.get("delivered_at")
                or message.get("replied_at")
                or job.get("created_at")
                or datetime.now(timezone.utc)
            )
        await db.messages.update_one({"_id": message["_id"], "reply_notification_id": job["id"]}, {"$set": patch})
        if job["status"] == "delivered":
            await db.messages.update_one({"_id": message["_id"], "reply_notification_id": job["id"],
                                          "status": {"$ne": "archived"}}, {"$set": {"status": "replied"}})
