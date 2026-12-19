"""Registrar dashboard: registration pipeline, bulk email, CSV export, QR check-in,
certificate issuing, and UU PDP tools (delete / anonymize per registrant, retention sweep).
Plus the contact inbox with local triage and reply-by-email."""

import csv
import io
import math
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Query
from fastapi.responses import Response
from pymongo.errors import DuplicateKeyError

from lib.auth import audit, require, require_scope
from lib.cache import invalidate_public_cache
from lib.certificates import revoke_certificate_for_registration
from lib.db import db
from lib.advisor import triage_message
from lib.mailer import (
    configured_providers,
    is_mail_configured,
    public_delivery,
    retry_email,
    send_email,
)
from lib.registration_forms import field_key
from lib.registration_integrity import normalize_email, normalize_nim
from lib.registration_workflow import event_ledger, sync_ledger, change_registration, queue_registration_notifications
from lib.privacy import (delete_private_upload as delete_object,
                         request_erasure, run_retention_sweep, erase_notifications)
from lib.serialize import formula_safe as _formula_safe, jsonable
from models.core import BulkEmailIn, CheckinIn, IssueCertificatesIn, MessagePatch, RegistrationPatch

router = APIRouter(prefix="/admin", tags=["registrar"])

STATUSES = ("pending", "accepted", "rejected", "attended", "waitlisted")


def _display_name(reg: dict) -> str:
    data = reg.get("data") or {}
    for key, value in data.items():
        if isinstance(value, str) and ("nama" in key.lower() or "name" in key.lower()) and value.strip():
            return value.strip()
    return reg.get("email") or "Participant"


# ---------------------------------------------------------------- registrations
@router.get("/registrations", dependencies=[Depends(require("registrations:read")), Depends(require_scope("registrations"))])
async def list_registrations(event_id: str | None = None, status: str | None = None,
                             q: str | None = None, limit: int = Query(100, ge=1, le=200),
                             offset: int = Query(0, ge=0)):
    if event_id:
        ledger = await db.workflow_events.find_one({"_id": event_id})
        if ledger:
            await sync_ledger(ledger)
    query: dict = {}
    if event_id:
        query["event_id"] = event_id
    if status in STATUSES:
        query["status"] = status
    if q:
        regex = re.escape(q.strip())
        query["$or"] = [{"email": {"$regex": regex, "$options": "i"}},
                        {"nim": {"$regex": regex, "$options": "i"}},
                        {"event_title": {"$regex": regex, "$options": "i"}}]
    total = await db.registrations.count_documents(query)
    docs = await db.registrations.find(query).sort("created_at", -1).skip(offset).limit(min(limit, 200)).to_list(200)
    for d in docs:
        d["display_name"] = _display_name(d)
    counts = {}
    for st in STATUSES:
        base = {k: v for k, v in query.items() if k != "status"}
        counts[st] = await db.registrations.count_documents({**base, "status": st})
    return {"items": jsonable(docs), "total": total, "counts": counts}


@router.patch("/registrations/{reg_id}", dependencies=[Depends(require("registrations:manage")), Depends(require_scope("registrations"))])
async def update_registration(reg_id: str, payload: RegistrationPatch, request: Request):
    reg = await db.registrations.find_one({"id": reg_id})
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found.")
    patch = payload.model_dump(exclude_unset=True)
    if reg.get("privacy_pending") or reg.get("anonymized"):
        raise HTTPException(409, "Personal data has been erased or is pending erasure.")
    if "notes" in patch:
        if patch["notes"] is None or len(patch["notes"]) > 4000:
            raise HTTPException(422, "Notes must be text of at most 4000 characters.")
        patch["notes"] = patch["notes"].strip()
    if "status" in patch:
        if patch["status"] not in STATUSES:
            raise HTTPException(422, "A registration status is required.")
        new_status = patch.pop("status")
        ledger = await change_registration(reg["event_id"], reg_id, status=new_status)
        if reg.get("status") == "attended" and new_status != "attended":
            await revoke_certificate_for_registration(db, reg_id)
        await queue_registration_notifications(ledger)
    if patch:
        await db.registrations.update_one({"id": reg_id, "privacy_pending": {"$ne": True},
                                          "anonymized": {"$ne": True}}, {"$set": patch})
    await invalidate_public_cache("events")
    await audit(request, "update", "registrations", reg_id, {"status": payload.status})
    fresh = await db.registrations.find_one({"id": reg_id})
    if not fresh:
        raise HTTPException(status_code=404, detail="Registration not found.")
    fresh["display_name"] = _display_name(fresh)
    return jsonable(fresh)


@router.post("/registrations/bulk-email", dependencies=[Depends(require("registrations:manage")), Depends(require_scope("registrations"))])
async def bulk_email(payload: BulkEmailIn, request: Request):
    if not payload.subject.strip() or len(payload.subject) > 200 or any(c in payload.subject for c in ("\r", "\n")) or not payload.body.strip() or len(payload.body) > 20000:
        raise HTTPException(422, "Subject must contain 1 to 200 single-line characters and body 1 to 20000 characters.")
    if payload.status_filter and payload.status_filter not in STATUSES:
        raise HTTPException(422, "Invalid status filter.")
    query: dict = {"event_id": payload.event_id}
    if payload.status_filter:
        query["status"] = payload.status_filter
    event_doc = await db.events.find_one({"id": payload.event_id}, {"title": 1, "title_id": 1}) or {}
    regs = await db.registrations.find(query).to_list(1000)
    queued = failed = skipped = 0
    notification_ids = []
    for reg in regs:
        if not reg.get("email") or reg.get("anonymized") or reg.get("privacy_pending"):
            skipped += 1
            continue
        is_id = reg.get("consent_locale") == "id"
        ev_title = str(
            (event_doc.get("title_id") if is_id else event_doc.get("title"))
            or event_doc.get("title")
            or reg.get("event_title")
            or ""
        )
        from lib.email_templates import bulk_announcement_email
        personalized = (
            payload.body
            .replace("{name}", _display_name(reg))
            .replace("{event}", ev_title)
        )
        body = bulk_announcement_email(
            payload.subject,
            personalized,
            ev_title,
            locale="id" if is_id else "en",
        )
        try:
            job = await send_email(reg["email"], payload.subject, body, registration_id=reg["id"], category="bulk")
            queued += job["status"] == "queued"
            notification_ids.append(job["id"])
        except HTTPException:
            failed += 1
    await audit(request, "bulk-email", "registrations", payload.event_id, {"queued": queued, "failed": failed})
    return {"ok": True, "queued": queued, "delivered": 0, "failed": failed, "skipped": skipped,
            "notification_ids": notification_ids}


@router.post("/registrations/{reg_id}/withdraw", dependencies=[Depends(require("registrations:manage")), Depends(require_scope("registrations"))])
async def withdraw_registration(reg_id: str, request: Request):
    reg = await db.registrations.find_one({"id": reg_id})
    if not reg:
        raise HTTPException(404, "Registration not found.")
    if reg.get("privacy_pending") or reg.get("anonymized"):
        raise HTTPException(409, "Personal data has been erased or is pending erasure.")
    ledger = await change_registration(reg["event_id"], reg_id, status="rejected")
    await revoke_certificate_for_registration(db, reg_id)
    await db.registrations.update_one({"id": reg_id}, {"$set": {"withdrawn_at": datetime.now(timezone.utc)}})
    await queue_registration_notifications(ledger)
    await invalidate_public_cache("events")
    await audit(request, "withdraw", "registrations", reg_id)
    return {"ok": True, "status": "rejected"}


WIB = timezone(timedelta(hours=7))
AUDIT_SHEET_TITLE = "Audit Consent PDP"
CONSENT_EXPORT_HEADERS = ["consent_timestamp", "consent_policy_revision",
                          "consent_revision_verified", "consent_locale"]
_LABEL_ACRONYMS = {
    "nrp": "NRP", "nim": "NIM", "pkm": "PKM", "tnl": "TNL", "cv": "CV",
    "its": "ITS", "ig": "IG", "id": "ID", "wa": "WA", "ui": "UI", "ux": "UX",
    "ai": "AI", "iot": "IoT", "pdf": "PDF", "url": "URL", "ipk": "IPK",
}
def _is_safe_hyperlink(url: str) -> bool:
    if not url:
        return False
    if url.startswith(("https://", "http://")):
        return True
    return url.startswith("/") and not url.startswith(("//", "/\\"))


def _to_wib(value) -> datetime | None:
    if isinstance(value, datetime):
        dt = value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
        return dt.astimezone(WIB)
    if isinstance(value, str) and value.strip():
        try:
            dt = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(WIB)
        except ValueError:
            return None
    return None


def _format_wib_display(value) -> str:
    dt = _to_wib(value)
    if dt is not None:
        return dt.strftime("%Y-%m-%d %H:%M:%S")
    return "" if value is None else str(value)


def _format_wib_iso(value) -> str:
    dt = _to_wib(value)
    if dt is not None:
        return dt.isoformat(timespec="seconds")
    return "" if value is None else str(value)


def _format_fallback_label(key: str) -> str:
    raw = re.sub(r"^f_", "", key or "")
    parts = [p for p in re.split(r"[-_\s]+", raw) if p]
    return " ".join(_LABEL_ACRONYMS.get(p.lower(), p.capitalize()) for p in parts) or key


def _extract_attachment(value) -> tuple[str, str] | None:
    if not isinstance(value, dict):
        return None
    url = str(value.get("absolute_url") or value.get("url") or "").strip()
    name = str(value.get("name") or "").strip()
    if not url and not name:
        return None
    if not name and url:
        name = url.split("?", 1)[0].rsplit("/", 1)[-1] or "Lampiran"
    return (name, url)


def _is_redundant_nim_key(key: str, field_meta: dict | None, regs: list[dict]) -> bool:
    is_nim_field = (field_meta or {}).get("type") == "nim" or "nim" in key.lower() or "nrp" in key.lower()
    if not is_nim_field:
        return False
    for reg in regs:
        raw = (reg.get("data") or {}).get(key)
        if raw in (None, ""):
            continue
        if isinstance(raw, dict):
            return False
        base_nim = normalize_nim(str(reg.get("nim") or ""))
        if not base_nim or normalize_nim(str(raw)) != base_nim:
            return False
    return True


def _is_redundant_email_key(key: str, field_meta: dict | None, regs: list[dict]) -> bool:
    ftype = (field_meta or {}).get("type")
    is_email_field = ftype == "email" or "email" in key.lower() or "e-mail" in key.lower()
    if not is_email_field:
        return False
    for reg in regs:
        raw = (reg.get("data") or {}).get(key)
        if raw in (None, ""):
            continue
        if isinstance(raw, dict):
            return False
        base_email = normalize_email(str(reg.get("email") or ""))
        if not base_email or normalize_email(str(raw)) != base_email:
            return False
    return True


_STATUS_LABELS = {
    "id": {
        "pending": "Menunggu",
        "accepted": "Diterima",
        "rejected": "Ditolak",
        "attended": "Hadir",
        "waitlisted": "Daftar Tunggu",
    },
    "en": {
        "pending": "Pending",
        "accepted": "Accepted",
        "rejected": "Rejected",
        "attended": "Attended",
        "waitlisted": "Waitlisted",
    },
}


def _export_status_label(status: str, lang: Literal["id", "en"] | None) -> str:
    if lang is None:
        return status
    return _STATUS_LABELS[lang].get(status, status)


def _build_event_schema(
    regs: list[dict], event: dict | None, *, lang: Literal["id", "en"] | None = None
) -> tuple[list[dict], dict[str, bool]]:
    """Return ordered, deduplicated dynamic field descriptors and base-column flags."""
    fields = (event or {}).get("form_fields") or []
    ordered: list[dict] = []
    seen: set[str] = set()
    for f in fields:
        base_label = (f.get("label") or "").strip()
        if not base_label:
            continue
        k = field_key(base_label)
        if k in seen:
            continue
        seen.add(k)
        display_label = (f.get("label_id") or base_label).strip() if lang == "id" else base_label
        ordered.append({"key": k, "label": display_label or base_label, "type": f.get("type") or "text", "meta": f})
    for r in regs:
        for k in (r.get("data") or {}):
            if k not in seen:
                seen.add(k)
                ordered.append({"key": k, "label": _format_fallback_label(k), "type": "text", "meta": None})

    active_fields: list[dict] = []
    for item in ordered:
        k = item["key"]
        if _is_redundant_nim_key(k, item["meta"], regs):
            continue
        if _is_redundant_email_key(k, item["meta"], regs):
            continue
        if regs and not any((r.get("data") or {}).get(k) not in (None, "") for r in regs):
            continue
        active_fields.append(item)

    if regs:
        flags = {
            "email": any((r.get("email") or "").strip() for r in regs),
            "nim": any((r.get("nim") or "").strip() for r in regs),
            "certificate_code": any((r.get("certificate_code") or "").strip() for r in regs),
        }
    else:
        flags = {"email": True, "nim": True, "certificate_code": False}
    return active_fields, flags


def _safe_sheet_title(title: str, used: set[str]) -> str:
    cleaned = re.sub(r"[\\/?*\[\]:]+", " ", (title or "").strip())
    cleaned = re.sub(r"\s+", " ", cleaned).strip() or "Pendaftaran TNL"
    base = cleaned[:31].rstrip()
    candidate = base
    n = 2
    while candidate.lower() in used:
        suffix = f" ({n})"
        candidate = f"{base[:31 - len(suffix)].rstrip()}{suffix}"
        n += 1
    used.add(candidate.lower())
    return candidate


def _export_filename(event: dict | None, event_id: str | None, status: str | None, ext: str, lang: str | None = None) -> str:
    date_part = datetime.now(WIB).strftime("%Y-%m-%d")
    is_en = lang == "en"
    if event_id:
        slug_val = str((event or {}).get("slug") or "").strip()
        title_val = str((event or {}).get("title" if is_en else "title_id") or (event or {}).get("title") or "").strip()
        raw_slug = slug_val if (slug_val and slug_val.lower() not in {"item", "event", "untitled"}) else (title_val or event_id)
    else:
        raw_slug = "all-events" if is_en else "semua-event"
    slug = re.sub(r"[^a-z0-9]+", "-", str(raw_slug).lower()).strip("-")[:60] or "event"
    status_part = f"-{status}" if status in STATUSES else ""
    prefix = "registrations" if is_en else "pendaftaran"
    return f"{prefix}-{slug}{status_part}-{date_part}.{ext}"


async def _load_export_context(event_id: str | None, status: str | None) -> tuple[list[dict], dict[str, dict], dict | None]:
    query: dict = {}
    if event_id:
        query["event_id"] = event_id
    if status in STATUSES:
        query["status"] = status
    regs = await db.registrations.find(query).sort("created_at", 1).to_list(5000)
    event_ids = {r.get("event_id") for r in regs if r.get("event_id")}
    if event_id:
        event_ids.add(event_id)
    events_by_id: dict[str, dict] = {}
    if event_ids:
        ev_docs = await db.events.find({"id": {"$in": list(event_ids)}}).to_list(200)
        events_by_id = {e["id"]: e for e in ev_docs if e.get("id")}
    selected_event = events_by_id.get(event_id) if event_id else None
    return regs, events_by_id, selected_event


def _export_consent_cells(reg: dict) -> list:
    cells = []
    for field in CONSENT_EXPORT_HEADERS:
        value = reg.get(field)
        if isinstance(value, bool):
            value = "true" if value else "false"
        elif value is not None and hasattr(value, "isoformat"):
            value = value.isoformat()
        cells.append(_formula_safe(value if value is not None else ""))
    return cells


def _export_data_cells(reg: dict, keys: list[str]) -> list:
    cells = []
    data = reg.get("data") or {}
    for k in keys:
        v = data.get(k, "")
        attachment = _extract_attachment(v)
        if attachment is not None:
            name, url = attachment
            cells.append(_formula_safe(url or name))
        else:
            cells.append(_formula_safe(v))
    return cells


@router.get("/registrations/export", dependencies=[Depends(require("registrations:read")), Depends(require_scope("registrations"))])
async def export_registrations(
    request: Request,
    event_id: str | None = None,
    status: str | None = None,
    lang: Literal["id", "en"] | None = Query(None),
):
    regs, events_by_id, selected_event = await _load_export_context(event_id, status)
    await audit(request, "export", "registrations", None, {"format": "csv", "count": len(regs), "event_id": event_id, "status": status, "lang": lang})

    single_event = bool(event_id) or len({r.get("event_id") for r in regs if r.get("event_id")}) <= 1
    if single_event:
        ev_id = event_id or (regs[0].get("event_id") if regs else None)
        schema_fields, flags = _build_event_schema(regs, events_by_id.get(ev_id) if ev_id else selected_event, lang=lang)
    else:
        schema_fields = []
        seen_keys: set[str] = set()
        for r in regs:
            ev = events_by_id.get(r.get("event_id", ""))
            ev_fields, _ = _build_event_schema([r], ev, lang=lang)
            for item in ev_fields:
                if item["key"] not in seen_keys:
                    seen_keys.add(item["key"])
                    schema_fields.append(item)
        flags = {
            "email": any((r.get("email") or "").strip() for r in regs),
            "nim": any((r.get("nim") or "").strip() for r in regs),
            "certificate_code": any((r.get("certificate_code") or "").strip() for r in regs),
        }

    keys = [f["key"] for f in schema_fields]
    headers = ["registered_at"]
    if not single_event:
        headers.append("event")
    headers.append("status")
    if flags["email"]:
        headers.append("email")
    if flags["nim"]:
        headers.append("nim")
    if flags["certificate_code"]:
        headers.append("certificate_code")
    headers.extend(f["label"] for f in schema_fields)
    headers.extend(CONSENT_EXPORT_HEADERS)

    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(headers)
    for r in regs:
        row = [_formula_safe(_format_wib_iso(r.get("created_at")))]
        if not single_event:
            ev = events_by_id.get(r.get("event_id", ""))
            ev_title = (
                (((ev or {}).get("title_id") or r.get("event_title_id") or (ev or {}).get("title")) if lang == "id" else (ev or {}).get("title"))
                or r.get("event_title", "")
            )
            row.append(_formula_safe(ev_title))
        row.append(r.get("status", ""))
        if flags["email"]:
            row.append(_formula_safe(r.get("email", "")))
        if flags["nim"]:
            row.append(_formula_safe(r.get("nim", "")))
        if flags["certificate_code"]:
            row.append(_formula_safe(r.get("certificate_code") or ""))
        row.extend(_export_data_cells(r, keys))
        row.extend(_export_consent_cells(r))
        w.writerow(row)

    filename = _export_filename(selected_event, event_id, status, "csv", lang=lang)
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


def _style_excel_sheet(ws, col_specs: list[dict]) -> None:
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter

    header_fill = PatternFill(start_color="223027", end_color="223027", fill_type="solid")
    header_font = Font(name="Arial", size=10.5, bold=True, color="F4F4F0")
    header_align = Alignment(horizontal="center", vertical="center", wrap_text=True)
    body_font = Font(name="Arial", size=10, color="1C1917")
    link_font = Font(name="Arial", size=10, color="1155CC", underline="single")
    zebra_fill = PatternFill(start_color="FAF9F6", end_color="FAF9F6", fill_type="solid")
    thin = Side(style="thin", color="E5E1D8")
    cell_border = Border(left=thin, right=thin, top=thin, bottom=thin)

    for cell in ws[1]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = header_align
        cell.border = cell_border

    for row_idx in range(2, ws.max_row + 1):
        is_zebra = row_idx % 2 == 1
        for col_idx, spec in enumerate(col_specs, 1):
            cell = ws.cell(row=row_idx, column=col_idx)
            cell.border = cell_border
            if is_zebra:
                cell.fill = zebra_fill
            if cell.hyperlink is not None:
                cell.font = link_font
            else:
                cell.font = body_font
            align_h = spec.get("align", "left")
            cell.alignment = Alignment(horizontal=align_h, vertical="top", wrap_text=True)
            if spec.get("as_text"):
                cell.number_format = "@"

    max_header_lines = 1
    for col_idx, spec in enumerate(col_specs, 1):
        col_letter = get_column_letter(col_idx)
        header_text = str(ws.cell(row=1, column=col_idx).value or "")
        data_lens = [len(str(ws.cell(row=r, column=col_idx).value or "")) for r in range(2, ws.max_row + 1)]
        max_data_len = max(data_lens, default=0)

        fixed_width = spec.get("width")
        if fixed_width is not None:
            width = fixed_width
        elif spec.get("is_long") or max_data_len > 80:
            width = 48
        elif spec.get("is_file"):
            width = min(max(max_data_len + 4, 20), 34)
        else:
            width = min(max(max_data_len + 4, min(len(header_text) + 4, 26), 14), 34)

        ws.column_dimensions[col_letter].width = width
        usable = max(width - 3, 8)
        header_lines = sum(max(1, math.ceil(len(part) / usable)) for part in header_text.splitlines()) or 1
        if header_lines > max_header_lines:
            max_header_lines = header_lines

    ws.row_dimensions[1].height = max(28, min(78, max_header_lines * 15 + 10))
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:{get_column_letter(len(col_specs))}{max(1, ws.max_row)}"


@router.get("/registrations/export-excel", dependencies=[Depends(require("registrations:read")), Depends(require_scope("registrations"))])
async def export_registrations_excel(
    request: Request,
    event_id: str | None = None,
    status: str | None = None,
    lang: Literal["id", "en"] | None = Query(None),
):
    import openpyxl

    regs, events_by_id, selected_event = await _load_export_context(event_id, status)
    await audit(request, "export", "registrations", None, {"format": "xlsx", "count": len(regs), "event_id": event_id, "status": status, "lang": lang})

    default_sheet_title = "TNL Registrations" if lang == "en" else "Pendaftaran TNL"
    audit_sheet_title = (
        "PDP Consent Audit"
        if lang == "en"
        else ("Audit Persetujuan PDP" if lang == "id" else AUDIT_SHEET_TITLE)
    )
    registered_header = "Registered At (WIB)" if lang == "en" else "Waktu Daftar (WIB)"
    cert_header = "Kode Sertifikat" if lang == "id" else "Certificate Code"
    event_col_header = "Acara" if lang == "id" else "Event"

    groups: list[tuple[str, str, list[dict]]] = []
    if regs:
        grouped: dict[str, list[dict]] = {}
        order: list[str] = []
        for r in regs:
            eid = r.get("event_id") or "_unknown"
            if eid not in grouped:
                grouped[eid] = []
                order.append(eid)
            grouped[eid].append(r)
        for eid in order:
            ev = events_by_id.get(eid)
            title = (
                ((ev or {}).get("title_id") or grouped[eid][0].get("event_title_id") or (ev or {}).get("title"))
                if lang == "id"
                else (ev or {}).get("title")
            ) or grouped[eid][0].get("event_title") or default_sheet_title
            groups.append((eid, title, grouped[eid]))
    else:
        title = (
            (((selected_event or {}).get("title_id") or (selected_event or {}).get("title"))
             if lang == "id"
             else (selected_event or {}).get("title"))
            or default_sheet_title
        )
        groups.append((event_id or "_empty", title, []))

    wb = openpyxl.Workbook()
    used_titles: set[str] = {audit_sheet_title.lower()}

    for group_idx, (eid, title, group_regs) in enumerate(groups):
        ws = wb.active if group_idx == 0 else wb.create_sheet()
        ws.title = _safe_sheet_title(title, used_titles)
        ev = events_by_id.get(eid) if eid in events_by_id else (selected_event if eid == event_id else None)
        schema_fields, flags = _build_event_schema(group_regs, ev, lang=lang)

        col_specs: list[dict] = [
            {"header": "No", "width": 7, "align": "center"},
            {"header": registered_header, "width": 21, "align": "center"},
            {"header": "Status", "width": 13, "align": "center"},
        ]
        if flags["nim"]:
            col_specs.append({"header": "NRP / NIM", "width": 16, "as_text": True})
        if flags["email"]:
            col_specs.append({"header": "Email", "width": 28})
        if flags["certificate_code"]:
            col_specs.append({"header": cert_header, "width": 18, "as_text": True})
        for f in schema_fields:
            label_lower = f["label"].lower()
            is_short_center = f["type"] == "select" and any(w in label_lower for w in ("angkatan", "batch", "semester"))
            col_specs.append({
                "header": f["label"],
                "key": f["key"],
                "is_long": f["type"] == "textarea",
                "is_file": f["type"] == "file",
                "align": "center" if is_short_center else "left",
            })

        ws.append([spec["header"] for spec in col_specs])

        for idx, r in enumerate(group_regs, 1):
            row_idx = idx + 1
            col_cursor = 1
            ws.cell(row=row_idx, column=col_cursor, value=idx); col_cursor += 1
            ws.cell(row=row_idx, column=col_cursor, value=_formula_safe(_format_wib_display(r.get("created_at")))); col_cursor += 1
            ws.cell(row=row_idx, column=col_cursor, value=_formula_safe(_export_status_label(r.get("status", ""), lang))); col_cursor += 1
            if flags["nim"]:
                ws.cell(row=row_idx, column=col_cursor, value=_formula_safe(r.get("nim", ""))); col_cursor += 1
            if flags["email"]:
                ws.cell(row=row_idx, column=col_cursor, value=_formula_safe(r.get("email", ""))); col_cursor += 1
            if flags["certificate_code"]:
                ws.cell(row=row_idx, column=col_cursor, value=_formula_safe(r.get("certificate_code") or "")); col_cursor += 1

            data = r.get("data") or {}
            for f in schema_fields:
                raw_val = data.get(f["key"], "")
                cell = ws.cell(row=row_idx, column=col_cursor)
                attachment = _extract_attachment(raw_val)
                if attachment is not None:
                    name, url = attachment
                    cell.value = _formula_safe(name or url)
                    if _is_safe_hyperlink(url):
                        cell.hyperlink = url
                else:
                    cell.value = _formula_safe(raw_val)
                col_cursor += 1

        _style_excel_sheet(ws, col_specs)

    # Dedicated UU PDP consent evidence sheet keeps the main operational sheet clean
    # while preserving full legal auditability in the same workbook.
    audit_ws = wb.create_sheet(title=audit_sheet_title)
    audit_specs = [
        {"header": "No", "width": 7, "align": "center"},
        {"header": event_col_header, "width": 30},
        {"header": registered_header, "width": 21, "align": "center"},
        {"header": "NRP / NIM", "width": 16, "as_text": True},
        {"header": "Email", "width": 28},
        {"header": "consent_timestamp", "width": 30},
        {"header": "consent_policy_revision", "width": 36},
        {"header": "consent_revision_verified", "width": 22, "align": "center"},
        {"header": "consent_locale", "width": 16, "align": "center"},
    ]
    audit_ws.append([spec["header"] for spec in audit_specs])
    for idx, r in enumerate(regs, 1):
        ev = events_by_id.get(r.get("event_id", ""))
        ev_title = (
            (((ev or {}).get("title_id") or r.get("event_title_id") or (ev or {}).get("title")) if lang == "id" else (ev or {}).get("title"))
            or r.get("event_title", "")
        )
        audit_row = [
            idx,
            _formula_safe(ev_title),
            _formula_safe(_format_wib_display(r.get("created_at"))),
            _formula_safe(r.get("nim", "")),
            _formula_safe(r.get("email", "")),
        ]
        audit_row.extend(_export_consent_cells(r))
        audit_ws.append(audit_row)
    _style_excel_sheet(audit_ws, audit_specs)

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    filename = _export_filename(selected_event, event_id, status, "xlsx", lang=lang)
    return Response(
        content=buf.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


@router.post("/registrations/checkin", dependencies=[Depends(require("registrations:manage")), Depends(require_scope("registrations"))])
async def checkin(payload: CheckinIn, request: Request):
    """QR check-in: the QR encodes the registration id or certificate code."""
    code = payload.code.strip()
    if not code:
        raise HTTPException(status_code=422, detail="Enter a registration ID or certificate code.")
    reg = await db.registrations.find_one({"$or": [{"id": code}, {"certificate_code": code.upper()}]})
    if not reg:
        raise HTTPException(status_code=404, detail="No registration matches this code.")
    if reg.get("privacy_pending") or reg.get("anonymized"):
        raise HTTPException(409, "This registration is not eligible for check-in.")
    ledger = await event_ledger(reg["event_id"])
    await sync_ledger(ledger)
    reg = await db.registrations.find_one({"id": reg["id"]})
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found.")
    if reg.get("status") == "attended":
        return {"ok": True, "already": True, "name": _display_name(reg),
                "event_title": reg.get("event_title"), "message": "Already checked in."}
    override = bool(getattr(payload, "override", False))
    reason = (getattr(payload, "override_reason", None) or "").strip()
    if reg.get("status") != "accepted" and not (override and len(reason) >= 10):
        raise HTTPException(409, "Only accepted registrations may check in. An override requires an explicit reason.")
    await change_registration(reg["event_id"], reg["id"], status="attended")
    cert = reg.get("certificate_code") or secrets.token_hex(6).upper()
    await db.registrations.update_one(
        {
            "id": reg["id"],
            "status": "attended",
            "$or": [{"certificate_code": {"$exists": False}}, {"certificate_code": None}, {"certificate_code": ""}],
        },
        {"$set": {"certificate_code": cert}},
    )
    stored = await db.registrations.find_one({"id": reg["id"]}, {"certificate_code": 1})
    cert = (stored or {}).get("certificate_code") or cert
    overridden = reg.get("status") != "accepted"
    await invalidate_public_cache("events")
    await audit(request, "checkin-override" if overridden else "checkin", "registrations", reg["id"],
                {"override_reason": reason} if overridden else None)
    return {"ok": True, "already": False, "name": _display_name(reg), "certificate_code": cert,
            "event_title": reg.get("event_title"), "message": "Checked in."}


@router.get("/registrations/{reg_id}/qr", dependencies=[Depends(require("registrations:read")), Depends(require_scope("registrations"))])
async def registration_qr(reg_id: str):
    reg = await db.registrations.find_one({"id": reg_id})
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found.")
    try:
        import qrcode
    except ImportError:
        raise HTTPException(status_code=501, detail="QR generation needs the qrcode package installed.")
    img = qrcode.make(reg_id)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return Response(content=buf.getvalue(), media_type="image/png")


@router.post("/registrations/issue-certificates", dependencies=[Depends(require("registrations:manage")), Depends(require_scope("registrations"))])
async def issue_certificates(payload: IssueCertificatesIn, request: Request):
    """Batch issue official certificate codes for participants."""
    event = await db.events.find_one({"id": payload.event_id})
    if not event:
        raise HTTPException(status_code=404, detail="Event not found.")

    start_date = str(event.get("start_date") or "").strip()
    year = start_date[:4] if re.fullmatch(r"\d{4}", start_date[:4]) else str(datetime.now(WIB).year)
    ev_type = (event.get("type") or "evt")[:3].upper()

    # A certificate is an attendance record: never issue one from an accepted-only
    # registration, even if a caller supplies other statuses. Check-in may already
    # have generated a code, so select on the missing issue timestamp instead.
    query = {
        "event_id": payload.event_id,
        "status": {"$in": ["attended"]},
        "anonymized": {"$ne": True},
        "privacy_pending": {"$ne": True},
        "$or": [
            {"certificate_issued_at": {"$exists": False}},
            {"certificate_issued_at": None},
        ],
    }
    candidates = await db.registrations.find(query).to_list(2000)
    from lib.certificates import upsert_certificate_record

    issued_count = 0
    now = datetime.now(timezone.utc)
    for reg in candidates:
        base_filter = {
            "id": reg["id"],
            "status": "attended",
            "anonymized": {"$ne": True},
            "privacy_pending": {"$ne": True},
            "$or": [
                {"certificate_issued_at": {"$exists": False}},
                {"certificate_issued_at": None},
            ],
        }
        code = reg.get("certificate_code")
        if code:
            res = await db.registrations.update_one(
                {"$and": [base_filter, {"certificate_code": code}]},
                {"$set": {"certificate_issued_at": now}},
            )
            if res.modified_count:
                issued_count += 1
                await upsert_certificate_record(
                    db,
                    {**reg, "certificate_code": code, "certificate_issued_at": now},
                    event_doc=event,
                )
            continue

        for _ in range(5):
            code = f"TNL-{year}-{ev_type}-{secrets.token_hex(4).upper()}"
            if await db.registrations.find_one({"certificate_code": code}):
                continue
            try:
                res = await db.registrations.update_one(
                    {
                        "$and": [
                            base_filter,
                            {
                                "$or": [
                                    {"certificate_code": {"$exists": False}},
                                    {"certificate_code": None},
                                    {"certificate_code": ""},
                                ]
                            },
                        ]
                    },
                    {"$set": {"certificate_code": code, "certificate_issued_at": now}},
                )
            except DuplicateKeyError:
                continue
            if res.modified_count:
                issued_count += 1
                await upsert_certificate_record(
                    db,
                    {**reg, "certificate_code": code, "certificate_issued_at": now},
                    event_doc=event,
                )
                break
            fresh = await db.registrations.find_one({"id": reg["id"]})
            fresh_code = fresh.get("certificate_code") if fresh else None
            if fresh_code:
                res2 = await db.registrations.update_one(
                    {"$and": [base_filter, {"certificate_code": fresh_code}]},
                    {"$set": {"certificate_issued_at": now}},
                )
                if res2.modified_count:
                    issued_count += 1
                    await upsert_certificate_record(
                        db,
                        {**fresh, "certificate_code": fresh_code, "certificate_issued_at": now},
                        event_doc=event,
                    )
            break

    await audit(request, "issue-certificates", "registrations", payload.event_id, {"issued": issued_count})
    return {"ok": True, "issued": issued_count, "event_id": payload.event_id}



# ---------------------------------------------------------------- UU PDP
@router.post("/registrations/{reg_id}/anonymize", dependencies=[Depends(require("registrations:manage")), Depends(require_scope("registrations"))])
async def anonymize_registration(reg_id: str, request: Request):
    reg = await db.registrations.find_one({"id": reg_id})
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found.")
    result = await request_erasure(reg_id, delete_file=delete_object)
    await invalidate_public_cache("events")
    await audit(request, "anonymize", "registrations", reg_id)  # no personal data in the log
    return {"ok": True, **result, "message": ("Personal details removed; the attendance record is kept."
            if result["privacy_status"] == "completed" else "Erasure queued for retry; attachments are no longer accessible.")}


@router.delete("/registrations/{reg_id}", dependencies=[Depends(require("registrations:manage")), Depends(require_scope("registrations"))])
async def delete_registration(reg_id: str, request: Request):
    reg = await db.registrations.find_one({"id": reg_id})
    if not reg:
        raise HTTPException(status_code=404, detail="Registration not found.")
    result = await request_erasure(reg_id, delete=True, delete_file=delete_object)
    await invalidate_public_cache("events")
    await audit(request, "delete", "registrations", reg_id)
    return {"ok": True, **result}


@router.post("/registrations/retention-sweep", dependencies=[Depends(require("registrations:manage")), Depends(require_scope("registrations"))])
async def retention_sweep(request: Request):
    """Anonymize registrations older than the retention window set in Settings."""
    result = await run_retention_sweep()
    await invalidate_public_cache("events")
    await audit(request, "retention-sweep", "registrations", None, result)
    return {"ok": True, **result}


@router.get("/privacy-jobs", dependencies=[Depends(require("registrations:manage")), Depends(require_scope("registrations"))])
async def list_privacy_jobs():
    jobs = await db.privacy_jobs.find({"status": "pending"}, {"keys": 0, "key_hashes": 0}).sort("created_at", 1).limit(200).to_list(200)
    return {"items": jsonable([{**job, "id": str(job["_id"])} for job in jobs]),
            "pending": await db.privacy_jobs.count_documents({"status": "pending"})}


@router.post("/privacy-jobs/{reg_id}/retry", dependencies=[Depends(require("registrations:manage")), Depends(require_scope("registrations"))])
async def retry_privacy_job(reg_id: str, request: Request):
    from lib.privacy import process_erasure
    if not await db.privacy_jobs.find_one({"_id": reg_id}):
        raise HTTPException(404, "Privacy job not found.")
    result = await process_erasure(reg_id, delete_file=delete_object)
    await invalidate_public_cache("events")
    await audit(request, "privacy-retry", "registrations", reg_id, result)
    return {"ok": True, **result}


# ---------------------------------------------------------------- contact inbox
@router.get("/messages", dependencies=[Depends(require("messages:manage")), Depends(require_scope("messages"))])
async def list_messages(status: str | None = None, category: str | None = None):
    q: dict = {}
    if status in ("new", "replied", "archived"):
        q["status"] = status
    if category:
        q["triage.category"] = category
    docs = await db.messages.find(q).sort("created_at", -1).to_list(500)
    return {
        "items": jsonable(docs),
        "counts": {
            "new": await db.messages.count_documents({"status": "new"}),
            "replied": await db.messages.count_documents({"status": "replied"}),
            "archived": await db.messages.count_documents({"status": "archived"}),
        },
    }


@router.post("/messages/{msg_id}/triage", dependencies=[Depends(require("messages:manage")), Depends(require_scope("messages"))])
async def triage_one(msg_id: str, request: Request):
    """Local triage: sort this message into a bucket, score urgency, flag spam."""
    msg = await db.messages.find_one({"id": msg_id})
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found.")
    result = triage_message(msg.get("name", ""), msg.get("subject", ""), msg.get("body", ""))
    if not result.get("ai_ok"):
        raise HTTPException(status_code=422, detail="This message is empty, so there is nothing to triage.")
    await db.messages.update_one({"id": msg_id}, {"$set": {"triage": result}})
    return result


@router.post("/messages/triage-all", dependencies=[Depends(require("messages:manage")), Depends(require_scope("messages"))])
async def triage_all(request: Request):
    msgs = await db.messages.find({"triage": {"$exists": False}}).limit(10).to_list(10)
    done = 0
    for msg in msgs:  # sequential: keeps the triage order and audit trail stable
        result = triage_message(msg.get("name", ""), msg.get("subject", ""), msg.get("body", ""))
        await db.messages.update_one({"id": msg["id"]}, {"$set": {"triage": result}})
        if result.get("ai_ok"):
            done += 1
    await audit(request, "triage-messages", "messages", None, {"triaged": done})
    return {"ok": True, "triaged": done, "examined": len(msgs)}


@router.patch("/messages/{msg_id}", dependencies=[Depends(require("messages:manage")), Depends(require_scope("messages"))])
async def update_message(msg_id: str, payload: MessagePatch, request: Request):
    msg = await db.messages.find_one({"id": msg_id})
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found.")
    patch = payload.model_dump(exclude_unset=True)
    if "status" in patch and patch["status"] is None:
        raise HTTPException(422, "A message status is required.")
    reply = patch.pop("reply_body", None)
    if reply is not None and not reply.strip():
        raise HTTPException(422, "Reply must contain text.")
    if reply:
        if len(reply.strip()) > 20000 or not reply.strip():
            raise HTTPException(422, "Reply must contain 1 to 20000 characters.")
        from lib.email_templates import inbox_reply_email
        locale = "id" if msg.get("consent_locale") == "id" else "en"
        default_subj = "Pertanyaan" if locale == "id" else "Inquiry"
        safe_subject = (re.sub(r"[\r\n]+", " ", str(msg.get("subject") or "")).strip() or default_subj)[:496]
        safe_html = inbox_reply_email(
            safe_subject,
            reply.strip(),
            recipient_name=str(msg.get("name") or ""),
            locale=locale,
        )
        job = await send_email(msg.get("email", ""), f"Re: {safe_subject}", safe_html, message_id=msg_id, category="transactional")
        patch["reply_delivery"] = job["status"]
        patch["reply_notification_id"] = job["id"]
        if patch.get("status") == "replied":
            patch.pop("status")
    elif patch.get("status") == "replied" and not msg.get("replied_at"):
        raise HTTPException(409, "No reply has been delivered for this message.")
    if patch:
        await db.messages.update_one({"id": msg_id}, {"$set": patch})
    await audit(request, "update", "messages", msg_id, {"status": patch.get("status")})
    return jsonable(await db.messages.find_one({"id": msg_id}))


@router.delete("/messages/{msg_id}", dependencies=[Depends(require("messages:manage")), Depends(require_scope("messages"))])
async def delete_message(msg_id: str, request: Request):
    msg = await db.messages.find_one({"id": msg_id})
    if msg:
        await erase_notifications(message_id=msg_id, email=msg.get("email"))
    res = await db.messages.delete_one({"id": msg_id})
    if not res.deleted_count:
        raise HTTPException(status_code=404, detail="Message not found.")
    await audit(request, "delete", "messages", msg_id)
    return {"ok": True}


@router.get("/outbox", dependencies=[Depends(require("outbox:read"))])
async def list_outbox():
    docs = await db.outbox.find({}, {"payload": 0, "claim": 0, "lease_until": 0}).sort("created_at", -1).limit(200).to_list(200)
    counts = {status: await db.outbox.count_documents({"status": status})
              for status in ("queued", "delivering", "delivered", "failed", "expired", "erased", "cancelled")}
    privacy_pending = await db.privacy_jobs.count_documents({"status": "pending"})
    return {
        "items": jsonable([public_delivery(d) for d in docs]),
        "counts": counts,
        "privacy_pending": privacy_pending,
        "smtp_configured": is_mail_configured(),
        "mail_configured": is_mail_configured(),
        "providers": configured_providers(),
    }


@router.post("/outbox/{notification_id}/retry", dependencies=[Depends(require("outbox:read"))])
async def retry_outbox(notification_id: str, request: Request):
    result = await retry_email(notification_id)
    await audit(request, "retry", "outbox", notification_id)
    return result
