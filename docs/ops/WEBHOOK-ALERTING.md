# HTTPS webhook operational alerts

Alternative as of **4 December 2026**: the operator selected
[Telegram Channel alerting](TELEGRAM-ALERTING.md) after briefly choosing HTTPS
webhook. The instructions below describe the supported webhook alternative;
they do not enable the currently selected channel.

An earlier read-only inspection on 4 December found CT 117 Alertmanager ready on
loopback port 9093, with the `no_delivery_configured` route and no
`/etc/tnl/alertmanager.env`. No live route was changed or delivery test sent during
that inspection. This is historical evidence, not a fresh health check.

## Receiver and private configuration

Choose an operator-controlled HTTPS endpoint that accepts Alertmanager's generic
webhook JSON payload. An arbitrary chat service's incoming webhook may require a
different payload; use a compatible receiver or adapter in that case. Confirm the
intended destination before enabling delivery. The renderer does not create a
receiver service or choose its audience.

On CT 117, create `/etc/tnl` as a root-owned protected directory if absent. Store
the following configuration in `/etc/tnl/alertmanager.env`, owned by root with mode
`0600` (the installer also accepts `0400`):

```dotenv
TNL_ALERTMANAGER_WEBHOOK_URL=https://alerts.example.test/alertmanager
```

Replace this example privately with the actual destination. Keep token-bearing
URLs out of Git, issues, release notes, transcripts and command-line arguments.
The environment file uses systemd `EnvironmentFile` syntax; do not execute it as
a shell script. Remove both Telegram settings from the active environment:
`TNL_ALERTMANAGER_TELEGRAM_BOT_TOKEN_FILE` and
`TNL_ALERTMANAGER_TELEGRAM_CHAT_ID`. The renderer rejects mixed channels.

If the receiver requires bearer authentication, add only its file path:

```dotenv
TNL_ALERTMANAGER_BEARER_TOKEN_FILE=/etc/prometheus/secrets/alertmanager-webhook-bearer
```

Enter the token through a private terminal/editor. Store it as a regular file
owned by `root:prometheus`, mode `0640`, beneath a `root:prometheus` directory with
mode `0750`. The `prometheus` service account must be able to read it. Omit this
setting when authentication does not use a bearer token. The renderer includes
the token-file path in YAML, while the token value stays in the protected file.
The rendered YAML contains the webhook URL and must also remain private.

Use ASCII hostnames (punycode for internationalized names), bracket IPv6
addresses, and use ASCII digits for ports. Percent escapes in paths and queries
must contain two hexadecimal digits. Host syntax and URL encoding are validated
before rendering; native `amtool` validation remains mandatory.

## Controlled activation and rollback

Use a scoped configuration change on CT 117. Do not rerun the whole monitoring
installer merely to change the notification channel.

1. Record the installed renderer, service unit, drop-ins, effective route and
   current configuration. Make a new protected snapshot, including the private
   environment if present; record absent files as absent. Preserve older
   snapshots. Compare hashes before applying the change so concurrent edits are
   detected. Use the reviewed committed renderer if an update is needed.
2. Render a candidate using the private environment without printing its values.
   Validate it with the installed `prometheus-amtool check-config` (Alertmanager
   0.26); this validates configuration without sending a notification. Confirm
   optional bearer-file readability as `prometheus`. A passing configuration
   check does not establish receiver compatibility or delivery.
   Prepare environment changes in a root-owned `0600` temporary file within
   `/etc/tnl`, validate that protected candidate through the same systemd
   environment-loading path, then atomically rename it to `alertmanager.env`.
   Do not truncate or edit the active file in place. Immediately before the
   rename, recheck the original environment hash (or its recorded absence).
   Record the installed file's new hash. Restart only after the rename completes.
3. Enable a drop-in for `tnl-alertmanager.service` containing
   `EnvironmentFile=/etc/tnl/alertmanager.env` in its `[Service]` section. Run
   `systemctl daemon-reload` and restart only `tnl-alertmanager.service`. Its
   existing startup commands render and validate the runtime configuration.
4. Check service health, loopback readiness, the effective `operator_webhook`
   route, `send_resolved: true` and
   `alertmanager_config_last_reload_successful == 1`. Inspect configuration and
   logs privately; record sanitized results rather than endpoint/token values.
5. If startup, readiness or route verification fails, restore the captured
   renderer/unit/drop-ins and environment, respecting previously absent files.
   Reload systemd, restart the service, and verify the previous route and
   readiness. Keep snapshots and unrelated monitoring services intact.
   Before restoring **each** renderer, unit, drop-in or environment file, compare
   its current hash or absence with the expected post-activation state, including
   files this activation created. If any differs, stop automatic rollback and
   preserve both versions for operator reconciliation; never overwrite a
   concurrent edit. Restore matching files atomically and remove newly created
   files only when their current hashes still match this activation. Recheck
   unchanged files too. Recheck again immediately before replacement under the
   same exclusive maintenance lock used by activation; all operators must use
   that lock, because an isolated hash check does not prevent a later race.

## Firing and resolved delivery test

Once the intended endpoint is configured, submit one informational
`TNLDeliverySmoke` alert through the local
`http://127.0.0.1:9093/api/v2/alerts` endpoint. Use a unique non-secret run label
and `instance` value so the smoke test has its own notification group. Include
only a plain synthetic summary, with no participant data, credentials or logs.
Set a bounded future expiry long enough for the delivery checks.

Allow the configured `group_wait: 30s` and confirm the actual receiver processed
the firing payload. Resolve that same alert using identical labels and an
`endsAt` in the past. Allow the configured `group_interval: 5m` for the resolved
notification and confirm its processing at the receiver too. Check that no
synthetic alert remains firing afterward.

Record API acceptance, notification/failed-notification counter deltas, and
receiver-side acknowledgement for both states without publishing the destination
or bearer token. API acceptance, a configuration check or a notification counter
alone does not prove the intended receiver processed the alert. A direct POST to
the external receiver does not test Alertmanager routing.

If webhook is selected again, activation requires the private endpoint and both
deliveries to be verified. Keep it recorded as an alternative while Telegram
Channel remains selected; checked-in support does not establish live activation.
