"""Tests for segmented tandem Resend + Brevo mail delivery and failover."""

import pytest
from lib import mailer


@pytest.mark.asyncio
async def test_auth_and_transactional_route_to_resend_with_stable_idempotency(mock_db, monkeypatch):
    calls: list[tuple[str, tuple]] = []
    monkeypatch.setenv("RESEND_API_KEY", "re_test_key")
    monkeypatch.setenv("BREVO_API_KEY", "xkeysib-test-key")
    monkeypatch.delenv("SMTP_HOST", raising=False)

    def fake_resend(*args):
        calls.append(("resend", args))
        return "re_msg_123"

    def fake_brevo(*args):
        calls.append(("brevo", args))
        return "brevo_msg_123"

    monkeypatch.setattr(mailer, "_resend_send", fake_resend)
    monkeypatch.setattr(mailer, "_brevo_send", fake_brevo)

    job = await mailer.send_email(
        "staff@its.ac.id",
        "Reset password",
        "<p>Reset link</p>",
        category="auth",
    )
    assert job["category"] == "auth"
    res = await mailer.deliver_pending(notification_id=job["id"])
    assert res["delivered"] == 1
    assert len(calls) == 1
    assert calls[0][0] == "resend"
    first_idem = calls[0][1][6]
    assert first_idem.startswith(f"tnl-{job['id']}-")

    stored = await mock_db.outbox.find_one({"id": job["id"]})
    assert stored["status"] == "delivered"
    assert stored["provider"] == "resend"
    assert stored["provider_message_id"] == "re_msg_123"


@pytest.mark.asyncio
async def test_ambiguous_timeout_preserves_stable_idempotency_and_avoids_duplicate_failover(mock_db, monkeypatch):
    idem_keys: list[str] = []
    brevo_calls: list[str] = []
    monkeypatch.setenv("RESEND_API_KEY", "re_test_key")
    monkeypatch.setenv("BREVO_API_KEY", "xkeysib-test-key")
    monkeypatch.delenv("SMTP_HOST", raising=False)

    def timeout_resend(*args):
        idem_keys.append(args[6])
        raise TimeoutError("read timeout after request sent")

    monkeypatch.setattr(mailer, "_resend_send", timeout_resend)
    monkeypatch.setattr(mailer, "_brevo_send", lambda *args: (brevo_calls.append("brevo"), "b1")[1])

    job = await mailer.send_email(
        "staff@its.ac.id",
        "Reset password",
        "<p>Reset link</p>",
        category="auth",
    )
    res1 = await mailer.deliver_pending(notification_id=job["id"])
    assert res1["failed"] == 1
    # Must NOT fail over to Brevo on an ambiguous timeout
    assert brevo_calls == []

    # Manual retry or subsequent attempt keeps the exact same Resend Idempotency-Key
    await mailer.retry_email(job["id"])
    monkeypatch.setattr(mailer, "_resend_send", lambda *args: (idem_keys.append(args[6]), "re_after_retry")[1])
    res2 = await mailer.deliver_pending(notification_id=job["id"])
    assert res2["delivered"] == 1
    assert len(idem_keys) == 2
    assert idem_keys[0] == idem_keys[1]


@pytest.mark.asyncio
async def test_event_and_bulk_route_to_brevo_first_with_resend_failover(mock_db, monkeypatch):
    calls: list[str] = []
    monkeypatch.setenv("RESEND_API_KEY", "re_test_key")
    monkeypatch.setenv("BREVO_API_KEY", "xkeysib-test-key")
    monkeypatch.delenv("SMTP_HOST", raising=False)

    monkeypatch.setattr(mailer, "_brevo_send", lambda *args: (calls.append("brevo"), "brevo_bulk_1")[1])
    monkeypatch.setattr(mailer, "_resend_send", lambda *args: (calls.append("resend"), "re_failover_1")[1])

    job = await mailer.send_email(
        "participant@student.its.ac.id",
        "Event Update",
        "<p>Accepted</p>",
        category="bulk",
    )
    assert job["category"] == "bulk"
    res = await mailer.deliver_pending(notification_id=job["id"])
    assert res["delivered"] == 1
    assert calls == ["brevo"]
    stored = await mock_db.outbox.find_one({"id": job["id"]})
    assert stored["provider"] == "brevo"

    # Explicit Brevo 401/429 rejection -> safe failover to Resend
    calls.clear()

    def failing_brevo(*args):
        calls.append("brevo_fail")
        raise mailer.MailProviderError("brevo_http_401")

    monkeypatch.setattr(mailer, "_brevo_send", failing_brevo)
    event_job = await mailer.send_email(
        "participant2@student.its.ac.id",
        "Registration Status",
        "<p>Accepted</p>",
        category="event",
    )
    res2 = await mailer.deliver_pending(notification_id=event_job["id"])
    assert res2["delivered"] == 1
    assert calls == ["brevo_fail", "resend"]
    stored2 = await mock_db.outbox.find_one({"id": event_job["id"]})
    assert stored2["status"] == "delivered"
    assert stored2["provider"] == "resend"
    assert stored2["provider_message_id"] == "re_failover_1"


@pytest.mark.asyncio
async def test_stores_specific_provider_error_code_when_all_providers_reject(mock_db, monkeypatch):
    monkeypatch.setenv("RESEND_API_KEY", "re_test_key")
    monkeypatch.setenv("BREVO_API_KEY", "xkeysib-test-key")
    monkeypatch.delenv("SMTP_HOST", raising=False)

    monkeypatch.setattr(
        mailer,
        "_resend_send",
        lambda *args: (_ for _ in ()).throw(mailer.MailProviderError("resend_http_429")),
    )
    monkeypatch.setattr(
        mailer,
        "_brevo_send",
        lambda *args: (_ for _ in ()).throw(mailer.MailProviderError("brevo_http_401")),
    )

    job = await mailer.send_email(
        "visitor@example.org",
        "Re: Question",
        "<p>Reply</p>",
        category="transactional",
    )
    res = await mailer.deliver_pending(notification_id=job["id"])
    assert res["failed"] == 1
    stored = await mock_db.outbox.find_one({"id": job["id"]})
    assert stored["status"] == "failed"
    assert stored["error_code"] == "brevo_http_401"


@pytest.mark.asyncio
async def test_outbox_endpoint_reports_tandem_providers_without_secrets(async_client, admin_cookies, monkeypatch):
    monkeypatch.setenv("RESEND_API_KEY", "re_secret_should_never_leak")
    monkeypatch.setenv("BREVO_API_KEY", "xkeysib_secret_should_never_leak")
    monkeypatch.delenv("SMTP_HOST", raising=False)

    resp = await async_client.get("/admin/outbox", cookies=admin_cookies)
    assert resp.status_code == 200
    body = resp.json()
    assert body["mail_configured"] is True
    assert body["smtp_configured"] is True
    assert body["providers"] == ["resend", "brevo"]
    assert "re_secret_should_never_leak" not in resp.text
    assert "xkeysib_secret_should_never_leak" not in resp.text
