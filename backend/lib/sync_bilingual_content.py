"""Guarded bilingual content backfill CLI for existing MongoDB deployments.

Dry-run by default. When `--apply` is passed, writes a 0600 JSON preimage backup
before filling missing/unlocalized EN/ID fields from `seed` and `equipment_inventory`.
Never overwrites non-empty custom admin edits or alters `form_fields.label` on
events that already have submitted registrations.
"""

from __future__ import annotations

import argparse
import asyncio
import copy
import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env"))

from data.equipment_inventory import CABINET_EQUIPMENT_SPECS  # noqa: E402
from lib.cache import close_public_cache, invalidate_public_cache  # noqa: E402
from lib.db import db  # noqa: E402
import seed  # noqa: E402


def _write_private_json(path: Path, payload: Any) -> None:
    os.makedirs(path.parent, mode=0o700, exist_ok=True)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        fh.write(json.dumps(payload, indent=2, ensure_ascii=False, default=str))


def _default_backup_dir() -> Path:
    prod = Path("/var/backups/tnl")
    if prod.exists() and os.access(prod, os.W_OK):
        return prod
    return Path(tempfile.gettempdir()) / "tnl-bilingual-backups"


def _is_blank(value: Any) -> bool:
    if value is None:
        return True
    if isinstance(value, str):
        return not value.strip()
    if isinstance(value, (list, dict)):
        return len(value) == 0
    return False


def _set_if_blank(patch: dict[str, Any], doc: dict[str, Any], field: str, target_val: Any) -> None:
    if target_val not in (None, "") and _is_blank(doc.get(field)):
        patch[field] = target_val


def _norm(value: Any) -> str:
    return str(value or "").strip().lower()


def _build_seed_lookups() -> dict[str, Any]:
    member_by_name: dict[str, dict[str, Any]] = {}
    member_by_name[_norm("Dr. Ir. Achmad Affandi, DEA.")] = {
        "position_label": "Head of Laboratory",
        "position_label_id": "Kepala Laboratorium",
        "quote_id": seed.HEAD_QUOTE_ID,
        "projects": [p.model_dump() for p in seed.AFFANDI_PROJECTS],
    }
    for full_name, _email, pos_en, pos_id, _exp, _photo in seed.LECTURERS:
        member_by_name[_norm(full_name)] = {
            "position_label": pos_en,
            "position_label_id": pos_id,
            "bio_id": (
                "Dosen dan peneliti Laboratorium Jaringan Telekomunikasi, Departemen Teknik Elektro, "
                "Institut Teknologi Sepuluh Nopember."
            ),
            "projects": [p.model_dump() for p in seed.LECTURER_PROJECTS.get(full_name, [])],
        }

    div_id_map = {
        "BPH": "BPH",
        "Academic": "Divisi Akademik",
        "Research": "Divisi Riset",
        "Social": "Divisi Sosial",
        "Internal": "Divisi Internal",
        "External": "Divisi Eksternal",
        "Coordinator": "Koordinator",
        "Academics": "Akademik",
        "Event": "Acara",
        "Media": "Media",
    }
    pos_id_map = {
        "Laboratory Coordinator": "Koordinator Laboratorium",
        "Vice Coordinator": "Wakil Koordinator",
        "Secretary & Treasurer": "Sekretaris & Bendahara",
        "Head of Academic": "Kepala Divisi Akademik",
        "Expert Staff of Academic": "Staf Ahli Divisi Akademik",
        "Head of Research": "Kepala Divisi Riset",
        "Expert Staff of Research": "Staf Ahli Divisi Riset",
        "Head of Social": "Kepala Divisi Sosial",
        "Expert Staff of Social": "Staf Ahli Divisi Sosial",
        "Head of Internal": "Kepala Divisi Internal",
        "Expert Staff of Internal": "Staf Ahli Divisi Internal",
        "Head of External": "Kepala Divisi Eksternal",
        "Expert Staff of External": "Staf Ahli Divisi Eksternal",
        "Staff": "Staf",
        "Coordinator — Lead": "Koordinator — Ketua",
        "Coordinator — Vice": "Koordinator — Wakil",
        "Secretary": "Sekretaris",
        "Treasurer": "Bendahara",
        "Academics — Lead": "Akademik — Ketua",
        "Academics — Vice": "Akademik — Wakil",
        "Event — Lead": "Acara — Ketua",
        "Event — Vice": "Acara — Wakil",
        "Media — Lead": "Media — Ketua",
        "Research — Lead": "Riset — Ketua",
    }
    for name, _nrp, _batch, _photo, _pos, label, division, _email, _ig in seed.ACTIVE_ASSISTANTS_2026:
        div_id = div_id_map.get(division, division)
        label_id = pos_id_map.get(label, label)
        member_by_name[_norm(name)] = {
            "position_label": label,
            "position_label_id": label_id,
            "division_id": div_id,
            "bio_id": f"{label_id} ({div_id}) tim asisten Laboratorium Jaringan Telekomunikasi.",
        }
    for name, _photo, _pos, label, division in seed.ALUMNI_ASSISTANTS_2022:
        div_id = div_id_map.get(division, division)
        label_id = pos_id_map.get(label, label)
        member_by_name[_norm(name)] = {
            "position_label": label,
            "position_label_id": label_id,
            "division_id": div_id,
            "bio_id": f"{label_id} ({div_id}) Laboratorium Jaringan Telekomunikasi (Angkatan 2022).",
        }

    activities_by_key: dict[str, dict[str, str]] = {}
    for title_en, title_id, _cat, desc_en, desc_id in seed.ASSISTANT_ACTIVITIES:
        entry = {"title": title_en, "title_id": title_id, "description": desc_en, "description_id": desc_id}
        activities_by_key[_norm(title_en)] = entry
        activities_by_key[_norm(title_id)] = entry

    practicum_by_code = {
        "TNL-01": {
            "name_id": "Dasar Jaringan",
            "semester_id": "Semester Ganjil",
            "resources": {
                "modul-01-fundamentals.pdf": ("Module 01: IPv4 Addressing & Subnetting Guide (PDF)", "Modul 01: Panduan Pengalamatan IPv4 & Subnetting (PDF)"),
                "lab-01-topology.pkt": ("Topology Lab 01: Subnetting Lab (PKT)", "Topologi Lab 01: Simulasi Subnetting (PKT)"),
            },
        },
        "TNL-02": {
            "name_id": "Switching dan VLAN",
            "semester_id": "Semester Ganjil",
            "resources": {
                "modul-02-switching.pdf": ("Module 02: Switch Configuration & 802.1Q Trunking (PDF)", "Modul 02: Konfigurasi Switch & Trunking 802.1Q (PDF)"),
                "switch-vlan-config.txt": ("Switch CLI Configuration Script (TXT)", "Skrip Konfigurasi CLI Switch (TXT)"),
            },
        },
        "TNL-03": {
            "name_id": "Routing",
            "semester_id": "Semester Ganjil",
            "resources": {
                "modul-03-routing.pdf": ("Module 03: OSPF & BGP Dynamic Routing Laboratory (PDF)", "Modul 03: Praktikum Routing Dinamis OSPF & BGP (PDF)"),
                "lab-03-ospf.pkt": ("Dynamic Routing Packet Tracer Simulation (PKT)", "Simulasi Packet Tracer Routing Dinamis (PKT)"),
            },
        },
        "TNL-04": {
            "name_id": "Layanan Jaringan",
            "semester_id": "Semester Ganjil",
            "resources": {
                "modul-04-services.pdf": ("Module 04: DNS, DHCP & NAT Enterprise Deployment (PDF)", "Modul 04: Implementasi DNS, DHCP & NAT Skala Enterprise (PDF)"),
                "services-setup.py": ("Automated DNS/DHCP Provisioning Script (PY)", "Skrip Otomasi Provisioning DNS/DHCP (PY)"),
            },
        },
        "TNL-05": {
            "name_id": "Pengukuran Jaringan",
            "semester_id": "Semester Ganjil",
            "resources": {
                "modul-05-measurement.pdf": ("Module 05: QoS Benchmarking with iperf3 & Wireshark (PDF)", "Modul 05: Uji Performa QoS dengan iperf3 & Wireshark (PDF)"),
                "measure-analyze.py": ("QoS Automated Log Analysis Script (PY)", "Skrip Analisis Log QoS Otomatis (PY)"),
            },
        },
    }

    flagship_equipment_by_serial = {
        "TNL-SRV-2024-001/003": ("Room B-301 (Server Rack 1)", "Ruang B-301 (Rak Server 1)", "Ruang B-301 (Server Rack 1)"),
        "TNL-SDR-2023-014/015": ("Room B-301 (SDR Research Bench)", "Ruang B-301 (Meja Riset SDR)", "Ruang B-301 (Meja Riset SDR)"),
        "TNL-NET-2022-088": ("Room B-301 (Network Rack 2)", "Ruang B-301 (Rak Jaringan 2)", "Ruang B-301 (Network Rack 2)"),
        "TNL-OPT-2021-003": ("Room B-301 (Optical Instrument Cabinet)", "Ruang B-301 (Lemari Instrumen Optik)", "Ruang B-301 (Lemari Instrumen Optik)"),
        "TNL-TST-2020-045": ("Room B-301 (RF Measurement Station)", "Ruang B-301 (Stasiun Pengukuran RF)", "Ruang B-301 (Stasiun Pengukuran RF)"),
    }

    cabinet_by_id = {f"b301-cab-{idx + 1:02d}": spec for idx, spec in enumerate(CABINET_EQUIPMENT_SPECS)}
    cabinet_by_name = {(_norm(spec["name"]), _norm(spec["location"])): spec for spec in CABINET_EQUIPMENT_SPECS}

    event_field_pairs = {
        _norm("Full name"): ("Full name", "Nama lengkap", None),
        _norm("Email"): ("Email", "Email", None),
        _norm("WhatsApp"): ("WhatsApp", "Nomor WhatsApp", None),
        _norm("NRP / NIM"): ("NRP / NIM", "NRP / NIM", None),
        _norm("Department"): ("Department", "Departemen", ["Teknik Elektro", "Teknik Komputer", "Teknik Informatika", "Lainnya"]),
        _norm("Please state your department"): ("Please state your department", "Sebutkan departemen Anda", None),
        _norm("Experience level"): ("Experience level", "Tingkat pengalaman", ["Belum berpengalaman", "Dasar perkuliahan", "Sudah berpengalaman praktik"]),
        _norm("What do you hope to learn?"): ("What do you hope to learn?", "Apa yang ingin Anda pelajari?", None),
        _norm("Preferred division"): ("Preferred division", "Divisi pilihan", ["BPH", "Akademik", "Riset", "Sosial", "Internal", "Eksternal"]),
        _norm("Why do you want to join the laboratory?"): ("Why do you want to join the laboratory?", "Mengapa Anda tertarik bergabung dengan laboratorium?", None),
        _norm("Curriculum vitae (PDF)"): ("Curriculum vitae (PDF)", "Daftar Riwayat Hidup / CV (PDF)", None),
        _norm("Nama Lengkap"): ("Full name", "Nama Lengkap", None),
        _norm("NRP (Nomor Registrasi Pokok)"): ("NRP (Student ID)", "NRP (Nomor Registrasi Pokok)", None),
        _norm("NRP (Student ID)"): ("NRP (Student ID)", "NRP (Nomor Registrasi Pokok)", None),
        _norm("Angkatan"): ("Batch", "Angkatan", None),
        _norm("Batch"): ("Batch", "Angkatan", None),
        _norm("Mengapa kamu tertarik untuk ikut Open House TNL?"): ("Why are you interested in joining the TNL Open House?", "Mengapa kamu tertarik untuk ikut Open House TNL?", None),
        _norm("Why are you interested in joining the TNL Open House?"): ("Why are you interested in joining the TNL Open House?", "Mengapa kamu tertarik untuk ikut Open House TNL?", None),
        _norm("Bukti Follow Instagram @tnlab_its"): ("Proof of following @tnlab_its on Instagram", "Bukti Follow Instagram @tnlab_its", None),
        _norm("Proof of following @tnlab_its on Instagram"): ("Proof of following @tnlab_its on Instagram", "Bukti Follow Instagram @tnlab_its", None),
    }

    open_house_modules = {
        _norm("Tur Laboratorium B-301"): (
            "Room B-301 Laboratory Tour",
            "Tur Laboratorium B-301",
            "Live MikroTik routing & network firewall demonstration, plus a guided tour of Room B-301 facilities.",
            "Demo konfigurasi MikroTik dan keamanan firewall jaringan, serta tur langsung fasilitas Ruang B-301.",
        ),
        _norm("Sesi Pengenalan Divisi & Praktikum"): (
            "Division & Practicum Overview",
            "Sesi Pengenalan Divisi & Praktikum",
            "Overview of undergraduate practicum syllabus and laboratory assistant divisions.",
            "Paparan silabus praktikum jaringan dan divisi asisten lab.",
        ),
        _norm("Sharing Session & Q&A Asisten"): (
            "Assistant Sharing Session & Q&A",
            "Sharing Session & Tanya Jawab Asisten",
            "Q&A on telecommunication engineering career paths and assistant recruitment.",
            "Tanya jawab persiapan karir jaringan telekomunikasi dan rekrutmen asisten.",
        ),
    }

    return {
        "member_by_name": member_by_name,
        "activities_by_key": activities_by_key,
        "practicum_by_code": practicum_by_code,
        "flagship_equipment_by_serial": flagship_equipment_by_serial,
        "cabinet_by_id": cabinet_by_id,
        "cabinet_by_name": cabinet_by_name,
        "event_field_pairs": event_field_pairs,
        "open_house_modules": open_house_modules,
    }


async def sync_bilingual_content(
    database,
    *,
    apply: bool = False,
    backup_dir: Path | None = None,
) -> dict[str, Any]:
    lookups = _build_seed_lookups()
    planned: dict[str, list[tuple[dict[str, Any], dict[str, Any]]]] = {
        "settings": [],
        "members": [],
        "events": [],
        "activities": [],
        "practicum": [],
        "projects": [],
        "equipment": [],
    }
    scanned: dict[str, int] = {k: 0 for k in planned}

    # 1. Settings SEO *_id
    settings_doc = await database.settings.find_one({"id": "settings"})
    if settings_doc:
        scanned["settings"] = 1
        seo = settings_doc.get("seo") if isinstance(settings_doc.get("seo"), dict) else {}
        patch: dict[str, Any] = {}
        if _is_blank(seo.get("title_template_id")):
            patch["seo.title_template_id"] = "{title} — Laboratorium Jaringan Telekomunikasi ITS"
        if _is_blank(seo.get("default_description_id")):
            patch["seo.default_description_id"] = (
                "Laboratorium Jaringan Telekomunikasi (TNL), Departemen Teknik Elektro, "
                "Institut Teknologi Sepuluh Nopember — Ruang B-301, Surabaya."
            )
        if patch:
            planned["settings"].append((settings_doc, patch))

    # 2. Members
    async for doc in database.members.find({}):
        scanned["members"] += 1
        ref = lookups["member_by_name"].get(_norm(doc.get("name")))
        if not ref:
            continue
        patch = {}
        for field in ("position_label_id", "division_id", "bio_id", "quote_id"):
            if field in ref:
                _set_if_blank(patch, doc, field, ref[field])
        old_bio = str(doc.get("bio") or "")
        # Refresh older mixed EN+ID assistant bios created before division_id existed
        if "division_id" in ref and ref.get("bio_id") and (
            _is_blank(doc.get("bio_id")) or doc.get("bio_id") == old_bio
        ):
            patch["bio_id"] = ref["bio_id"]

        seed_projects = ref.get("projects") or []
        curr_projects = doc.get("projects")
        if seed_projects and isinstance(curr_projects, list) and curr_projects:
            by_title_id = {_norm(p.get("title_id")): p for p in seed_projects}
            by_title_en = {_norm(p.get("title")): p for p in seed_projects}
            new_projects = copy.deepcopy(curr_projects)
            proj_changed = False
            for proj in new_projects:
                if not isinstance(proj, dict):
                    continue
                curr_title = _norm(proj.get("title"))
                matched = by_title_en.get(curr_title) or by_title_id.get(curr_title)
                if not matched:
                    continue
                if _is_blank(proj.get("title_id")):
                    proj["title_id"] = matched["title_id"]
                    proj_changed = True
                if _is_blank(proj.get("description_id")):
                    proj["description_id"] = matched["description_id"]
                    proj_changed = True
                # If title was originally stored as Indonesian twin, lift to EN while keeping Indonesian in title_id
                if curr_title == _norm(matched["title_id"]):
                    proj["title"] = matched["title"]
                    proj_changed = True
                if _norm(proj.get("description")) == _norm(matched["description_id"]):
                    proj["description"] = matched["description"]
                    proj_changed = True
            if proj_changed:
                patch["projects"] = new_projects

        if patch:
            planned["members"].append((doc, patch))

    # 3. Events
    async for doc in database.events.find({}):
        scanned["events"] += 1
        patch = {}
        slug = str(doc.get("slug") or "")
        if slug == "open-house-tnl":
            if doc.get("title") == "Open House Laboratorium TNL 2026":
                patch["title"] = "TNL Laboratory Open House 2026"
            _set_if_blank(patch, doc, "title_id", "Open House Laboratorium Jaringan Telekomunikasi")
            if doc.get("location") == "Ruang B-301, Gedung B, Departemen Teknik Elektro, ITS Surabaya":
                patch["location"] = "Room B-301, Building B, Department of Electrical Engineering, ITS"
            _set_if_blank(patch, doc, "location_id", "Ruang B-301, Gedung B, Departemen Teknik Elektro, ITS Surabaya")
            if isinstance(doc.get("contacts"), list) and len(doc["contacts"]) == 1:
                contact = copy.deepcopy(doc["contacts"][0])
                if contact.get("name") == "Panitia Open House TNL":
                    contact["name"] = "TNL Open House Committee"
                    patch["contacts"] = [contact]
            if isinstance(doc.get("modules"), list):
                new_mods = copy.deepcopy(doc["modules"])
                mods_changed = False
                for mod in new_mods:
                    if not isinstance(mod, dict):
                        continue
                    pair = lookups["open_house_modules"].get(_norm(mod.get("title")))
                    if not pair:
                        continue
                    en_t, id_t, en_d, id_d = pair
                    if _is_blank(mod.get("title_id")):
                        mod["title_id"] = id_t
                        mods_changed = True
                    if _norm(mod.get("title")) == _norm(id_t):
                        mod["title"] = en_t
                        mods_changed = True
                    if _is_blank(mod.get("detail_id")):
                        mod["detail_id"] = id_d
                        mods_changed = True
                    if _norm(mod.get("detail")) == _norm(id_d):
                        mod["detail"] = en_d
                        mods_changed = True
                if mods_changed:
                    patch["modules"] = new_mods

        if isinstance(doc.get("form_fields"), list):
            reg_count = await database.registrations.count_documents({"event_id": doc.get("id")})
            new_fields = copy.deepcopy(doc["form_fields"])
            fields_changed = False
            for f in new_fields:
                if not isinstance(f, dict):
                    continue
                pair = lookups["event_field_pairs"].get(_norm(f.get("label")))
                if not pair:
                    continue
                en_lbl, id_lbl, opts_id = pair
                if _is_blank(f.get("label_id")):
                    f["label_id"] = id_lbl
                    fields_changed = True
                if opts_id and _is_blank(f.get("options_id")):
                    f["options_id"] = opts_id
                    fields_changed = True
                # Only update primary label key when ZERO registrations exist for this event
                if reg_count == 0 and _norm(f.get("label")) == _norm(id_lbl) and en_lbl != id_lbl:
                    f["label"] = en_lbl
                    fields_changed = True
            if fields_changed:
                patch["form_fields"] = new_fields

        if patch:
            planned["events"].append((doc, patch))

    # 4. Activities
    async for doc in database.activities.find({}):
        scanned["activities"] += 1
        ref = lookups["activities_by_key"].get(_norm(doc.get("title"))) or lookups["activities_by_key"].get(_norm(doc.get("title_id")))
        if not ref:
            continue
        patch = {}
        _set_if_blank(patch, doc, "title_id", ref["title_id"])
        _set_if_blank(patch, doc, "description_id", ref["description_id"])
        if _norm(doc.get("title")) == _norm(ref["title_id"]) and ref["title"] != ref["title_id"]:
            patch["title"] = ref["title"]
        if patch:
            planned["activities"].append((doc, patch))

    # 5. Practicum
    async for doc in database.practicum.find({}):
        scanned["practicum"] += 1
        ref = lookups["practicum_by_code"].get(str(doc.get("code") or ""))
        if not ref:
            continue
        patch = {}
        _set_if_blank(patch, doc, "name_id", ref["name_id"])
        _set_if_blank(patch, doc, "semester_id", ref["semester_id"])
        if isinstance(doc.get("resources"), list):
            new_res = copy.deepcopy(doc["resources"])
            res_changed = False
            for r in new_res:
                if not isinstance(r, dict):
                    continue
                url = str(r.get("file_url") or "")
                fname = url.rsplit("/", 1)[-1]
                pair = ref["resources"].get(fname)
                if not pair:
                    continue
                en_t, id_t = pair
                if _is_blank(r.get("title_id")):
                    r["title_id"] = id_t
                    res_changed = True
                if str(r.get("title") or "").startswith("Modul ") and not str(r.get("title") or "").startswith("Module "):
                    r["title"] = en_t
                    res_changed = True
            if res_changed:
                patch["resources"] = new_res
        if patch:
            planned["practicum"].append((doc, patch))

    # 6. Projects
    cluster_focus_map = {
        "Network Engineering & Cloud Native": "Rekayasa Jaringan & Cloud Native",
        "Internet of Things & Industrial Telemetry": "Internet of Things & Telemetri Industri",
        "Wireless Communication & 5G/6G Testbeds": "Komunikasi Nirkabel & Testbed 5G/6G",
    }
    async for doc in database.projects.find({}):
        scanned["projects"] += 1
        patch = {}
        kind = doc.get("kind")
        if kind == "social":
            if _norm(doc.get("background")) in ("", "outreach initiative supported by its department of electrical engineering."):
                _set_if_blank(patch, doc, "background_id", "Inisiatif pengabdian masyarakat didukung oleh Departemen Teknik Elektro ITS.")
            if _norm(doc.get("location")) in ("", "pasuruan, east java"):
                _set_if_blank(patch, doc, "location_id", "Pasuruan, Jawa Timur")
                if _is_blank(doc.get("location")):
                    patch["location"] = "Pasuruan, East Java"
        elif kind == "rd":
            if doc.get("is_testbed"):
                if _norm(doc.get("background")) in ("", "high-performance laboratory testbed infrastructure in room b-301."):
                    _set_if_blank(patch, doc, "background_id", "Infrastruktur testbed laboratorium berkinerja tinggi di Ruang B-301.")
                if doc.get("location") == "Ruang B-301":
                    patch["location"] = "Room B-301"
                    _set_if_blank(patch, doc, "location_id", "Ruang B-301")
                elif _norm(doc.get("location")) in ("", "room b-301"):
                    _set_if_blank(patch, doc, "location_id", "Ruang B-301")
            else:
                if _norm(doc.get("background")) == "active laboratory research group under the department of electrical engineering, its.":
                    _set_if_blank(patch, doc, "background_id", "Kelompok riset laboratorium aktif di bawah Departemen Teknik Elektro, ITS.")
                focus_id = cluster_focus_map.get(str(doc.get("focus") or doc.get("cluster") or "").strip())
                if focus_id:
                    _set_if_blank(patch, doc, "focus_id", focus_id)
        if patch:
            planned["projects"].append((doc, patch))

    # 7. Equipment
    async for doc in database.equipment.find({}):
        scanned["equipment"] += 1
        patch = {}
        serial = str(doc.get("serial_number") or "")
        if serial in lookups["flagship_equipment_by_serial"]:
            loc_en, loc_id, old_loc = lookups["flagship_equipment_by_serial"][serial]
            if doc.get("location") == old_loc and _is_blank(doc.get("location_id")):
                patch["location"] = loc_en
                patch["location_id"] = loc_id
            else:
                _set_if_blank(patch, doc, "location_id", loc_id)
        else:
            spec = lookups["cabinet_by_id"].get(str(doc.get("id") or "")) or lookups["cabinet_by_name"].get(
                (_norm(doc.get("name")), _norm(doc.get("location")))
            )
            if spec:
                for field in ("name_id", "category_id", "specs_id", "location_id"):
                    _set_if_blank(patch, doc, field, spec.get(field))
        if patch:
            planned["equipment"].append((doc, patch))

    summary: dict[str, dict[str, int]] = {
        col: {"scanned": scanned[col], "matched": len(planned[col]), "updated": 0}
        for col in planned
    }

    if not apply:
        return {"collections": summary, "applied": False, "backup": None}

    has_changes = any(items for items in planned.values())
    backup_path = None
    if has_changes:
        dest_dir = Path(backup_dir) if backup_dir else _default_backup_dir()
        dest_dir.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        backup_path = dest_dir / f"bilingual-sync-{stamp}.json"
        preimage: dict[str, list[dict[str, Any]]] = {}
        for col, items in planned.items():
            if not items:
                continue
            preimage[col] = []
            for doc, patch in items:
                snapshot = {field.split(".", 1)[0]: copy.deepcopy(doc.get(field.split(".", 1)[0])) for field in patch}
                snapshot["_match"] = {"id": doc.get("id"), "slug": doc.get("slug"), "name": doc.get("name")}
                preimage[col].append(snapshot)
        _write_private_json(backup_path, preimage)

        for col, items in planned.items():
            collection = getattr(database, col)
            for doc, patch in items:
                key_filter = {"_id": doc["_id"]} if "_id" in doc else {"id": doc["id"]}
                res = await collection.update_one(key_filter, {"$set": patch})
                summary[col]["updated"] += int(getattr(res, "modified_count", 0))

        updated_cols = {col for col, counts in summary.items() if counts["updated"] > 0}
        if updated_cols:
            ns_map = {
                "settings": ("settings",),
                "members": ("members", "stats", "publications"),
                "events": ("events",),
                "activities": ("activities",),
                "practicum": ("practicum",),
                "projects": ("projects", "stats"),
                "equipment": ("equipment",),
            }
            namespaces = [ns for col in updated_cols for ns in ns_map.get(col, (col,))]
            await invalidate_public_cache(*dict.fromkeys(namespaces))

    return {"collections": summary, "applied": True, "backup": str(backup_path) if backup_path else None}


async def _amain() -> None:
    parser = argparse.ArgumentParser(description="Backfill missing bilingual EN/ID fields in MongoDB.")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--dry-run", action="store_true", help="Inspect planned changes without writing (default).")
    group.add_argument("--apply", action="store_true", help="Write 0600 backup and apply non-destructive updates.")
    parser.add_argument("--backup-dir", type=Path, default=None, help="Directory for 0600 preimage backup JSON.")
    args = parser.parse_args()
    try:
        result = await sync_bilingual_content(db, apply=bool(args.apply), backup_dir=args.backup_dir)
        print(json.dumps(result, indent=2))
    finally:
        await close_public_cache()


if __name__ == "__main__":
    asyncio.run(_amain())
