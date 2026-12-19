"""Tests for the official TNL Studio HTML email design system."""

import re

from lib.email_templates import (
    bulk_announcement_email,
    email_change_confirm_email,
    email_change_notice_email,
    inbox_reply_email,
    invitation_email,
    password_reset_email,
    registration_status_email,
    render_tnl_email,
)
from lib.mailer import _html_to_text, redact_for_outbox


def test_all_templates_use_official_gsm_design_system():
    samples = [
        invitation_email("Siti Rahma", "editor", "https://labtnl.site/admin/invite/tok123456"),
        password_reset_email("https://labtnl.site/admin/reset-password?token=tok123456"),
        email_change_confirm_email("Siti Rahma", "siti.new@its.ac.id", "https://labtnl.site/admin/confirm-email?token=tok123456"),
        email_change_notice_email("siti.new@its.ac.id"),
        registration_status_email("Open House TNL 2026", "accepted", locale="id", whatsapp_url="https://chat.whatsapp.com/abc"),
        registration_status_email("Open House TNL 2026", "waitlisted", locale="en"),
        bulk_announcement_email("Schedule Update", "Hello Alice,\n\nRoom B-301.", "Open House TNL 2026", locale="en"),
        inbox_reply_email("Lab Visit", "Thank you for reaching out.\nPlease visit B-301.", recipient_name="Budi", locale="id"),
    ]
    for markup in samples:
        assert "<!DOCTYPE html>" in markup
        assert "#FAF7F2" in markup
        assert "#0C100E" in markup
        assert "#A8977B" in markup
        assert "/assets/brand/tnl-logo-white.png" in markup
        assert "Telecommunication Network Laboratory" in markup
        assert "B-301" in markup
        assert len(markup) < 15_000


def test_auth_emails_keep_action_link_first_and_redact_all_occurrences():
    cases = [
        (invitation_email("Adi", "editor", "https://labtnl.site/admin/invite/secret-tok-999"), "invite/secret-tok-999"),
        (password_reset_email("https://labtnl.site/admin/reset-password?token=secret-tok-999"), "reset-password?token=secret-tok-999"),
        (email_change_confirm_email("Adi", "adi@its.ac.id", "https://labtnl.site/admin/confirm-email?token=secret-tok-999"), "confirm-email?token=secret-tok-999"),
    ]
    for markup, needle in cases:
        first_href = re.search(r'href="([^"]+)"', markup)
        assert first_href is not None
        assert needle in first_href.group(1)

        redacted = redact_for_outbox(markup)
        assert needle not in redacted
        assert "secret-tok-999" not in redacted
        assert "[REDACTED INVITE LINK]" in redacted
        assert "/assets/brand/tnl-logo-white.png" in redacted
        assert "https://labtnl.site/privacy" in redacted


def test_html_to_text_strips_styles_head_and_preheader():
    markup = password_reset_email("https://labtnl.site/admin/reset-password?token=abc12345")
    text = _html_to_text(markup)
    assert "@media" not in text
    assert "background-color" not in text
    assert "Reset your TNL Studio password" in text
    assert "30 minutes" in text
    assert "https://labtnl.site/admin/reset-password?token=abc12345" in text


def test_templates_escape_untrusted_text_and_reject_non_http_cta():
    xss = '<script>alert("x")</script>'
    markup = bulk_announcement_email(xss, f"Line 1\n\n{xss}", xss, locale="id")
    assert "<script>" not in markup
    assert "&lt;script&gt;" in markup

    bad_cta = render_tnl_email(
        title="Test",
        preheader="Pre",
        eyebrow="Note",
        body_html="<p>Body</p>",
        cta_label="Click",
        cta_url="javascript:alert(1)",
    )
    assert "javascript:" not in bad_cta

    bad_wa = registration_status_email("Event", "accepted", locale="en", whatsapp_url="javascript:alert(1)")
    assert "javascript:" not in bad_wa
    assert "Join the participant WhatsApp group" not in bad_wa


def test_bilingual_event_and_reply_copy():
    id_reg = registration_status_email("Pelatihan Jaringan", "accepted", locale="id", whatsapp_url="https://chat.whatsapp.com/x")
    assert '<html lang="id">' in id_reg
    assert "Pendaftaran Diterima" in id_reg
    assert "Gabung grup WhatsApp peserta" in id_reg
    assert "Kebijakan Privasi" in id_reg

    en_wait = registration_status_email("Network Training", "waitlisted", locale="en")
    assert '<html lang="en">' in en_wait
    assert "Waitlisted" in en_wait
    assert "Privacy Policy" in en_wait

    id_reply = inbox_reply_email("Jadwal Praktikum", "Halo balik\nBaris kedua", recipient_name="Dina", locale="id")
    assert "Balasan Resmi" in id_reply
    assert "Halo Dina," in id_reply
    assert "Halo balik<br>Baris kedua" in id_reply
