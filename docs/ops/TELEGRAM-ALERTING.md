# Telegram operational alerts

> Superseded on 4 December 2026: the operator selected [HTTPS webhook alerting](WEBHOOK-ALERTING.md). The Telegram instructions and 3 December status below are historical; do not use them to activate the currently selected channel.

Status on 3 December 2026: Telegram is the selected operator channel. Renderer
unit tests and native Alertmanager 0.26 configuration validation pass. No real
bot token, target chat or delivery environment is configured; no real Telegram
message has been sent by these checks.

## Private configuration on the monitoring node

Use an operator-owned Telegram bot created with BotFather. Start the bot in the
intended chat (or add it to the intended group) and obtain that chat's numeric ID.
Negative IDs are supported for groups. Verify that the chat is the intended
operational audience before enabling delivery. Do not put bot tokens in Git,
issues, release notes, chat transcripts or command-line arguments.

Store the token as a regular file at
`/etc/prometheus/secrets/telegram-bot-token`, owned by `root:prometheus`, mode
`0640`, beneath a `root:prometheus` directory with mode `0750`. The Alertmanager
service runs as `prometheus` and must be able to read it. Enter the token using a
private terminal/editor; it is not a URL and is not included in rendered YAML.

Create `/etc/tnl/alertmanager.env`, owned by root with mode `0600`, containing:

```dotenv
TNL_ALERTMANAGER_TELEGRAM_BOT_TOKEN_FILE=/etc/prometheus/secrets/telegram-bot-token
TNL_ALERTMANAGER_TELEGRAM_CHAT_ID=<operator-confirmed-numeric-chat-id>
```

Replace the placeholder locally before validation. Do not configure the webhook
variables at the same time: the renderer rejects ambiguous or incomplete routes.
If `/etc/tnl` is missing, create it as a root-owned protected directory first.
The environment file contains a token-file path, not the token value.

## Controlled activation

1. Use the committed `scripts/monitoring/render-alertmanager-config.py`, snapshot
   the installed renderer/unit/drop-in and current configuration, and compare
   their baseline before changing anything. Do not reinstall the monitoring stack
   merely to enable a recipient.
2. Render a candidate using the private environment and validate it with the
   installed `prometheus-amtool check-config`. Confirm token-file readability as
   the `prometheus` user. Do not print the complete private environment.
3. Enable a systemd drop-in for `tnl-alertmanager.service` with
   `EnvironmentFile=/etc/tnl/alertmanager.env`, run `systemctl daemon-reload`, and
   restart only that service. Its startup commands render and validate config.
4. Confirm readiness on loopback port 9093, the `operator_telegram` route, and
   `alertmanager_config_last_reload_successful == 1`. If startup fails, restore
   the previous renderer/drop-in and restart the previous configuration.

## Firing and resolved delivery test

After the operator confirms the audience, submit one explicitly named
`TNLDeliverySmoke` informational alert to the local `/api/v2/alerts` endpoint.
Use a unique non-secret run label, a short future expiry and a plain summary;
do not include participant data, credentials or arbitrary logs. Allow the
configured 30-second group wait, confirm the firing message in the actual chat,
then resolve that same alert and confirm the resolved message as well.

Record notification/failed-notification counter deltas, the API acceptance
result and receiver-side acknowledgement without publishing the chat ID or bot
token. API acceptance or a successful config check alone does not prove delivery.
Do not bypass routing with a direct Telegram API call and describe that as an
Alertmanager integration test. No synthetic alert should remain firing afterward.

## Current boundary

Until the bot token and chat ID are privately configured and both messages are
confirmed, alert delivery remains **awaiting operator configuration**. Existing
Prometheus alert evaluation and the explicit no-delivery route remain unchanged.

The installed-version configuration reference is the upstream
[Alertmanager v0.26 Telegram configuration](https://github.com/prometheus/alertmanager/blob/v0.26.0/config/notifiers.go).
