"""Wave 3 tests for bilingual outgoing emails, Excel export lang param, seed parity, and sync_bilingual_content."""

from __future__ import annotations

import io
import json
from datetime import date, datetime, timedelta, timezone
from uuid import uuid4

import openpyxl
import pytest


@pytest.mark.asyncio
async def test_registration_notifications_and_mailer_plaintext_are_localized(mock_db, monkeypatch):
    from lib.mailer import _html_to_text, send_email
    from lib.registration_workflow import change_registration, queue_registration_notifications

    text_body = _html_to_text("<p>Pendaftaran Anda untuk <b>Open House</b> telah diterima.</p><p><a href='https://chat.whatsapp.com/x'>Gabung</a></p>")
    assert "Pendaftaran Anda untuk Open House telah diterima." in text_body
    assert "Gabung" in text_body
    assert _html_to_text("<p>  </p>") != ""

    ev_id = "ev-mail-" + uuid4().hex[:6]
    await mock_db.events.insert_one({
        "id": ev_id,
        "slug": ev_id,
        "title": "Packet Tracer Training",
        "title_id": "Pelatihan Packet Tracer",
        "status": "published",
        "capacity": 20,
        "whatsapp_group_url": "https://chat.whatsapp.com/demo",
    })

    reg_id_id = str(uuid4())
    reg_id_en = str(uuid4())
    await mock_db.registrations.insert_many([
        {
            "id": reg_id_id,
            "event_id": ev_id,
            "event_title": "Packet Tracer Training",
            "status": "processing",
            "uploads_ready": True,
            "email": "budi.id@example.org",
            "consent_locale": "id",
            "created_at": datetime.now(timezone.utc),
        },
        {
            "id": reg_id_en,
            "event_id": ev_id,
            "event_title": "Packet Tracer Training",
            "status": "processing",
            "uploads_ready": True,
            "email": "alice.en@example.org",
            "consent_locale": "en",
            "created_at": datetime.now(timezone.utc),
        },
    ])

    try:
        ledger = await change_registration(ev_id, reg_id_id, add=True)
        ledger = await change_registration(ev_id, reg_id_en, add=True)
        await queue_registration_notifications(ledger)

        id_mail = await mock_db.outbox.find_one({"registration_id": reg_id_id})
        en_mail = await mock_db.outbox.find_one({"registration_id": reg_id_en})
        assert id_mail is not None and en_mail is not None

        assert "Pendaftaran diterima: Pelatihan Packet Tracer" == id_mail["subject"]
        assert "Gabung grup WhatsApp peserta" in id_mail["html"]

        assert "Registration accepted: Packet Tracer Training" == en_mail["subject"]
        assert "Join the participant WhatsApp group" in en_mail["html"]

        # Direct send_email + cleanup check
        assert (await send_email("check@example.org", "Judul Tes", "<p>Halo</p>"))["status"] == "queued"
    finally:
        await mock_db.events.delete_one({"id": ev_id})
        await mock_db.registrations.delete_many({"event_id": ev_id})
        await mock_db.outbox.delete_many({"registration_id": {"$in": [reg_id_id, reg_id_en]}})
        await mock_db.workflow_events.delete_one({"_id": ev_id})


@pytest.mark.asyncio
async def test_registrar_bulk_email_and_excel_export_lang_modes(async_client, admin_headers, mock_db):
    ev_id = "ev-xlsx-" + uuid4().hex[:6]
    today = date.today()
    await mock_db.events.insert_one({
        "id": ev_id,
        "slug": ev_id,
        "title": "English Program",
        "title_id": "Program Bahasa Indonesia",
        "status": "published",
        "capacity": 20,
        "start_date": str(today + timedelta(days=5)),
        "form_fields": [
            {"type": "text", "label": "Full name", "label_id": "Nama lengkap", "required": True, "options": []},
        ],
    })
    reg_id = str(uuid4())
    await mock_db.registrations.insert_one({
        "id": reg_id,
        "event_id": ev_id,
        "event_title": "English Program",
        "status": "accepted",
        "email": "pendaftar@example.org",
        "nim": "5024221001",
        "consent_locale": "id",
        "consent_timestamp": datetime.now(timezone.utc).isoformat(),
        "consent_policy_revision": "2026-12-06",
        "consent_revision_verified": True,
        "data": {"f_full-name": "Siti Aminah"},
        "created_at": datetime.now(timezone.utc),
    })

    try:
        bulk_res = await async_client.post(
            "/admin/registrations/bulk-email",
            headers=admin_headers,
            json={
                "event_id": ev_id,
                "status_filter": "accepted",
                "subject": "Info {event}".replace("{event}", "Acara"),
                "body": "Halo {name}, detail acara: {event}",
            },
        )
        assert bulk_res.status_code == 200 and bulk_res.json()["queued"] == 1
        out_mail = await mock_db.outbox.find_one({"registration_id": reg_id})
        assert out_mail is not None and "Program Bahasa Indonesia" in out_mail["html"]

        # Default (lang omitted) keeps legacy header compatibility
        res_default = await async_client.get(f"/admin/registrations/export-excel?event_id={ev_id}", headers=admin_headers)
        assert res_default.status_code == 200
        wb_default = openpyxl.load_workbook(io.BytesIO(res_default.content))
        assert "Audit Consent PDP" in wb_default.sheetnames
        assert wb_default.active.cell(1, 2).value == "Waktu Daftar (WIB)"
        assert wb_default.active.cell(2, 3).value == "accepted"

        # lang=id produces uniform Indonesian headers, statuses, and audit sheet title
        res_id = await async_client.get(f"/admin/registrations/export-excel?event_id={ev_id}&lang=id", headers=admin_headers)
        assert res_id.status_code == 200
        wb_id = openpyxl.load_workbook(io.BytesIO(res_id.content))
        assert "Audit Persetujuan PDP" in wb_id.sheetnames
        assert wb_id.active.cell(1, 6).value == "Nama lengkap"
        assert wb_id.active.cell(2, 3).value == "Diterima"

        # lang=en produces uniform English headers, statuses, and audit sheet title
        res_en = await async_client.get(f"/admin/registrations/export-excel?event_id={ev_id}&lang=en", headers=admin_headers)
        assert res_en.status_code == 200
        wb_en = openpyxl.load_workbook(io.BytesIO(res_en.content))
        assert "PDP Consent Audit" in wb_en.sheetnames
        assert wb_en.active.cell(1, 2).value == "Registered At (WIB)"
        assert wb_en.active.cell(1, 6).value == "Full name"
        assert wb_en.active.cell(2, 3).value == "Accepted"
    finally:
        await mock_db.events.delete_one({"id": ev_id})
        await mock_db.registrations.delete_many({"event_id": ev_id})
        await mock_db.outbox.delete_many({"registration_id": reg_id})


def test_seed_data_and_equipment_have_bilingual_parity():
    import seed
    from data.equipment_inventory import CABINET_EQUIPMENT_SPECS

    for spec in CABINET_EQUIPMENT_SPECS:
        assert spec.get("location_id"), f"Missing location_id on cabinet item {spec['name']}"
        assert spec.get("specs_id"), f"Missing specs_id on cabinet item {spec['name']}"

    for proj in seed.AFFANDI_PROJECTS:
        assert proj.title_id and proj.description_id
        assert proj.title != proj.title_id

    for items in seed.LECTURER_PROJECTS.values():
        for proj in items:
            assert proj.title_id and proj.description_id
            assert proj.title != proj.title_id

    for title_en, title_id, _cat, desc_en, desc_id in seed.ASSISTANT_ACTIVITIES:
        assert title_en and title_id and desc_en and desc_id


@pytest.mark.asyncio
async def test_sync_bilingual_content_dry_run_apply_backup_and_preserves_custom_edits(monkeypatch, tmp_path):
    from mongomock_motor import AsyncMongoMockClient

    import lib.sync_bilingual_content as sync_mod

    isolated_db = AsyncMongoMockClient()[f"test_sync_bilingual_{uuid4().hex[:6]}"]

    async def _noop_invalidate(*_args, **_kwargs):
        return None

    monkeypatch.setattr(sync_mod, "invalidate_public_cache", _noop_invalidate)

    await isolated_db.settings.insert_one({"id": "settings", "seo": {"title_template": "{title} — TNL"}})
    await isolated_db.members.insert_many([
        {"id": "m1", "name": "Dhika Wahyu Arfian Putra", "position_label": "Laboratory Coordinator", "division": "BPH"},
        # Custom admin edit must NOT be overwritten
        {"id": "m2", "name": "Sri Rahayu, S.T., M.Kom.", "position_label": "Lecturer Researcher", "position_label_id": "Dosen Spesialis Jaringan", "division": "Research"},
    ])
    ev_with_regs_id = "ev-has-regs"
    await isolated_db.events.insert_one({
        "id": ev_with_regs_id,
        "slug": "open-house-tnl",
        "title": "Open House Laboratorium TNL 2026",
        "location": "Ruang B-301, Gedung B, Departemen Teknik Elektro, ITS Surabaya",
        "form_fields": [
            {"type": "text", "label": "Nama Lengkap", "required": True, "options": []},
        ],
    })
    await isolated_db.registrations.insert_one({"id": "r1", "event_id": ev_with_regs_id, "data": {"f_nama-lengkap": "Andi"}})
    await isolated_db.activities.insert_one({"id": "a1", "title": "Bukber TNL", "title_id": "", "description": "", "description_id": ""})
    await isolated_db.practicum.insert_one({
        "id": "p1",
        "code": "TNL-01",
        "resources": [{"title": "Modul 01: Old", "file_url": "/api/media-files/academic/modul-01-fundamentals.pdf"}],
    })
    await isolated_db.equipment.insert_one({
        "id": "b301-cab-01",
        "name": "ZTE Indoor Access Point",
        "location": "Ruang B-301 · Lemari 1",
    })

    dry = await sync_mod.sync_bilingual_content(isolated_db, apply=False, backup_dir=tmp_path)
    assert dry["applied"] is False
    assert dry["backup"] is None
    assert dry["collections"]["settings"]["matched"] == 1
    assert dry["collections"]["equipment"]["matched"] == 1

    applied = await sync_mod.sync_bilingual_content(isolated_db, apply=True, backup_dir=tmp_path)
    assert applied["applied"] is True
    assert applied["backup"] is not None
    backup_data = json.loads(open(applied["backup"], encoding="utf-8").read())
    assert "settings" in backup_data

    # Custom edit preserved while missing fields populated
    m1 = await isolated_db.members.find_one({"id": "m1"})
    m2 = await isolated_db.members.find_one({"id": "m2"})
    assert m1["position_label_id"] == "Koordinator Laboratorium"
    assert m2["position_label_id"] == "Dosen Spesialis Jaringan"

    # Event with existing registrations adds label_id WITHOUT renaming form_fields[0].label (preserving key)
    ev = await isolated_db.events.find_one({"id": ev_with_regs_id})
    assert ev["title"] == "TNL Laboratory Open House 2026"
    assert ev["title_id"] == "Open House Laboratorium Jaringan Telekomunikasi"
    assert ev["form_fields"][0]["label"] == "Nama Lengkap"
    assert ev["form_fields"][0]["label_id"] == "Nama Lengkap"

    # Activity upgraded + Practicum + Equipment enriched
    act = await isolated_db.activities.find_one({"id": "a1"})
    assert act["title"] == "TNL Ramadan Iftar Gathering"
    assert act["title_id"] == "Bukber TNL"

    prac = await isolated_db.practicum.find_one({"id": "p1"})
    assert prac["semester_id"] == "Semester Ganjil"
    assert prac["resources"][0]["title_id"] == "Modul 01: Panduan Pengalamatan IPv4 & Subnetting (PDF)"

    eq = await isolated_db.equipment.find_one({"id": "b301-cab-01"})
    assert eq["location_id"] == "Ruang B-301 · Lemari 1"

    # Idempotent on second run
    second = await sync_mod.sync_bilingual_content(isolated_db, apply=True, backup_dir=tmp_path)
    assert all(v["updated"] == 0 for v in second["collections"].values())
