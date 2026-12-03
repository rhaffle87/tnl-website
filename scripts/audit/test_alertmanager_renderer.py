"""Keep alert routing explicit and credentials outside the rendered configuration."""

import importlib.util
from pathlib import Path

import pytest
import yaml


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


def test_default_does_not_invent_a_receiver():
    config = yaml.safe_load(renderer.render_config())
    assert config["route"]["receiver"] == "no_delivery_configured"
    assert config["receivers"] == [{"name": "no_delivery_configured"}]


def test_webhook_remains_compatible(monkeypatch, tmp_path):
    token_file = str(tmp_path / "webhook-token")
    monkeypatch.setenv(ENV_KEYS[0], "https://alerts.example.test/ingest")
    monkeypatch.setenv(ENV_KEYS[1], token_file)
    config = yaml.safe_load(renderer.render_config())
    receiver = config["receivers"][0]
    assert config["route"]["receiver"] == receiver["name"] == "operator_webhook"
    webhook = receiver["webhook_configs"][0]
    assert webhook["send_resolved"] is True
    assert webhook["http_config"]["authorization"]["credentials_file"] == token_file


@pytest.mark.parametrize("chat_id", ["12345678", "-1001234567890", str(-(2**63)), str(2**63 - 1)])
def test_telegram_uses_token_file_and_plain_text(monkeypatch, tmp_path, chat_id):
    token_file = tmp_path / "bot-token"
    sentinel = "private-fixture-value-that-must-not-be-rendered"
    token_file.write_text(sentinel)
    monkeypatch.setenv(ENV_KEYS[2], str(token_file))
    monkeypatch.setenv(ENV_KEYS[3], chat_id)
    text = renderer.render_config()
    config = yaml.safe_load(text)
    assert config["route"]["receiver"] == "operator_telegram"
    telegram = config["receivers"][0]["telegram_configs"][0]
    assert telegram["bot_token_file"] == str(token_file)
    assert "bot_token" not in telegram
    assert sentinel not in text
    assert telegram["chat_id"] == int(chat_id)
    assert telegram["send_resolved"] is True
    assert telegram["parse_mode"] == ""
    assert "Annotations.summary" in telegram["message"]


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
