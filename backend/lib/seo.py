"""Pure helpers for safe, deterministic public search metadata."""

import html
import json
import re
from datetime import date, datetime
from html.parser import HTMLParser
from urllib.parse import quote, urlsplit


# Keep public route titles/descriptions aligned with the client shell.
STATIC_META = {
    "/": {
        "id": (
            "Laboratorium Jaringan Telekomunikasi — Institut Teknologi Sepuluh Nopember",
            "Laboratorium Jaringan Telekomunikasi (TNL) Departemen Teknik Elektro FTEIC ITS Surabaya. Riset, praktikum, pelatihan, dan inovasi jaringan modern.",
        ),
        "en": (
            "Telecommunication Network Laboratory — Institut Teknologi Sepuluh Nopember",
            "Telecommunication Network Laboratory (TNL), Department of Electrical Engineering, ITS Surabaya. Research, practicum, and network engineering.",
        ),
    },
    "/member": {
        "id": (
            "Tim & Peneliti — Laboratorium Jaringan Telekomunikasi ITS",
            "Profil dosen pembina, asisten laboratorium, dan alumni Laboratorium Jaringan Telekomunikasi Teknik Elektro ITS Surabaya.",
        ),
        "en": (
            "People & Researchers — Telecommunication Network Laboratory ITS",
            "Faculty advisors, laboratory assistants, and alumni of the Telecommunication Network Laboratory, ITS Surabaya.",
        ),
    },
    "/activity": {
        "id": (
            "Aktivitas & Fasilitas — Laboratorium Jaringan Telekomunikasi ITS",
            "Kegiatan riset, praktikum jaringan telekomunikasi, fasilitas testbed B-301, dan sertifikasi industri di Lab TNL ITS.",
        ),
        "en": (
            "Activities & Facilities — Telecommunication Network Laboratory ITS",
            "Research activities, network engineering practicum, B-301 testbed facilities, and industrial certifications.",
        ),
    },
    "/open-house": {
        "id": (
            "Pendaftaran Open House TNL 2026 — Laboratorium Jaringan Telekomunikasi ITS",
            "Pendaftaran Open House Laboratorium Jaringan Telekomunikasi ITS. Eksplorasi fasilitas testbed, riset telekomunikasi, dan konsultasi asisten lab.",
        ),
        "en": (
            "TNL Open House 2026 Registration — Telecommunication Network Laboratory ITS",
            "Register for TNL Open House 2026. Explore laboratory testbed facilities, research initiatives, and talk with lab assistants.",
        ),
    },
    "/news": {
        "id": (
            "Berita & Pengumuman — Laboratorium Jaringan Telekomunikasi ITS",
            "Kabar terbaru seputar riset, pengumuman praktikum, open recruitment asisten, dan prestasi Lab TNL ITS.",
        ),
        "en": (
            "News & Announcements — Telecommunication Network Laboratory ITS",
            "Latest updates on telecommunications research, practicum schedules, recruitment, and lab achievements.",
        ),
    },
    "/publications": {
        "id": (
            "Publikasi Ilmiah — Laboratorium Jaringan Telekomunikasi ITS",
            "Daftar publikasi jurnal, prosiding konferensi internasional IEEE/Scopus oleh peneliti Lab TNL ITS.",
        ),
        "en": (
            "Scientific Publications — Telecommunication Network Laboratory ITS",
            "Academic journals, IEEE conference proceedings, and research papers from TNL researchers.",
        ),
    },
    "/contact": {
        "id": (
            "Kontak & Lokasi — Laboratorium Jaringan Telekomunikasi ITS",
            "Hubungi Laboratorium Jaringan Telekomunikasi ITS. Ruang B-301 Gedung B Lantai 3 Teknik Elektro ITS Surabaya.",
        ),
        "en": (
            "Contact & Location — Telecommunication Network Laboratory ITS",
            "Contact Telecommunication Network Laboratory ITS. Room B-301, 3rd Floor Electrical Engineering Building, ITS Surabaya.",
        ),
    },
    "/verify": {
        "id": (
            "Verifikasi e-Sertifikat — Laboratorium Jaringan Telekomunikasi ITS",
            "Sistem validasi keaslian sertifikat kegiatan, pelatihan, dan praktikum resmi dari Laboratorium Jaringan Telekomunikasi ITS.",
        ),
        "en": (
            "Verify e-Certificate — Telecommunication Network Laboratory ITS",
            "Authenticity validation system for official activity, training, and practicum certificates issued by Telecommunication Network Laboratory ITS.",
        ),
    },
    "/terms": {
        "id": (
            "Ketentuan Penggunaan — Laboratorium Jaringan Telekomunikasi ITS",
            "Ketentuan hukum penggunaan situs, modul praktikum, dan portal verifikasi sertifikat Laboratorium Jaringan Telekomunikasi ITS.",
        ),
        "en": (
            "Terms of Use — Telecommunication Network Laboratory ITS",
            "Terms and conditions of using the Telecommunication Network Laboratory ITS website, practicum modules, and certificate verification portals.",
        ),
    },
    "/privacy": {
        "id": (
            "Kebijakan Privasi (UU PDP No. 27/2022) — Laboratorium Jaringan Telekomunikasi ITS",
            "Kebijakan perlindungan data pribadi sesuai UU No. 27 Tahun 2022 (UU PDP) di Laboratorium Jaringan Telekomunikasi ITS.",
        ),
        "en": (
            "Privacy Policy (Indonesian PDP Law) — Telecommunication Network Laboratory ITS",
            "Comprehensive personal data protection policy under Indonesian Law No. 27/2022 (UU PDP) at Telecommunication Network Laboratory ITS.",
        ),
    },
}


def content_path(prefix: str, identifier: str) -> str:
    return prefix + quote(str(identifier), safe="")


def modified_date(value) -> str | None:
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, str):
        try:
            return (
                datetime.fromisoformat(value.replace("Z", "+00:00")).date().isoformat()
            )
        except ValueError:
            pass
    return None


def social_image(value: str | None, base: str) -> str:
    fallback = base + "/assets/brand/tnl-logo-badge.png"
    if not value or not isinstance(value, str):
        return fallback
    value = value.strip()
    if any(ord(char) < 32 for char in value) or "\\" in value:
        return fallback
    if value.startswith("/") and not value.startswith("//"):
        return base + value
    try:
        parsed = urlsplit(value)
        if (
            parsed.scheme in {"http", "https"}
            and parsed.hostname
            and not parsed.username
        ):
            return value
    except ValueError:
        pass
    return fallback


def organization_schema(settings: dict, base: str, locale: str = "id") -> dict:
    contact = settings.get("contact") or {}
    name = (
        settings.get("site_title_id")
        if locale == "id"
        else settings.get("site_title")
    ) or settings.get("site_title") or (
        "Laboratorium Jaringan Telekomunikasi ITS"
        if locale == "id"
        else "Telecommunication Network Laboratory ITS"
    )
    schema = {
        "@context": "https://schema.org",
        "@type": "ResearchOrganization",
        "name": name,
        "alternateName": settings.get("short_name") or "TNL",
        "url": base + "/",
        "logo": base + "/assets/brand/tnl-logo-badge.png",
        "parentOrganization": {
            "@type": "CollegeOrUniversity",
            "name": "Institut Teknologi Sepuluh Nopember",
            "url": "https://www.its.ac.id",
        },
    }
    if contact.get("email"):
        schema["email"] = contact["email"]
    street = (
        contact.get("address_id")
        if locale == "id"
        else contact.get("address")
    ) or contact.get("address")
    if street:
        schema["address"] = {
            "@type": "PostalAddress",
            "streetAddress": street,
            "addressLocality": "Surabaya",
            "addressRegion": "Jawa Timur" if locale == "id" else "East Java",
            "postalCode": "60111",
            "addressCountry": "ID",
        }
    # Do not publish a generated 'today' date as the organization's modification date.
    social = [
        value
        for value in (settings.get("social") or {}).values()
        if isinstance(value, str) and value.startswith(("https://", "http://"))
    ]
    if social:
        schema["sameAs"] = social
    return schema


class _MetadataTags(HTMLParser):
    """Locate managed head tags without rewriting the body or application scripts."""

    def __init__(self, source: str):
        super().__init__(convert_charrefs=False)
        self.source = source
        self.offsets = [0]
        for line in source.splitlines(keepends=True):
            self.offsets.append(self.offsets[-1] + len(line))
        self.in_head = False
        self.removing = None
        self.spans = []
        self.feed(source)

    def position(self):
        line, column = self.getpos()
        return self.offsets[line - 1] + column

    def handle_starttag(self, tag, attrs):
        if tag == "head":
            self.in_head = True
        if not self.in_head:
            return
        attrs = dict(attrs)
        name = (attrs.get("name") or "").lower()
        prop = (attrs.get("property") or "").lower()
        managed = tag == "meta" and (
            name in {"description", "robots"}
            or name.startswith("twitter:")
            or prop
            in {
                "og:title",
                "og:description",
                "og:image",
                "og:type",
                "og:url",
                "og:locale",
                "og:locale:alternate",
            }
        )
        managed = managed or (
            tag == "link" and "canonical" in (attrs.get("rel") or "").lower().split()
        )
        if managed:
            self.spans.append(
                (self.position(), self.position() + len(self.get_starttag_text()))
            )
        if tag == "title" or (tag == "script" and attrs.get("data-tnl-jsonld") == "1"):
            self.removing = (tag, self.position())

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if self.removing and self.removing[0] == tag:
            self.spans.append((self.removing[1], self.position() + len(tag) + 3))
            self.removing = None
        if tag == "head":
            self.in_head = False


def render_metadata(
    source: str,
    *,
    title: str,
    description: str,
    image: str,
    canonical: str,
    og_type: str,
    robots: str,
    locale: str,
    organization: dict | None,
    extra_jsonld: dict | None = None,
) -> str:
    parsed = _MetadataTags(source)
    for start, end in sorted(parsed.spans, reverse=True):
        source = source[:start] + source[end:]
    escape = html.escape
    tags = [
        f"<title>{escape(title)}</title>",
        f'<link rel="canonical" href="{escape(canonical)}" />',
    ]
    values = {
        "description": description,
        "robots": robots,
        "twitter:card": "summary_large_image",
        "twitter:title": title,
        "twitter:description": description,
        "twitter:image": image,
    }
    tags += [
        f'<meta name="{key}" content="{escape(value)}" />'
        for key, value in values.items()
    ]
    properties = {
        "og:title": title,
        "og:description": description,
        "og:image": image,
        "og:type": og_type,
        "og:url": canonical,
        "og:locale": "id_ID" if locale == "id" else "en_US",
        "og:locale:alternate": "en_US" if locale == "id" else "id_ID",
    }
    tags += [
        f'<meta property="{key}" content="{escape(value)}" />'
        for key, value in properties.items()
    ]
    if organization:
        data = (
            json.dumps(organization, ensure_ascii=False)
            .replace("<", "\\u003c")
            .replace(">", "\\u003e")
            .replace("&", "\\u0026")
        )
        tags.append(
            f'<script type="application/ld+json" data-tnl-jsonld="1">{data}</script>'
        )
    if extra_jsonld:
        extra_data = (
            json.dumps(extra_jsonld, ensure_ascii=False)
            .replace("<", "\\u003c")
            .replace(">", "\\u003e")
            .replace("&", "\\u0026")
        )
        tags.append(
            f'<script type="application/ld+json" data-tnl-jsonld-entity="1">{extra_data}</script>'
        )
    source, language_count = re.subn(
        r"(<html\b[^>]*\s+lang\s*=\s*)(?:\"[^\"]*\"|'[^']*'|[^\s>]+)",
        lambda match: match[1] + f'"{locale}"',
        source,
        count=1,
        flags=re.I,
    )
    if not language_count:
        source = re.sub(
            r"<html\b", lambda _: f'<html lang="{locale}"', source, count=1, flags=re.I
        )
    return re.sub(
        r"</head\s*>",
        lambda _: "\n" + "\n".join(tags) + "\n</head>",
        source,
        count=1,
        flags=re.I,
    )
