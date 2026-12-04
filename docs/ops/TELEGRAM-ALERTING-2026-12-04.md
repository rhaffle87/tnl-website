# Telegram Channel activation, 4 December 2026

CT 117 activated `operator_telegram` at **2026-12-04 12:37:18 UTC**
(19:37:18 WIB). The bot identity, channel type and posting permission were verified
through Telegram before configuration. The token and numeric destination remain
in private server files; this record contains neither.

## Verified activation

- Native Alertmanager 0.26 validation passed as the `prometheus` user.
- The renderer was taken from commit `51343be430fbd3730509bfcd6277c796b9af92ab`.
  Its exact LF artifact SHA256 is
  `07c37ec3351479e19bdd79707d6f3c0a4994832667c27958874724c51b2f114f`.
- The active receiver is `operator_telegram`, with `send_resolved: true` and plain
  text messages. Runtime configuration matched the validated candidate.
- Alertmanager readiness and successful reload were verified. Prometheus,
  Grafana and the blackbox exporter remained unchanged and active.
- The retained protected rollback snapshot is
  `/var/lib/tnl-monitoring/alerting-rollbacks/20261204T123626Z-f0243df03c92-telegram-channel`.

The installed renderer initially supported only webhook delivery. The scoped
activation updated that renderer and Alertmanager's private environment/drop-in;
it did not reinstall the monitoring stack or deploy the website application.

An earlier attempt triggered a verified rollback because a post-start guard
expected the raw YAML layout. Alertmanager's status API serializes parsed
configuration, omitting empty `parse_mode` and placing `send_resolved` after a list
marker. An isolated native probe reproduced the difference. The corrected guard
keeps raw candidates strict while accepting the normalized API representation.
The subsequent activation passed. Eighteen isolated controller tests and 56
renderer tests passed; these tests are separate from channel receipt evidence.

## Delivery test

One bounded informational `TNLDeliverySmoke` alert was submitted through the local
Alertmanager API at **12:37:29 UTC**. At **12:39:07 UTC**, the Telegram notification
counter had increased by one, with zero failed notifications. The same alert was
resolved at **12:39:27 UTC**, and the active synthetic-alert count became zero.
At **12:46:41 UTC**, both local submissions had returned HTTP 200. The Telegram
notification counter had increased by **two**, with **zero failures** and no
active synthetic alerts. This includes the configured five-minute interval for
the resolved notification. All four monitoring services remained active, and
Prometheus reported **12/12 active targets up**.

**The operator explicitly confirmed both FIRING and RESOLVED messages in the
intended channel.** The private smoke record was then marked
`channel_delivery_confirmed`, after rechecking that no synthetic alert was active.
This completes the end-to-end channel delivery test; counters remain supporting
evidence rather than the basis for the receipt claim.
Sanitized machine-readable checks are recorded in the
[activation evidence](../audit/2026-12-04/telegram-channel-activation.json).

The status normalization behavior is defined by upstream v0.26
[status handling](https://github.com/prometheus/alertmanager/blob/v0.26.0/api/v2/api.go#L169),
[configuration serialization](https://github.com/prometheus/alertmanager/blob/v0.26.0/config/config.go#L314)
and [Telegram configuration](https://github.com/prometheus/alertmanager/blob/v0.26.0/config/notifiers.go#L749).
