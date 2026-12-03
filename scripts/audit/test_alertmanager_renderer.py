"""Keep alert routing explicit and credentials outside the rendered configuration."""

import importlib.util
import json
import re
from pathlib import Path

import pytest

SCRIPT = Path(__file__).parents[1] / "monitoring" / "render-alertmanager-config.py"
SPEC = importlib.util.spec_from_file_location("alertmanager_renderer", SCRIPT)
assert SPEC is not None and SPEC.loader is not None
renderer = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(renderer)
ENV_KEYS = (
    "TNL_ALERTMANAGER_WEBHOOK_URL",
    "TNL_ALERTMANAGER_BEARER_TOKEN_FILE",
    "TNL_ALERTMANAGER_TELEGRAM_BOT_TOKEN_FILE",
    "TNL_ALERTMANAGER_TELEGRAM_CHAT_ID",
)


@pytest.fixture(autouse=True)
def clean_delivery_environment(monkeypatch):
    for key in ENV_KEYS:
        monkeypatch.delenv(key, raising=False)


def scalar(text, key):
    """Inspect a scalar; native amtool separately validates complete YAML syntax."""
    values = re.findall(rf"^\s*{re.escape(key)}: (.+)$", text, re.MULTILINE)
    assert len(values) == 1
    return values[0]


def test_default_does_not_invent_a_receiver():
    text = renderer.render_config()
    assert scalar(text, "receiver") == "no_delivery_configured"
    assert text.endswith("receivers:\n  - name: no_delivery_configured\n")
    assert "telegram_configs" not in text and "webhook_configs" not in text


def test_webhook_remains_compatible(monkeypatch, tmp_path):
    token_file = str(tmp_path / "webhook-token")
    monkeypatch.setenv(ENV_KEYS[0], "https://alerts.example.test/ingest")
    monkeypatch.setenv(ENV_KEYS[1], token_file)
    text = renderer.render_config()
    assert scalar(text, "receiver") == scalar(text, "- name") == "operator_webhook"
    assert "webhook_configs:" in text and "telegram_configs:" not in text
    assert scalar(text, "send_resolved") == "true"
    assert json.loads(scalar(text, "credentials_file")) == token_file


@pytest.mark.parametrize("chat_id", ["12345678", "-1001234567890", str(-(2**63)), str(2**63 - 1)])
def test_telegram_uses_token_file_and_plain_text(monkeypatch, tmp_path, chat_id):
    token_file = tmp_path / "bot-token"
    sentinel = "private-fixture-value-that-must-not-be-rendered"
    token_file.write_text(sentinel)
    monkeypatch.setenv(ENV_KEYS[2], str(token_file))
    monkeypatch.setenv(ENV_KEYS[3], chat_id)
    text = renderer.render_config()
    assert scalar(text, "receiver") == "operator_telegram"
    assert "telegram_configs:" in text and "webhook_configs:" not in text
    assert json.loads(scalar(text, "- bot_token_file")) == str(token_file)
    assert re.search(r"^\s*bot_token:", text, re.MULTILINE) is None
    assert sentinel not in text
    assert int(scalar(text, "chat_id")) == int(chat_id)
    assert scalar(text, "send_resolved") == "true"
    assert scalar(text, "parse_mode") == "''"
    assert "Annotations.summary" in text


@pytest.mark.parametrize("chat_id", ["0", "01", "-0", "1.2", "true", "1\nreceiver: injected", str(2**63), str(-(2**63) - 1)])
def test_rejects_invalid_chat_ids(monkeypatch, tmp_path, chat_id):
    monkeypatch.setenv(ENV_KEYS[2], str(tmp_path / "token"))
    monkeypatch.setenv(ENV_KEYS[3], chat_id)
    with pytest.raises(ValueError, match="chat ID"):
        renderer.render_config()


@pytest.mark.parametrize("key", [ENV_KEYS[2], ENV_KEYS[3]])
def test_rejects_partial_telegram_configuration(monkeypatch, tmp_path, key):
    monkeypatch.setenv(key, str(tmp_path / "token") if key == ENV_KEYS[2] else "123")
    with pytest.raises(ValueError, match="both a bot token file and a chat ID"):
        renderer.render_config()


@pytest.mark.parametrize("path", ["relative-token", "/etc/token\nreceiver: injected", "/etc/token\0suffix"])
def test_rejects_unsafe_token_file_paths(monkeypatch, path):
    # NUL cannot be placed in a real process environment; use a scoped fake mapping.
    monkeypatch.setattr(renderer.os, "environ", {ENV_KEYS[2]: path, ENV_KEYS[3]: "123"})
    with pytest.raises(ValueError, match="absolute and single-line"):
        renderer.render_config()


def test_rejects_ambiguous_delivery_configuration(monkeypatch, tmp_path):
    monkeypatch.setenv(ENV_KEYS[0], "https://alerts.example.test/ingest")
    monkeypatch.setenv(ENV_KEYS[2], str(tmp_path / "token"))
    monkeypatch.setenv(ENV_KEYS[3], "123")
    with pytest.raises(ValueError, match="either Telegram or a webhook"):
        renderer.render_config()


def test_invalid_config_does_not_replace_existing_file(monkeypatch, tmp_path, capsys):
    output = tmp_path / "alertmanager.yml"
    output.write_text("previous-valid-config")
    monkeypatch.setenv(ENV_KEYS[3], "123")
    monkeypatch.setattr("sys.argv", [str(SCRIPT), "--output", str(output)])
    assert renderer.main() == 2
    assert output.read_text() == "previous-valid-config"
    assert "requires both" in capsys.readouterr().out
