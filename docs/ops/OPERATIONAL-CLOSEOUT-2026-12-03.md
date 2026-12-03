# Operational closeout - 3 December 2026

This follow-up supersedes the earlier Cloudflare permission-blocked status.
The installed frontend/backend application remains `aacd54f`; this is an
operational and repository-maintenance update, not a new web application deployment.

## Closed: legacy Cloudflare cache

The connected Cloudflare MCP accepted the exact-URL `purge_cache` operation after
the operator updated token permissions. Twelve URLs were purged: six stable SVG
assets and their six previously checked release-query variants. No purge-all,
DNS change or WAF change was performed.

Public verification at **13:11:51 WIB** checked each URL twice. All 12 returned
HTTP 200 and `Cache-Control: public, max-age=3600, must-revalidate`; none retained
`immutable`. Initial requests were MISS, followed by HIT on most second requests.
This verifies the named CDN cache keys, not deletion of prior browser-local caches.

## Closed: dedicated read-only database backup connection

At **13:23:20 WIB**, the scheduled dump configuration switched from the application
account to `tnl_backup_dump`, authenticated in `admin`, with only `read` on `tnl`.
Connection privilege inspection confirmed no database write privileges. The
existing application account and the pre-existing broader backup/monitor account
were left unchanged, avoiding changes to their unknown consumers.

- Root-owned active configuration: `/etc/tnl/mongodump.yml`, mode `0600`.
- Protected rollback snapshot: `/var/backups/tnl/.deploy-rollback/backup-reader-20261203T062317Z`.
- Fresh archive: `/var/backups/tnl/db/tnl-db-20261203-132320-GpUHnXMo.archive.gz`.
- Archive: **160565 bytes**; SHA256 `ff239a0b1aa3133885b015ac327ede473b8415719fd3677672e7dd6376046739`.
- Backup service completed successfully, timer remained active, gzip integrity
  passed, and transfer to a local copy outside the repository matched the hash.
- A real authenticated restore to a temporary loopback-only MongoDB instance
  validated **25 collections and 1190 documents**. The temporary instance and
  extraction directory were removed. Production was not the restore destination.

The dump is deliberately limited to the `tnl` database, without an oplog or
administrative-user export. This does not claim replica-set point-in-time recovery
or a full infrastructure disaster-recovery rehearsal. The upstream
[mongodump access requirements](https://www.mongodb.com/docs/database-tools/mongodump/#required-access)
permit database-scoped `read` access for this dump scope.

## Prepared: Telegram alert delivery

Telegram is the operator-selected channel. Commit `ce27af4` adds explicit Telegram
routing using a token-file reference, a nonzero signed 64-bit chat ID, plain-text
messages and firing/resolved notifications. Ambiguous Telegram-plus-webhook and
partial configurations are rejected. No-delivery mode remains the default.

- All **140 audit helper tests** passed, including 21 renderer regressions.
- Ruff, Bash syntax, workflow YAML and repository metadata validation passed.
- The candidate config passed the installed native Alertmanager **0.26** amtool.
- CI also validates generated Telegram config with network access disabled.
- Only local dummy credentials were used for configuration validation.

Live inspection found no `/etc/tnl/alertmanager.env` and no configured Telegram
bot token file. Alertmanager remains active with `no_delivery_configured`.
The new renderer has **not** been installed or activated on production; no real
notification has been sent. Complete the private setup and firing/resolved test
in [Telegram alerting](TELEGRAM-ALERTING.md) before marking delivery operational.
Do not post the token or chat details in a public GitHub issue.

## Completed: GitHub organization of the repository

- Set a factual product description and the production homepage.
- Applied **13 topics** and **11 managed labels**, retaining all 15 existing labels
  (**26 total**). The default branch and repository visibility were not changed.
- Published three retrospectively documented releases with annotated tags:
  `v2026.12.01`, `v2026.12.02`, and latest `v2026.12.03`.
- Read back each remote tag's peeled commit; all point to the original verified
  application SHA. Existing application history was not rewritten.
- GitHub publication timestamps remain **3 December 2026**. Version dates identify
  original deployment days. Notes retain historical test failures/limitations.
- Added the root [changelog](../../CHANGELOG.md), source-controlled metadata manifest,
  future release-note categories and [maintenance policy](REPOSITORY-MAINTENANCE.md).
- No backup archive, credentials or participant records were attached to a release.

The feature branch and main have diverged. Integration must follow protected PR
checks; metadata publication is not evidence that main has been updated or that
unrelated main-branch changes have been tested together with this branch.

## Evidence and remaining operator action

Sanitized [machine-readable evidence](../audit/2026-12-03/operational-closeout-evidence.json)
records the operations, native validation, metadata and release read-back.
Raw output and private archives remain outside Git under the local closeout directory.
Historical release records retain their original as-of measurements.

The remaining prerequisite for the requested notification test is an
operator-owned Telegram bot token and confirmed numeric destination chat ID,
configured privately on the monitoring node. Neither recipient nor credentials
are invented. Alert rule evaluation and a healthy service alone do not prove
notification delivery.
