"""Database-backed exports preserve protected proof links and registration codes."""
import csv
import io
from datetime import datetime, timezone
from uuid import uuid4

import openpyxl
import pytest


@pytest.mark.asyncio
@pytest.mark.parametrize("endpoint", ["export", "export-excel"])
async def test_exports_preserve_signed_proof_links_and_certificate_codes(
        async_client, mock_db, admin_cookies, endpoint):
    event_id = "export-" + uuid4().hex
    proof_url = "https://labtnl.site/api/media-files/uploads/export-proof.png?sig=test-signature"
    await mock_db.registrations.insert_one({
        "id": str(uuid4()), "event_id": event_id, "event_title": "Export regression",
        "email": "export@example.org", "nim": "5024211001", "status": "accepted",
        "certificate_code": "PRESERVE-CODE", "created_at": datetime.now(timezone.utc),
        "data": {"f_proof": {"name": "proof.png", "absolute_url": proof_url,
                              "url": "/api/media-files/uploads/export-proof.png?sig=test-signature"}},
    })
    try:
        response = await async_client.get(
            f"/admin/registrations/{endpoint}?event_id={event_id}", cookies=admin_cookies)
        assert response.status_code == 200
        if endpoint == "export":
            rows = list(csv.reader(io.StringIO(response.text)))
            assert len(rows) == 2
            assert proof_url in rows[1]
            assert "PRESERVE-CODE" in rows[1]
        else:
            workbook = openpyxl.load_workbook(io.BytesIO(response.content))
            ws = workbook.active
            rows = list(ws.values)
            assert len(rows) == 2
            assert "PRESERVE-CODE" in rows[1]
            assert "proof.png" in rows[1]
            links = [cell.hyperlink.target for cell in ws[2] if cell.hyperlink is not None]
            assert proof_url in links
        saved = await mock_db.registrations.find_one({"event_id": event_id})
        assert saved["certificate_code"] == "PRESERVE-CODE"
        assert saved["data"]["f_proof"]["absolute_url"] == proof_url
    finally:
        await mock_db.registrations.delete_many({"event_id": event_id})


@pytest.mark.asyncio
async def test_excel_export_deduplicates_columns_splits_events_and_formats_wib(
        async_client, mock_db, admin_cookies):
    ev_a = "ev-a-" + uuid4().hex[:6]
    ev_b = "ev-b-" + uuid4().hex[:6]
    title_a = f"Open House {ev_a[-4:]}"
    title_b = f"PKM Project {ev_b[-4:]}"
    await mock_db.events.insert_many([
        {
            "id": ev_a, "slug": "open-house-2026", "title": title_a,
            "form_fields": [
                {"type": "text", "label": "Nama Lengkap"},
                {"type": "nim", "label": "NRP (Nomor Registrasi Pokok)"},
                {"type": "select", "label": "Angkatan"},
                {"type": "file", "label": "Bukti Follow Instagram @tnlab_its"},
            ],
        },
        {
            "id": ev_b, "slug": "tnl-pkm-2027", "title": title_b,
            "form_fields": [
                {"type": "nim", "label": "NRP"},
                {"type": "text", "label": "FULL NAME"},
                {"type": "textarea", "label": "Describe your PKM idea"},
            ],
        },
    ])
    utc_time = datetime(2026, 12, 5, 16, 30, 0, tzinfo=timezone.utc)
    proof_url = "https://labtnl.site/api/media-files/uploads/ig.png?sig=abc"
    await mock_db.registrations.insert_many([
        {
            "id": str(uuid4()), "event_id": ev_a, "event_title": title_a,
            "email": "oh@its.ac.id", "nim": "5024211001", "status": "accepted",
            "certificate_code": "OH-CERT-1", "created_at": utc_time,
            "data": {
                "f_nama-lengkap": "Budi Santoso",
                "f_nrp-nomor-registrasi-pokok": "5024211001",
                "f_angkatan": "2024",
                "f_bukti-follow-instagram-tnlab-its": {"name": "ig.png", "absolute_url": proof_url, "url": "/api/media-files/uploads/ig.png?sig=abc"},
            },
        },
        {
            "id": str(uuid4()), "event_id": ev_b, "event_title": title_b,
            "email": "", "nim": "5048251027", "status": "accepted",
            "certificate_code": "", "created_at": utc_time,
            "data": {
                "f_nrp": "5048251027",
                "f_full-name": "Saffana",
                "f_describe-your-pkm-idea": "IoT monitoring system",
            },
        },
    ])

    try:
        # Filtered single-event export for PKM: drops empty Email/Certificate Code, duplicate NRP, Event, and consent columns on sheet 1
        pkm_res = await async_client.get(f"/admin/registrations/export-excel?event_id={ev_b}", cookies=admin_cookies)
        assert pkm_res.status_code == 200
        assert "pendaftaran-tnl-pkm-2027-" in pkm_res.headers.get("content-disposition", "")
        assert "no-store" in pkm_res.headers.get("cache-control", "")
        wb_pkm = openpyxl.load_workbook(io.BytesIO(pkm_res.content))
        assert wb_pkm.sheetnames == [title_b, "Audit Consent PDP"]
        ws_pkm = wb_pkm[title_b]
        pkm_headers = [c.value for c in ws_pkm[1]]
        assert pkm_headers == ["No", "Waktu Daftar (WIB)", "Status", "NRP / NIM", "FULL NAME", "Describe your PKM idea"]
        assert ws_pkm.cell(2, 2).value == "2026-12-05 23:30:00"
        assert ws_pkm.cell(2, 4).number_format == "@"
        assert ws_pkm.freeze_panes == "A2"
        assert ws_pkm.auto_filter.ref == "A1:F2"

        # Unfiltered export splits events into separate worksheets with no cross-event column leakage
        all_res = await async_client.get("/admin/registrations/export-excel", cookies=admin_cookies)
        assert all_res.status_code == 200
        wb_all = openpyxl.load_workbook(io.BytesIO(all_res.content))
        assert title_a in wb_all.sheetnames
        assert title_b in wb_all.sheetnames
        assert "Audit Consent PDP" in wb_all.sheetnames
        oh_headers = [c.value for c in wb_all[title_a][1]]
        assert "Bukti Follow Instagram @tnlab_its" in oh_headers
        assert "Certificate Code" in oh_headers
        assert "NRP (Nomor Registrasi Pokok)" not in oh_headers
        assert "Describe your PKM idea" not in oh_headers
    finally:
        await mock_db.registrations.delete_many({"event_id": {"$in": [ev_a, ev_b]}})
        await mock_db.events.delete_many({"id": {"$in": [ev_a, ev_b]}})
