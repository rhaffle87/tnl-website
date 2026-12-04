# Telegram Channel operational alerts

Selected channel on **4 December 2026**: a Telegram Channel for the TNL team,
replacing the same day's HTTPS webhook selection. CT 117 activated the verified
channel destination at **12:37 UTC** with `send_resolved: true`; native validation,
runtime checksums and service health passed. The operator confirmed receipt of
both FIRING and RESOLVED test messages in the intended channel, with no active
synthetic alert remaining. See the [activation evidence](TELEGRAM-ALERTING-2026-12-04.md).
[HTTPS webhook](WEBHOOK-ALERTING.md) remains an alternative.

A pre-activation 4 December CT 117 inspection confirmed an active service with the
`no_delivery_configured` route, without the private environment or bot-token file.
A numeric-channel fixture passed installed Alertmanager 0.26 configuration
validation with `send_resolved: true`; it sent no notifications and does not
establish real delivery.

## Create the team channel and bot

1. Create a private Telegram Channel, for example **TNL Ops Alerts**. Confirm its
   intended team audience; this channel will receive operational alerts.
2. Open the official [BotFather](https://t.me/BotFather)
   and use `/newbot`. Choose a bot name and username, then store its token
   privately on CT 117 as described below.
3. Add the bot to the channel as an administrator with **Post messages**
   (`can_post_messages`). Leave unrelated optional permissions off; alert posting
   does not require promoting administrators or managing subscribers. See the
   [Telegram administrator permissions](https://core.telegram.org/bots/api#chatadministratorrights).
4. Invite all intended team members and ask them to enable channel notifications
   on their devices. Channel membership does not ensure notifications are unmuted.
5. Confirm the channel's numeric ID, commonly beginning with `-100`. A channel
   name/link identifies the intended destination but is not the configured ID.
   Once the private token is ready and the bot is added, the operator or agent can
   use that bot's Telegram API access to resolve and verify the channel ID. A
   third-party ID bot is not required; do not guess an ID from a name or link.

The installed Alertmanager 0.26 `chat_id` field is an integer, so configure the
verified numeric ID rather than an `@username`. Do not put bot tokens in Git,
issues, release notes, chat transcripts or command-line arguments.

## Private configuration on the monitoring node

Store the token as a regular file at
`/etc/prometheus/secrets/telegram-bot-token`, owned by `root:prometheus`, mode
`0640`, beneath a `root:prometheus` directory with mode `0750`. The Alertmanager
service runs as `prometheus` and must be able to read it. Enter the token using a
private terminal/editor; it is not a URL and is not included in rendered YAML.

Create `/etc/tnl/alertmanager.env`, owned by root with mode `0600`, containing:

```dotenv
TNL_ALERTMANAGER_TELEGRAM_BOT_TOKEN_FILE=/etc/prometheus/secrets/telegram-bot-token
TNL_ALERTMANAGER_TELEGRAM_CHAT_ID=<operator-confirmed-numeric-channel-id>
```

Replace the placeholder locally before validation. Remove
`TNL_ALERTMANAGER_WEBHOOK_URL` and `TNL_ALERTMANAGER_BEARER_TOKEN_FILE` from the
active environment: the renderer rejects mixed channels. If `/etc/tnl` is missing,
create it as a root-owned protected directory first. The environment file uses
systemd `EnvironmentFile` syntax and contains a token-file path, not the token
value; do not execute it as a shell script.

## Controlled activation

1. Use the committed `scripts/monitoring/render-alertmanager-config.py`. Make a
   new protected snapshot of the installed renderer/unit/drop-ins, private
   environment if present, and current configuration; record absent files as
   absent. Compare their baseline before changes and preserve older snapshots.
   Do not reinstall the monitoring stack merely to enable a recipient.
2. Render a candidate using the private environment and validate it with the
   installed `prometheus-amtool check-config`. Confirm token-file readability as
   the `prometheus` user. Do not print the complete private environment.
3. Enable a systemd drop-in for `tnl-alertmanager.service` with
   `EnvironmentFile=/etc/tnl/alertmanager.env`, run `systemctl daemon-reload`, and
   restart only that service. Its startup commands render and validate config.
4. Confirm readiness on loopback port 9093, the `operator_telegram` route,
   `send_resolved: true` and `alertmanager_config_last_reload_successful == 1`.
   If startup or verification fails, restore the captured renderer/unit/drop-ins
   and environment, respecting previously absent files. Reload systemd, restart
   the service, and verify the previous route and readiness. Record sanitized
   results without token values or the private destination.

## Firing and resolved delivery test

After the operator confirms the audience, submit one explicitly named
`TNLDeliverySmoke` informational alert to the local `/api/v2/alerts` endpoint.
Use a unique non-secret run label and `instance` value so the test has its own
notification group. Set a bounded future expiry long enough for both checks and
include only a plain summary, without participant data, credentials or logs.
Allow the configured `group_wait: 30s` and confirm the firing message in the
actual team channel. Resolve that same alert using identical labels and an
`endsAt` in the past. Allow the configured `group_interval: 5m` and confirm the
resolved message in the channel too.

Record notification/failed-notification counter deltas, the API acceptance
result and channel-side acknowledgement without publishing the channel ID or bot
token. API acceptance or a successful config check alone does not prove delivery.
Do not bypass routing with a direct Telegram API call and describe that as an
Alertmanager integration test. No synthetic alert should remain firing afterward.

## Current boundary

The bot token and numeric channel ID are privately configured, and the latest
verified route is `operator_telegram`. Configuration activation and the delivery
test are complete: **the operator confirmed both channel-side messages**. This
confirms delivery to the channel; each team member controls their device's
notification settings.

The installed-version configuration reference is the upstream
[Alertmanager v0.26 Telegram configuration](https://github.com/prometheus/alertmanager/blob/v0.26.0/config/notifiers.go).
