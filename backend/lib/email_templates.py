"""Official TNL Studio HTML email design system aligned with website GSM tokens."""

from __future__ import annotations

import html
import os
import re
from collections.abc import Sequence

# Website GSM tokens (frontend/src/index.css)
_BG_PAGE = "#FAF7F2"
_BG_CARD = "#FFFFFF"
_BG_RECESSED = "#FAF7F2"
_BG_OBSIDIAN = "#0C100E"
_PRIMARY = "#223027"
_ACCENT = "#A8977B"
_TAN_TEXT = "#6E604B"
_HEADING = "#111613"
_BODY = "#141A16"
_MUTED = "#5C615D"
_BORDER = "#E6DED2"
_INVERSE_FG = "#F1F3EE"
_INVERSE_MUTED = "#C4B393"

_FONT_SERIF = "Georgia, 'Times New Roman', serif"
_FONT_SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
_FONT_MONO = "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace"

_BADGE_STYLES: dict[str, tuple[str, str, str, str]] = {
    "emerald": ("#EDF3EE", "#C5D6C9", "#223027", "#5D8A6B"),
    "accent": ("#FDF6E9", "#E6D3B3", "#6E604B", "#A8977B"),
    "danger": ("#FDF2F2", "#F2CECE", "#991B1B", "#B91C1C"),
    "neutral": ("#FAF7F2", "#E6DED2", "#5C615D", "#A8977B"),
}

_ROLE_LABELS: dict[str, str] = {
    "super_admin": "Super Admin",
    "editor": "Editor",
    "contributor": "Contributor",
    "registrar": "Registrar",
    "viewer": "Viewer",
}


def _site_url() -> str:
    raw = os.environ.get("PUBLIC_SITE_URL", "").strip().rstrip("/")
    if raw.startswith("https://") and "localhost" not in raw and "127.0.0.1" not in raw:
        return raw
    return "https://labtnl.site"


def _safe_href(url: str) -> str:
    cleaned = (url or "").strip()
    if cleaned.startswith("https://") or cleaned.startswith("http://"):
        return html.escape(cleaned, quote=True)
    return ""


def _plain_to_paragraphs(text: str) -> str:
    """Convert user-entered plain text into escaped, well-spaced HTML paragraphs."""
    normalized = (text or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not normalized:
        return ""
    blocks = re.split(r"\n{2,}", normalized)
    parts: list[str] = []
    for block in blocks:
        inner = "<br>".join(html.escape(line) for line in block.split("\n"))
        parts.append(
            f'<p style="margin:0 0 16px 0;font-family:{_FONT_SANS};font-size:15px;'
            f'line-height:1.65;color:{_BODY};" class="tnl-body">{inner}</p>'
        )
    return "".join(parts)


def _detail_rows_html(rows: Sequence[tuple[str, str]]) -> str:
    valid = [(label, value) for label, value in rows if label and value]
    if not valid:
        return ""
    cells: list[str] = []
    for idx, (label, value) in enumerate(valid):
        border_top = f"border-top:1px solid {_BORDER};" if idx > 0 else ""
        cells.append(
            f'<tr>'
            f'<td class="tnl-detail-row" style="{border_top}padding:11px 16px;font-family:{_FONT_MONO};'
            f'font-size:11px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;'
            f'color:{_TAN_TEXT};width:34%;vertical-align:top;">{html.escape(label)}</td>'
            f'<td class="tnl-detail-row tnl-detail-val" style="{border_top}padding:11px 16px;'
            f'font-family:{_FONT_SANS};font-size:14px;line-height:1.5;color:{_HEADING};'
            f'font-weight:600;vertical-align:top;word-break:break-word;">{html.escape(value)}</td>'
            f'</tr>'
        )
    return (
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        f'class="tnl-detail-box" style="margin:20px 0 24px 0;background-color:{_BG_RECESSED};'
        f'border:1px solid {_BORDER};border-radius:8px;border-collapse:separate;border-spacing:0;">'
        f'{"".join(cells)}'
        f'</table>'
    )


def render_tnl_email(
    *,
    title: str,
    preheader: str,
    eyebrow: str,
    body_html: str,
    badge_tone: str = "emerald",
    detail_rows: Sequence[tuple[str, str]] = (),
    cta_label: str = "",
    cta_url: str = "",
    cta_fallback_note: str = "",
    footnote: str = "",
    reason_note: str = "",
    locale: str = "en",
) -> str:
    """Render a complete, email-client-safe HTML document using TNL GSM branding."""
    lang = "id" if locale == "id" else "en"
    site = _site_url()
    logo_url = html.escape(f"{site}/assets/brand/tnl-logo-white.png", quote=True)
    badge_bg, badge_border, badge_ink, badge_dot = _BADGE_STYLES.get(badge_tone, _BADGE_STYLES["neutral"])

    eyebrow_html = ""
    if eyebrow.strip():
        tone_key = badge_tone if badge_tone in _BADGE_STYLES else "neutral"
        eyebrow_html = (
            f'<div style="margin:0 0 16px 0;">'
            f'<span class="tnl-badge-{tone_key}" style="display:inline-block;padding:5px 11px;border-radius:999px;'
            f'background-color:{badge_bg};border:1px solid {badge_border};'
            f'font-family:{_FONT_MONO};font-size:11px;font-weight:600;'
            f'letter-spacing:0.14em;text-transform:uppercase;color:{badge_ink};">'
            f'<span style="display:inline-block;width:6px;height:6px;border-radius:999px;'
            f'background-color:{badge_dot};margin-right:7px;vertical-align:middle;"></span>'
            f'{html.escape(eyebrow.strip())}</span></div>'
        )

    cta_html = ""
    safe_cta = _safe_href(cta_url)
    if cta_label.strip() and safe_cta:
        fallback_block = ""
        if cta_fallback_note.strip():
            fallback_block = (
                f'<p style="margin:18px 0 0 0;font-family:{_FONT_SANS};font-size:12px;'
                f'line-height:1.55;color:{_MUTED};" class="tnl-muted">'
                f'{html.escape(cta_fallback_note.strip())}<br>'
                f'<span style="font-family:{_FONT_MONO};font-size:11px;color:{_TAN_TEXT};'
                f'word-break:break-all;">{safe_cta}</span></p>'
            )
        cta_html = (
            f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 8px 0;">'
            f'<tr>'
            f'<td align="center" bgcolor="{_PRIMARY}" class="tnl-btn" style="border-radius:8px;background-color:{_PRIMARY};">'
            f'<a href="{safe_cta}" target="_blank" rel="noopener noreferrer" '
            f'style="display:inline-block;padding:13px 26px;font-family:{_FONT_SANS};font-size:14px;'
            f'font-weight:600;letter-spacing:0.01em;color:#FFFFFF;text-decoration:none;'
            f'border-radius:8px;background-color:{_PRIMARY};border:1px solid {_PRIMARY};">'
            f'{html.escape(cta_label.strip())} &rarr;</a>'
            f'</td>'
            f'</tr>'
            f'</table>'
            f'{fallback_block}'
        )

    details_html = _detail_rows_html(detail_rows)

    footnote_html = ""
    if footnote.strip():
        footnote_html = (
            f'<p style="margin:20px 0 0 0;padding-top:16px;border-top:1px solid {_BORDER};'
            f'font-family:{_FONT_SANS};font-size:13px;line-height:1.6;color:{_MUTED};" '
            f'class="tnl-muted tnl-divider">{html.escape(footnote.strip())}</p>'
        )

    if lang == "id":
        address = "Gedung B, Ruang B-301 &middot; Departemen Teknik Elektro, Institut Teknologi Sepuluh Nopember, Surabaya"
        privacy_label = "Kebijakan Privasi"
        contact_label = "Kontak"
        default_reason = "Email resmi ini dikirim secara otomatis oleh sistem Laboratorium Jaringan Telekomunikasi (TNL)."
    else:
        address = "Building B, Room B-301 &middot; Department of Electrical Engineering, Institut Teknologi Sepuluh Nopember, Surabaya"
        privacy_label = "Privacy Policy"
        contact_label = "Contact"
        default_reason = "This official message was sent by Telecommunication Network Laboratory (TNL)."

    footer_reason = html.escape(reason_note.strip()) if reason_note.strip() else default_reason
    site_host = html.escape(re.sub(r"^https?://", "", site))
    privacy_href = html.escape(f"{site}/privacy", quote=True)
    contact_href = html.escape(f"{site}/contact", quote=True)
    site_href = html.escape(site, quote=True)

    return (
        f'<!DOCTYPE html>'
        f'<html lang="{lang}">'
        f'<head>'
        f'<meta charset="utf-8">'
        f'<meta name="viewport" content="width=device-width,initial-scale=1">'
        f'<meta name="color-scheme" content="light dark">'
        f'<meta name="supported-color-schemes" content="light dark">'
        f'<title>{html.escape(title)}</title>'
        f'<style>'
        f'body{{margin:0;padding:0;background-color:{_BG_PAGE};-webkit-text-size-adjust:100%;}}'
        f'@media only screen and (max-width:620px){{'
        f'.tnl-pad{{padding:24px 20px !important;}}'
        f'.tnl-header-pad{{padding:20px 20px !important;}}'
        f'.tnl-h1{{font-size:21px !important;}}'
        f'}}'
        f'@media (prefers-color-scheme:dark){{'
        f'body,.tnl-outer{{background-color:#0C100E !important;}}'
        f'.tnl-card{{background-color:#141A16 !important;border-color:#263029 !important;}}'
        f'.tnl-h1,.tnl-detail-val{{color:{_INVERSE_FG} !important;}}'
        f'.tnl-body{{color:#DDE2DD !important;}}'
        f'.tnl-muted{{color:#ABB5AE !important;}}'
        f'.tnl-detail-box,.tnl-footer{{background-color:#101512 !important;border-color:#263029 !important;}}'
        f'.tnl-detail-row,.tnl-divider{{border-color:#263029 !important;}}'
        f'.tnl-btn,.tnl-btn a{{background-color:{_ACCENT} !important;border-color:{_ACCENT} !important;color:#0C100E !important;}}'
        f'.tnl-badge-emerald{{background-color:#18241D !important;border-color:#2F4638 !important;color:#A7C9B2 !important;}}'
        f'.tnl-badge-accent{{background-color:#241F17 !important;border-color:#4A3F2E !important;color:#E2CFAF !important;}}'
        f'.tnl-badge-danger{{background-color:#2A1616 !important;border-color:#572929 !important;color:#F3B4B4 !important;}}'
        f'.tnl-badge-neutral{{background-color:#1A211C !important;border-color:#2E3831 !important;color:#C4CBC6 !important;}}'
        f'.tnl-footer-link{{color:{_INVERSE_MUTED} !important;}}'
        f'}}'
        f'</style>'
        f'</head>'
        f'<body style="margin:0;padding:0;background-color:{_BG_PAGE};">'
        f'<div data-preheader="true" style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">'
        f'{html.escape(preheader)}</div>'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        f'class="tnl-outer" style="background-color:{_BG_PAGE};padding:32px 16px;">'
        f'<tr><td align="center">'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        f'class="tnl-card" style="max-width:600px;background-color:{_BG_CARD};border:1px solid {_BORDER};'
        f'border-radius:12px;overflow:hidden;border-collapse:separate;">'
        f'<tr>'
        f'<td class="tnl-header-pad" style="background-color:{_BG_OBSIDIAN};padding:22px 32px;'
        f'border-bottom:2px solid {_ACCENT};">'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
        f'<tr>'
        f'<td width="46" valign="middle" style="padding-right:12px;">'
        f'<img src="{logo_url}" width="36" height="36" alt="TNL" '
        f'style="display:block;border:0;width:36px;height:36px;border-radius:6px;">'
        f'</td>'
        f'<td valign="middle">'
        f'<div style="font-family:{_FONT_MONO};font-size:10px;font-weight:700;'
        f'letter-spacing:0.18em;text-transform:uppercase;color:{_ACCENT};line-height:1.4;">'
        f'TNL Studio &middot; ITS</div>'
        f'<div style="font-family:{_FONT_SANS};font-size:14px;font-weight:600;'
        f'color:{_INVERSE_FG};line-height:1.35;margin-top:2px;">'
        f'Telecommunication Network Laboratory</div>'
        f'</td>'
        f'</tr>'
        f'</table>'
        f'</td>'
        f'</tr>'
        f'<tr>'
        f'<td class="tnl-pad" style="padding:32px 32px 28px 32px;">'
        f'{eyebrow_html}'
        f'<h1 class="tnl-h1" style="margin:0 0 18px 0;font-family:{_FONT_SERIF};font-size:24px;'
        f'font-weight:400;line-height:1.25;letter-spacing:-0.01em;color:{_HEADING};">'
        f'{html.escape(title)}</h1>'
        f'{body_html}'
        f'{details_html}'
        f'{cta_html}'
        f'{footnote_html}'
        f'</td>'
        f'</tr>'
        f'<tr>'
        f'<td class="tnl-footer tnl-header-pad" style="background-color:{_BG_RECESSED};'
        f'border-top:1px solid {_BORDER};padding:20px 32px;">'
        f'<p style="margin:0 0 8px 0;font-family:{_FONT_SANS};font-size:12px;'
        f'line-height:1.6;color:{_MUTED};" class="tnl-muted">{address}</p>'
        f'<p style="margin:0 0 10px 0;font-family:{_FONT_MONO};font-size:11px;'
        f'letter-spacing:0.06em;color:{_TAN_TEXT};">'
        f'<a href="{site_href}" class="tnl-footer-link" style="color:{_PRIMARY};text-decoration:none;">{site_host}</a>'
        f' &nbsp;&middot;&nbsp; '
        f'<a href="{privacy_href}" class="tnl-footer-link" style="color:{_PRIMARY};text-decoration:none;">{privacy_label}</a>'
        f' &nbsp;&middot;&nbsp; '
        f'<a href="{contact_href}" class="tnl-footer-link" style="color:{_PRIMARY};text-decoration:none;">{contact_label}</a>'
        f'</p>'
        f'<p style="margin:0;font-family:{_FONT_SANS};font-size:11px;line-height:1.5;'
        f'color:{_MUTED};" class="tnl-muted">{footer_reason}</p>'
        f'</td>'
        f'</tr>'
        f'</table>'
        f'</td></tr>'
        f'</table>'
        f'</body>'
        f'</html>'
    )


def invitation_email(name: str, role: str, link: str) -> str:
    safe_name = html.escape((name or "Team Member").strip())
    role_key = (role or "").strip()
    role_display = _ROLE_LABELS.get(role_key, role_key.replace("_", " ").title() or "Staff")
    body = (
        f'<p style="margin:0 0 14px 0;font-family:{_FONT_SANS};font-size:15px;'
        f'line-height:1.65;color:{_BODY};" class="tnl-body">Hello {safe_name},</p>'
        f'<p style="margin:0 0 16px 0;font-family:{_FONT_SANS};font-size:15px;'
        f'line-height:1.65;color:{_BODY};" class="tnl-body">'
        f'You have been invited to join <strong>TNL Studio</strong>, the content management workspace '
        f'for Telecommunication Network Laboratory, Department of Electrical Engineering, ITS.</p>'
    )
    return render_tnl_email(
        title="You are invited to TNL Studio",
        preheader=f"Accept your TNL Studio invitation ({role_display}) and set your password.",
        eyebrow="Staff Invitation",
        badge_tone="emerald",
        body_html=body,
        detail_rows=(
            ("Assigned role", role_display),
            ("Workspace", "TNL Studio CMS"),
        ),
        cta_label="Set your password",
        cta_url=link,
        cta_fallback_note="If the button does not work, copy and paste this link into your browser:",
        footnote="If you were not expecting this invitation, you can safely ignore this email.",
        reason_note="Sent for TNL Studio account onboarding and access provisioning.",
        locale="en",
    )


def password_reset_email(link: str) -> str:
    body = (
        f'<p style="margin:0 0 14px 0;font-family:{_FONT_SANS};font-size:15px;'
        f'line-height:1.65;color:{_BODY};" class="tnl-body">'
        f'A password reset was requested for your <strong>TNL Studio</strong> account. '
        f'Use the button below to choose a new password.</p>'
    )
    return render_tnl_email(
        title="Reset your TNL Studio password",
        preheader="Use this link within 30 minutes to reset your TNL Studio password.",
        eyebrow="Account Recovery",
        badge_tone="accent",
        body_html=body,
        detail_rows=(
            ("Valid for", "30 minutes"),
            ("Two-factor auth", "Remains enabled"),
        ),
        cta_label="Reset password",
        cta_url=link,
        cta_fallback_note="If the button does not work, copy and paste this link into your browser:",
        footnote="This link expires in 30 minutes. Your two-factor authentication remains enabled. If you did not request a reset, ignore this email — your password stays unchanged.",
        reason_note="Sent in response to a password reset request for TNL Studio.",
        locale="en",
    )


def email_change_confirm_email(name: str, new_email: str, link: str) -> str:
    safe_name = html.escape((name or "Staff").strip())
    safe_email = html.escape((new_email or "").strip())
    body = (
        f'<p style="margin:0 0 14px 0;font-family:{_FONT_SANS};font-size:15px;'
        f'line-height:1.65;color:{_BODY};" class="tnl-body">Hello {safe_name},</p>'
        f'<p style="margin:0 0 16px 0;font-family:{_FONT_SANS};font-size:15px;'
        f'line-height:1.65;color:{_BODY};" class="tnl-body">'
        f'Confirm updating your <strong>TNL Studio</strong> account email to <strong>{safe_email}</strong> '
        f'using the button below.</p>'
    )
    return render_tnl_email(
        title="Confirm your new email address",
        preheader=f"Confirm updating your TNL Studio login email to {new_email}.",
        eyebrow="Email Verification",
        badge_tone="emerald",
        body_html=body,
        detail_rows=(
            ("New email", new_email),
            ("Valid for", "30 minutes"),
        ),
        cta_label="Confirm email address",
        cta_url=link,
        cta_fallback_note="If the button does not work, copy and paste this link into your browser:",
        footnote="This link expires in 30 minutes and can be used once. After confirming, existing sessions will be signed out for security.",
        reason_note="Sent to verify an email address update in TNL Studio.",
        locale="en",
    )


def email_change_notice_email(new_email: str) -> str:
    safe_email = html.escape((new_email or "").strip())
    body = (
        f'<p style="margin:0 0 14px 0;font-family:{_FONT_SANS};font-size:15px;'
        f'line-height:1.65;color:{_BODY};" class="tnl-body">'
        f'An email change to <strong>{safe_email}</strong> was requested for your '
        f'<strong>TNL Studio</strong> account.</p>'
        f'<p style="margin:0 0 16px 0;font-family:{_FONT_SANS};font-size:15px;'
        f'line-height:1.65;color:{_BODY};" class="tnl-body">'
        f'If you initiated this change, confirm it from the link sent to the new address. '
        f'If this was not you, sign in immediately and change your password.</p>'
    )
    return render_tnl_email(
        title="Email change requested",
        preheader=f"Security notice: an email change to {new_email} was requested.",
        eyebrow="Security Notice",
        badge_tone="danger",
        body_html=body,
        detail_rows=(
            ("Requested address", new_email),
            ("Status", "Awaiting confirmation"),
        ),
        footnote="Your current email address remains active until the new address is confirmed.",
        reason_note="Security notification sent to the current email on file for TNL Studio.",
        locale="en",
    )


def registration_status_email(
    event_title: str,
    state: str,
    *,
    locale: str = "en",
    whatsapp_url: str = "",
) -> str:
    safe_title = html.escape(event_title)
    wa_clean = (whatsapp_url or "").strip()
    has_wa = state == "accepted" and wa_clean.startswith("https://")
    if locale == "id":
        state_label = "diterima" if state == "accepted" else "masuk daftar tunggu" if state == "waitlisted" else state
        badge_tone = "emerald" if state == "accepted" else "accent"
        eyebrow = "Pendaftaran Diterima" if state == "accepted" else "Daftar Tunggu"
        heading = "Pendaftaran Anda diterima" if state == "accepted" else "Anda masuk daftar tunggu"
        body = (
            f'<p style="margin:0 0 16px 0;font-family:{_FONT_SANS};font-size:15px;'
            f'line-height:1.65;color:{_BODY};" class="tnl-body">'
            f'Terima kasih telah mendaftar. Pendaftaran Anda untuk <strong>{safe_title}</strong> '
            f'telah <strong>{html.escape(state_label)}</strong>.</p>'
        )
        if has_wa:
            body += (
                f'<p style="margin:0 0 16px 0;font-family:{_FONT_SANS};font-size:15px;'
                f'line-height:1.65;color:{_BODY};" class="tnl-body">'
                f'Silakan bergabung ke grup WhatsApp peserta untuk menerima jadwal dan informasi teknis terbaru.</p>'
            )
        elif state == "waitlisted":
            body += (
                f'<p style="margin:0 0 16px 0;font-family:{_FONT_SANS};font-size:15px;'
                f'line-height:1.65;color:{_BODY};" class="tnl-body">'
                f'Apabila kursi tersedia kembali, kami akan memberi tahu Anda melalui email ini secara otomatis.</p>'
            )
        return render_tnl_email(
            title=heading,
            preheader=f"Pendaftaran {state_label}: {event_title}",
            eyebrow=eyebrow,
            badge_tone=badge_tone,
            body_html=body,
            detail_rows=(
                ("Kegiatan", event_title),
                ("Status", state_label.capitalize()),
            ),
            cta_label="Gabung grup WhatsApp peserta" if has_wa else "",
            cta_url=wa_clean if has_wa else "",
            footnote="Mohon simpan email ini sebagai bukti status pendaftaran Anda. Jangan bagikan tautan grup peserta ke pihak luar.",
            reason_note="Email ini dikirim karena Anda mendaftar pada kegiatan resmi Laboratorium TNL.",
            locale="id",
        )

    badge_tone = "emerald" if state == "accepted" else "accent"
    eyebrow = "Registration Accepted" if state == "accepted" else "Waitlisted"
    heading = "Your registration is accepted" if state == "accepted" else "You are on the waitlist"
    body = (
        f'<p style="margin:0 0 16px 0;font-family:{_FONT_SANS};font-size:15px;'
        f'line-height:1.65;color:{_BODY};" class="tnl-body">'
        f'Thank you for registering. Your registration for <strong>{safe_title}</strong> '
        f'is <strong>{html.escape(state)}</strong>.</p>'
    )
    if has_wa:
        body += (
            f'<p style="margin:0 0 16px 0;font-family:{_FONT_SANS};font-size:15px;'
            f'line-height:1.65;color:{_BODY};" class="tnl-body">'
            f'Please join the participant WhatsApp group for schedules and technical updates.</p>'
        )
    elif state == "waitlisted":
        body += (
            f'<p style="margin:0 0 16px 0;font-family:{_FONT_SANS};font-size:15px;'
            f'line-height:1.65;color:{_BODY};" class="tnl-body">'
            f'If a seat opens up, we will automatically notify you at this email address.</p>'
        )
    return render_tnl_email(
        title=heading,
        preheader=f"Registration {state}: {event_title}",
        eyebrow=eyebrow,
        badge_tone=badge_tone,
        body_html=body,
        detail_rows=(
            ("Event", event_title),
            ("Status", state.capitalize()),
        ),
        cta_label="Join the participant WhatsApp group" if has_wa else "",
        cta_url=wa_clean if has_wa else "",
        footnote="Please keep this email for your records. Do not share the participant group link publicly.",
        reason_note="Sent because you registered for an official Telecommunication Network Laboratory event.",
        locale="en",
    )


def bulk_announcement_email(
    subject: str,
    body_text: str,
    event_title: str,
    *,
    locale: str = "en",
) -> str:
    is_id = locale == "id"
    eyebrow = "Pengumuman Kegiatan" if is_id else "Event Announcement"
    event_label = "Kegiatan" if is_id else "Event"
    reason = (
        "Email ini dikirim kepada peserta terdaftar pada kegiatan resmi Laboratorium TNL."
        if is_id
        else "Sent to registered participants of an official Telecommunication Network Laboratory event."
    )
    return render_tnl_email(
        title=subject.strip() or eyebrow,
        preheader=(body_text or "")[:140].replace("\n", " "),
        eyebrow=eyebrow,
        badge_tone="neutral",
        body_html=_plain_to_paragraphs(body_text),
        detail_rows=((event_label, event_title),) if event_title else (),
        reason_note=reason,
        locale="id" if is_id else "en",
    )


def inbox_reply_email(
    subject: str,
    reply_text: str,
    *,
    recipient_name: str = "",
    locale: str = "en",
) -> str:
    is_id = locale == "id"
    eyebrow = "Balasan Resmi" if is_id else "Official Reply"
    greeting = ""
    if recipient_name.strip():
        hello = "Halo" if is_id else "Hello"
        greeting = (
            f'<p style="margin:0 0 14px 0;font-family:{_FONT_SANS};font-size:15px;'
            f'line-height:1.65;color:{_BODY};" class="tnl-body">'
            f'{hello} {html.escape(recipient_name.strip())},</p>'
        )
    heading = f"Re: {subject.strip()}" if subject.strip() else eyebrow
    topic_label = "Topik pesan" if is_id else "Original subject"
    footnote = (
        "Jika ada pertanyaan lanjutan, Anda dapat membalas email ini atau menghubungi kami melalui halaman Kontak."
        if is_id
        else "If you have further questions, feel free to reply or reach out through our Contact page."
    )
    reason = (
        "Dikirim sebagai balasan atas pesan yang Anda kirim melalui formulir kontak labtnl.site."
        if is_id
        else "Sent in reply to your message submitted through the labtnl.site contact form."
    )
    return render_tnl_email(
        title=heading,
        preheader=(reply_text or "")[:140].replace("\n", " "),
        eyebrow=eyebrow,
        badge_tone="emerald",
        body_html=greeting + _plain_to_paragraphs(reply_text),
        detail_rows=((topic_label, subject.strip()),) if subject.strip() else (),
        footnote=footnote,
        reason_note=reason,
        locale="id" if is_id else "en",
    )
