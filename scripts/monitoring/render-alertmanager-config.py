#!/usr/bin/env python3
"""Render Alertmanager routing without exposing optional credentials."""

import argparse
import ipaddress
import json
import os
import re
import tempfile
from pathlib import Path
from urllib.parse import urlparse


def validate_webhook_url(url: str) -> None:
    error = "Webhook URL must be a valid HTTPS URL without embedded credentials or fragments."
    if any(char.isspace() or ord(char) < 32 or ord(char) == 127 for char in url):
        raise ValueError(error)
    try:
        parsed = urlparse(url)
        port = parsed.port
    except ValueError:
        # Parser diagnostics can contain credentials or a private endpoint.
        raise ValueError(error) from None
    if (
        parsed.scheme != "https"
        or not parsed.hostname
        or parsed.username is not None
        or parsed.password is not None
        or "#" in url
        or parsed.netloc.endswith(":")
        or (port is not None and not 1 <= port <= 65535)
    ):
        raise ValueError(error)
    if re.search(r"%(?![0-9A-Fa-f]{2})", url):
        raise ValueError(error)
    # urllib parses URLs; it does not validate DNS labels or Go's URL authority
    # syntax. Require an ASCII hostname (IDNs must use punycode) and ASCII port.
    if parsed.netloc.startswith("["):
        authority = re.fullmatch(r"\[([^\]]+)\](?::([0-9]+))?", parsed.netloc)
        try:
            if not authority or "%" in authority[1]:
                raise ValueError(error)
            ipaddress.IPv6Address(authority[1])
        except ValueError:
            raise ValueError(error) from None
    else:
        authority = re.fullmatch(r"([A-Za-z0-9.-]+)(?::([0-9]+))?", parsed.netloc)
        if not authority:
            raise ValueError(error)
        host = authority[1].removesuffix(".")
        labels = host.split(".")
        if len(host) > 253 or any(
            not re.fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?", label)
            for label in labels
        ):
            raise ValueError(error)


def render_config() -> str:
    raw_url = os.environ.get("TNL_ALERTMANAGER_WEBHOOK_URL", "")
    url = raw_url.strip()
    raw_token_file = os.environ.get("TNL_ALERTMANAGER_BEARER_TOKEN_FILE", "")
    token_file = raw_token_file.strip()
    telegram_token_file = os.environ.get("TNL_ALERTMANAGER_TELEGRAM_BOT_TOKEN_FILE", "").strip()
    telegram_chat_id = os.environ.get("TNL_ALERTMANAGER_TELEGRAM_CHAT_ID", "").strip()

    receiver = "  - name: no_delivery_configured\n"
    route_receiver = "no_delivery_configured"

    if (telegram_token_file or telegram_chat_id) and (url or token_file):
        raise ValueError("Configure either Telegram or a webhook, not both.")
    if telegram_token_file or telegram_chat_id:
        if not telegram_token_file or not telegram_chat_id:
            raise ValueError("Telegram requires both a bot token file and a chat ID.")
        if (
            not Path(telegram_token_file).is_absolute()
            or any(char in telegram_token_file for char in "\r\n\0")
        ):
            raise ValueError("Telegram bot token file path must be absolute and single-line.")
        if not re.fullmatch(r"-?[1-9][0-9]*", telegram_chat_id):
            raise ValueError("Telegram chat ID must be a nonzero signed 64-bit integer.")
        chat_id = int(telegram_chat_id)
        if not -(2**63) <= chat_id < 2**63:
            raise ValueError("Telegram chat ID must be a nonzero signed 64-bit integer.")
        route_receiver = "operator_telegram"
        receiver = (
            "  - name: operator_telegram\n"
            "    telegram_configs:\n"
            f"      - bot_token_file: {json.dumps(telegram_token_file)}\n"
            f"        chat_id: {chat_id}\n"
            "        send_resolved: true\n"
            "        parse_mode: ''\n"
            "        message: |-\n"
            "          TNL {{ .Status | toUpper }}\n"
            "          {{ range .Alerts }}{{ .Labels.alertname }} ({{ .Labels.severity }})\n"
            "          {{ .Annotations.summary }}\n"
            "          {{ end }}\n"
        )
    if token_file and not url:
        raise ValueError("A bearer token file requires a configured webhook URL.")
    if url:
        validate_webhook_url(raw_url)
        if token_file and (
            not Path(token_file).is_absolute()
            or any(char in raw_token_file for char in "\r\n\0")
        ):
            raise ValueError("Bearer token file path must be absolute and single-line.")
        route_receiver = "operator_webhook"
        authorization = ""
        if token_file:
            authorization = (
                "        http_config:\n"
                "          authorization:\n"
                "            type: Bearer\n"
                f"            credentials_file: {json.dumps(token_file)}\n"
            )
        receiver = (
            "  - name: operator_webhook\n"
            "    webhook_configs:\n"
            f"      - url: {json.dumps(url)}\n"
            "        send_resolved: true\n"
            f"{authorization}"
        )

    return (
        "global:\n"
        "  resolve_timeout: 5m\n\n"
        "route:\n"
        f"  receiver: {route_receiver}\n"
        "  group_by: [alertname, instance]\n"
        "  group_wait: 30s\n"
        "  group_interval: 5m\n"
        "  repeat_interval: 4h\n\n"
        "receivers:\n"
        f"{receiver}"
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    try:
        content = render_config()
    except ValueError as error:
        print(f"Invalid Alertmanager environment: {error}")
        return 2

    args.output.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(prefix="alertmanager-", dir=args.output.parent)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8") as output:
            output.write(content)
        os.chmod(temporary, 0o640)
        os.replace(temporary, args.output)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)

    configured = any(
        os.environ.get(key, "").strip()
        for key in ("TNL_ALERTMANAGER_WEBHOOK_URL", "TNL_ALERTMANAGER_TELEGRAM_BOT_TOKEN_FILE")
    )
    print(
        "Alertmanager route rendered; delivery is configured."
        if configured
        else "Alertmanager route rendered with no delivery configured."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
