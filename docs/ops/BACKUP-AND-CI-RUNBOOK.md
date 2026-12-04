# Backup, Restore-Drill, CI, and Monitoring Runbook

> Current alert follow-up, 4 December 2026: [Telegram Channel setup and delivery test](TELEGRAM-ALERTING.md) is the selected team channel; [HTTPS webhook](WEBHOOK-ALERTING.md) remains an alternative. The [3 December CDN purge and read-only backup-account closeout](OPERATIONAL-CLOSEOUT-2026-12-03.md) and earlier statuses below are historical.

> Historical follow-up: the [3 December operational closeout](OPERATIONAL-CLOSEOUT-2026-12-03.md) records the successful legacy CDN purge and backup/restore validation after the 2 December failures below. See the [protected-main release](MAIN-RELEASE-2026-12-03.md), [operational safeguards release](OPERATIONAL-RELEASE-2026-12-03.md), and [changelog](../../CHANGELOG.md) for later dated evidence. None of these snapshots establishes present service state or backup freshness.

Scope: the TNL application guests CT 102, CT 103, CT 116, and CT 117. This runbook
distinguishes checked-in procedures from what has actually been installed. A script,
service unit, dashboard, green local test, or CI definition is not proof that a
production host has it enabled or that a backup has been restored successfully.

Source update on **2 December 2026**: authentication, private staging, failed-attempt
metrics, transfer verification and restore metadata parsing were hardened locally.
The **3 December operational closeout** subsequently records installation of a dedicated
read-only dump account, a successful scheduled archive, verified transfer and an isolated
restore of 25 collections / 1,190 documents. That result applies to the recorded archive;
it does not establish point-in-time recovery or a full disaster-recovery rehearsal.

## Historical read-only host check — 2 December 2026

At **15:08 WIB on 2 December 2026**, `scripts/deploy/health-check.ps1` confirmed
the CT 102/103 HTTP and API checks, CT 116 MongoDB port, CT 117 Prometheus/Grafana
ports, and CT 102 upload-temp permissions were healthy. The check exited nonzero
because CT 116's latest database archive was **99.4 hours old**, beyond the 28-hour
freshness limit. CT 103's media archive was 12.6 hours old. A reachable MongoDB
port and a recent media archive do not establish a fresh, restorable database
backup. The later 3 December operational closeout records successful backup and restore
validation. Rerun the read-only checks for current state; neither dated observation
establishes present backup freshness.

## Backup Jobs and Status

The repository includes `tnl-backup-db.timer` and `tnl-backup-media.timer` for the
existing daily jobs. The database job writes compressed MongoDB archives on CT 116;
the media job writes compressed tar archives on CT 103. Their scripts verify the
archive format before replacing `latest` and export timestamp/size metrics to the
node-exporter textfile collector. Retention keeps at least three archives and prunes
archives older than fourteen days. Confirm that the units are installed and enabled
on the actual guests before relying on these source definitions.

Read-only status checks (do not print journal contents, environment files, or backup
payloads):

```powershell
ssh -o BatchMode=yes -o ConnectTimeout=5 root@100.111.32.102 "systemctl is-active tnl-backup-db.timer; systemctl list-timers --all --no-legend tnl-backup-db.timer; systemctl show tnl-backup-db.service -p Result -p ExecMainStatus -p InactiveExitTimestamp --no-pager; stat -Lc 'size=%s mtime=%y' /var/backups/tnl/db/latest.archive.gz"
ssh -o BatchMode=yes -o ConnectTimeout=5 root@100.65.129.8 "systemctl is-active tnl-backup-media.timer; systemctl list-timers --all --no-legend tnl-backup-media.timer; systemctl show tnl-backup-media.service -p Result -p ExecMainStatus -p InactiveExitTimestamp --no-pager; stat -Lc 'size=%s mtime=%y' /var/backups/tnl/media/latest.tar.gz"
```

Prometheus rules alert when a server-side backup timestamp is more than 28 hours
old, when either timestamp metric is absent, and when the edge or backend probes
fail. The revised database job emits `tnl_backup_success=0` on a failed attempt while
retaining the previous successful timestamp and archive. `MongodbBackupFailed` alerts
after one minute at zero. Stale/missing metrics still detect missed jobs/exporters.
Lock contention exits 75 without replacing the running job's metrics. These semantics
require installing the revised script and alert rules. Prometheus cannot observe a
workstation copy unless a separate metric integration is added.

The server-side `.archive.gz` files and the on-demand `scripts/deploy/backup-db.ps1`
`.archive` files are different formats. The former require `--gzip`; the latter do
not. Avoid restoring either into production without a separately approved incident
procedure.

### Protected authentication: prerequisite for the revised scripts

Both the scheduled database job and `scripts/deploy/backup-db.ps1` now require the
server-managed `/etc/tnl/mongodump.yml`. The root service rejects a symlink, another
owner or permissions other than 0400/0600. The job can select another protected path
with `MONGO_BACKUP_CONFIG`; the workstation wrapper accepts `-RemoteConfig` for a
YAML file directly under `/etc/tnl/`.

An administrator must provision the real account through the server's secret-management
procedure. This shows the **shape only**, not working credentials:

    uri: "mongodb://backup_user@127.0.0.1:27017/tnl?authSource=admin"
    password: "<set-only-on-server>"

Match `authSource` and least-privilege permissions to the actual account. The example
does not create accounts or grant roles. Never commit the populated file, print its
contents or put a password in shell history. The workstation wrapper no longer sources
`/root/.tnl-mongo-backup.env` as shell code. **Provision the protected YAML first**
or the pre-deploy backup will fail closed.

[MongoDB documents `--config`](https://www.mongodb.com/docs/database-tools/mongodump/)
for sensitive YAML options starting with Database Tools 100.3.0 and recommends
protecting the file with filesystem permissions. A read-only CT 116 version probe
on 2 December 2026 found `mongodump 100.20.1`; option availability does not prove
the account/config is valid or the production job has recovered.

The scheduled job uses private staging and `flock`, checks non-empty gzip output,
and publishes its archive and latest pointer using same-filesystem renames. Partial
output never enters completed-archive rotation. The service has `UMask=0077` and
`NoNewPrivileges=true`; preserve `ProtectHome` and keep the secret under `/etc/tnl`.
The node-exporter textfile directory must be traversable by the collector; metric
files contain only status/timestamp/size and use mode 0644.

The ad-hoc wrapper downloads into a unique `.partial`, rejects an empty file or
SHA-256 mismatch, then publishes the final uncompressed `.archive`. Remote cleanup
is attempted in `finally`; a cleanup warning needs operator follow-up. Hashes prove
transfer integrity, not recoverability, point-in-time consistency or a valid restore.

Each release needs a fresh authenticated backup and integrity/restore evidence appropriate
to its scope. The 2 December source audit did not provision credentials, grant roles,
execute a backup/restore or reload a service; later backup/restore results are recorded in
the dated closeout and release reports above. External alert delivery remains a separate
check and must not be inferred from a successful backup or healthy monitoring service.

## Legacy Container and Media-Migration Backup Paths

The 2 December follow-up also hardened the source of `scripts/ops/backup.sh`.
It now requires the same protected `MONGO_BACKUP_CONFIG` YAML (default
`/etc/tnl/mongodump.yml`), owned by the executing user with mode 0400/0600. It
does not source `/app/backend/.env`. Set `DB_NAME`, `MEDIA_DIR` and `BACKUP_DIR`
explicitly for the container environment; the default database is `tnl`. Mount the
config through the deployment's secret mechanism, not inside the image or Git.
This source change does not provision a mount or enable a cron job.

The container script requires Bash, GNU core utilities, `flock`, `mongodump`,
`gzip` and `tar`. A private staging directory holds tool diagnostics and partial
archives. Dump failure, invalid gzip or tar creation failure prevents publication
and rotation. Completed files use mode 0600 and unique names. The historical
`db-*.archive` suffix still contains gzip data. Media tar entries are relative to
`MEDIA_DIR`; extract only into an isolated validation directory, never directly to
`/`. A missing media directory emits a warning and produces a database-only backup.
Retention preserves at least three regular archives per type. The database and
media files are renamed separately: this is not an atomic multi-file snapshot or
a guarantee of database/media point-in-time consistency. This legacy path does not
export the CT 116 job's Prometheus metrics.

### Scoped media migration (source candidate, not deployed)

`scripts/ops/migrate-media-to-webp.py` requires a root-owned mode 0400/0600
`/etc/tnl/mongodump.yml` on CT 116 for its pre-migration backup. Before any WebP
upload it takes and validates a private authenticated `tnl` dump. An exact success
acknowledgment is required. Never confuse gzip validity with restore success.

Database inspection and rewriting now use a separate protected JSON connection
file on CT 116: `/etc/tnl/mongosh-migration.json`. It must be a regular non-symlink,
root-owned file with exact mode 0400 or 0600. Its shape is:

```json
{"uri": "mongodb://127.0.0.1:27017/tnl?authSource=admin"}
```

This illustrates the schema only; it does not provide authentication or working
credentials. Provision the authorized connection URI through secret management
with the required database privileges. Do not commit it, print it or pass it through
process arguments. `mongosh --nodb --norc --quiet --file` reads the protected file
inside the generated script; connection/config exceptions emit a fixed diagnostic.
No credential file, database account or grant was provisioned by this audit.

The candidate now:

- Generates an explicit URL allowlist from selected, checksum-verified uploads.
  `--limit` and failed conversions cannot trigger a global `.png` replacement.
- Touches public-content collections only; excludes registrations and API keys.
  External-origin URLs and unrelated paths remain unchanged. Query/hash components
  are preserved for supported local URLs. Nonstandard URL encodings, rich-text
  formats and references outside the collection allowlist still need operator review.
- Streams documents through a cursor and performs leaf `$set` updates guarded by
  their original values. A concurrent edit fails the operation instead of replacing
  the document. Earlier successful updates are not transactionally rolled back.
- Checks both source PNG and WebP SHA-256 values. Uploads use private staging next
  to the source, reject symlinks/non-canonical paths, and publish without overwriting
  a different existing WebP. An identical existing WebP can be reused on retry.
- **Retains PNG originals by default**, including `--apply` and `--skip-db`.
  Thus an aborted rewrite, unsupported reference or partial update retains its PNG
  fallback. `--skip-db` stages WebP only. Existing WebP references are not reverted.
- Provides explicit `--archive-originals` only for operators who have reviewed
  references outside supported URL formats/collections. It cannot be combined with
  `--skip-db`; it archives only after scoped DB verification, rechecks source hashes,
  and refuses an existing archive destination. Never enable it merely to save space.

`--apply --limit N` selects the first N sorted PNGs; retained originals mean this is
not an automatic resumable batch queue. Inspect the selection on each run. Application
writes may continue while migration runs: optimistic guards protect changed URL
leaves, not a transaction or a full snapshot of all other CMS fields.

Tests use tiny fixture archives, an in-memory database double and remapped local
files. The final generated JavaScript also ran in native mongosh 2.14.3 file mode
with lexical fake `Mongo`/`fs`, without real DB connections or reading credentials.
The native shell rejected top-level await; the candidate now uses an async function
wrapper and explicitly awaits cursor/write results. App-host upload/archive shell
payloads passed Linux Bash syntax checks only, not a live file transfer.

**Do not run this against production until the operational release gate is met:**
protected config provisioned, fresh real backup and isolated restore verified,
authorized DB access tested, and rollback/reference review completed. Git Bash does
not establish native Linux ownership, hard-link atomicity or locking semantics.
No backup, migration, restore, service install/reload or production file transfer
was executed during this audit.

## Workstation Copy

`scripts/ops/pull-latest-backups.ps1` downloads both `latest` archives over SSH with
`BatchMode`, bounded connection/keepalive options, and remote integrity-command timeouts.
It rejects backups older than 30 hours or more than five minutes in the future,
checks source and local size plus SHA-256, validates gzip and tar integrity, and
rejects unsafe media archive paths and special files. It only advances local latest
copies after validation and writes
`backups/offsite/latest-backups.json` as a metadata manifest. The manifest contains
timestamps, sizes, hashes, source guest addresses, and archive filenames, not backup
contents.

The read-only pull completed successfully on 2026-11-27T18:20:17Z. The CT 116 database
archive was 99,620 bytes with SHA-256
`05e69350bdcbb0ca13b0b3a9c7cad5ffccf0af96689f32922ecc814a004804ff`; the CT 103 media
archive was 53,749,692 bytes with SHA-256
`347bbba62d0b6e917941b2f592c2e499872a821fc2e07162b42239a0629d685b`. Both source
archives passed freshness and integrity checks, and the downloaded copies matched.
No remote backup files were modified.

Run a pull manually from the repository root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\ops\pull-latest-backups.ps1
```

To register the optional daily Windows Task Scheduler task, first inspect the plan;
registration requires the explicit `-Execute` switch:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\ops\install-offsite-backup-task.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\ops\install-offsite-backup-task.ps1 -Execute
```

The task uses the current Windows identity, runs only during an interactive logged-on
session, stores no password, and requires Tailscale and SSH to be available. The
task was registered on the operator workstation on 2026-11-28 for 05:00 local time;
At the 28 November 2026 inspection, Task Scheduler reported it ready with its first
run due on 29 November 2026. This historical observation does not establish whether
it subsequently ran; the latest pull evidenced here remains the 27 November manual run.
`backups/offsite/` is a workstation copy, not an immutable or geographic off-site
backup; copy it to an independently managed encrypted backup destination to protect
against workstation loss. Protect the workstation volume because backup archives may
contain personal data.

## Isolated Restore Drill

The repository's restore drill is deliberately local and isolated. It validates both
archives, extracts media only into a unique temporary directory, and restores the
database into a uniquely named database in a temporary MongoDB container with
`--network none`, a read-only archive mount, no published port, and tmpfs data. It
does not accept a production connection string, does not use `--drop`, and removes
the container and temporary media directory when finished.

Example command (run only on an operator workstation with Docker available):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\ops\restore-drill.ps1 `
  -DatabaseArchive backups\offsite\latest-db.archive.gz `
  -MediaArchive backups\offsite\latest-media.tar.gz
```

A separate isolated restore validation was completed against the scheduled archives.
The CT 116 database archive restored into a temporary MongoDB instance on port 19434
under a scratch database, yielding 22 non-system collections and 952 documents. The
CT 103 media archive extracted to scratch as 159 files totaling 54,926,445 bytes; all
file hashes matched, and the temporary database and extracted files were cleaned.
No production database was mutated. This validation was separate from the
`restore-drill.ps1` wrapper, which was syntax checked but not executed. Production
disaster recovery is intentionally not automated by this drill.

Use Python 3.12 or later for the restore wrapper's explicit `tarfile` data filter.
The wrapper validates paths/types, retains a single-line native result as an array
and bounds cleanup to its generated temporary directory. New tests replace Docker
with a local function and use tiny fixture archives; passing them is not proof that
a real MongoDB archive was restored.

## Monitoring and Alert Routing

The checked-in Prometheus config now defines:

- Node-exporter targets and server backup freshness metrics.
- A CT 102 Nginx-exporter target on port 9113, exposed through an Nginx proxy that
  allows only CT 117's Tailscale address.
- Redis metrics from CT 103 and a local blackbox exporter on CT 117 port 9115 probing
  CT 103 `/api/health`, CT 102 `/api/health`, and the public site. The application
  health endpoint reports the Redis limiter dependency as well as application/DB
  readiness.
- A local Alertmanager endpoint on CT 117 port 9093.

The default Alertmanager configuration intentionally has no delivery endpoint. It
does not invent an email address or send webhook notifications. To enable webhook
delivery after an operator configures the root-only `/etc/tnl/alertmanager.env` on
CT 117, the deployment hook has a separate explicit switch. It accepts
`TNL_ALERTMANAGER_WEBHOOK_URL` and optionally
`TNL_ALERTMANAGER_BEARER_TOKEN_FILE`; the token value remains in the protected file
and is not stored in this repository or passed as a command-line argument.

Telegram Channel is the operator-selected team destination as of 4 December 2026.
Follow the [channel setup, activation and rollback procedure](TELEGRAM-ALERTING.md)
for a scoped change to an existing installation. CT 117 activated
`operator_telegram` at 12:37 UTC on 4 December; native validation and health passed.
HTTPS webhook remains an alternative. The operator confirmed both channel-side
test messages, and no synthetic alert remains active; see the
[activation evidence](TELEGRAM-ALERTING-2026-12-04.md).

The monitoring stack was installed on CT 117, and CT 102 exporter access was hardened
on 2026-11-28. At verification, Prometheus reported 12/12 targets up; Prometheus,
Grafana, Alertmanager, and the blackbox exporter were active. Grafana listens on
CT 117's Tailscale address `100.114.215.48:3000`, not loopback, so its health check
must use that address. At that 28 November verification, Alertmanager had no external
delivery endpoint. The 2 December audit did not establish working delivery; confirm
both fired and resolved notifications before relying on a recipient configuration.

The CT 102 exporter service runs as `prometheus` and binds only to `127.0.0.1:9114`.
Nginx exposes the metrics proxy at `100.102.105.77:9113` and permits only CT 117
(`100.114.215.48`). The CT 117 scrape returned `nginx_up`; a direct request from CT
103 returned HTTP 403. The public site and edge API health check both returned HTTP
200. Debian's package-default exporter unit is disabled; the other legacy unit is
not installed. The guarded rollback snapshot was removed after both access probes
passed.

`scripts/monitoring/deploy-monitoring.ps1` is plan-only by default. The regular
`-Execute` path installs/validates CT 117 monitoring configuration and Grafana
provisioning. To deploy or re-verify only the edge exporter without restarting CT
117 services or Grafana, use the exporter-only mode:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\monitoring\deploy-monitoring.ps1 `
  -Execute -InstallNginxExporter -ExporterOnly
```

This mode snapshots CT 102's managed files and service states, checks the scrape from
CT 117, requires HTTP 403 from CT 103, then removes its rollback snapshot. Do not pass
`-EnableAlertDelivery` unless a separately authorized recipient/endpoint is configured.

Safe readiness checks include:

```powershell
ssh -o BatchMode=yes -o ConnectTimeout=5 root@100.114.215.48 "systemctl is-active prometheus grafana-server tnl-alertmanager.service tnl-blackbox-exporter.service; curl -fsS --max-time 4 http://127.0.0.1:9090/-/ready; curl -fsS --max-time 4 http://127.0.0.1:9093/-/ready"
ssh -o BatchMode=yes -o ConnectTimeout=5 root@100.114.215.48 "curl -fsS --max-time 4 http://100.114.215.48:3000/api/health"
ssh -o BatchMode=yes -o ConnectTimeout=5 root@100.102.105.77 "systemctl is-active nginx tnl-nginx-exporter.service; ss -ltn | awk 'NR==1 || /:9113 |:9114 /'; nginx -t"
ssh -o BatchMode=yes -o ConnectTimeout=5 root@100.114.215.48 "curl -fsS --max-time 4 http://100.102.105.77:9113/metrics | grep -q nginx_up"
ssh -o BatchMode=yes -o ConnectTimeout=5 root@100.65.129.8 "curl --silent --max-time 4 --output /dev/null --write-out %{http_code} http://100.102.105.77:9113/metrics"
```

To inspect scrape health without dumping application payloads, query Prometheus's
target API and retain only job, instance, health, and sanitized error status fields.
Do not inspect or print application response bodies, guest environment files, or
backup payloads as part of routine verification.

## CI and Live Smoke

`.github/workflows/ci.yml` runs on pushes and pull requests for `main` and `develop`,
and on manual dispatch. It uses read-only GitHub token permissions, pinned action
commits, Python 3.11/3.12 hash locks, `npm ci`, dependency audits, Docker image builds,
monitoring-config validation, a disposable Compose startup with volume cleanup, and
a separate Mongo 7 service for `scripts/test/verify_mongo_workflows.py`. That harness
requires the explicit `TNL_INTEGRATION_MONGO_URL`, creates a fresh generated
`tnl_integration_<uuid>` database, uses multiple OS processes against real MongoDB,
and removes only the database it owns. It does not load `.env` or connect to a
production database.

Python resolver inputs are `backend/requirements.in` and
`backend/requirements-dev.in`. `backend/requirements.txt` is the full transitive
production lock with hashes consumed by Docker and deployment tooling.
`backend/requirements-dev.txt` and `backend/requirements-dev-py312.lock` are full
hash locks for CI/test Python 3.11 and 3.12 respectively. Install using
`python -m pip install --require-hashes -r <lockfile>`. Docker base images and
Compose Mongo/Redis images are pinned to registry digests; Dependabot monitors image,
Python, npm, and GitHub Action updates.

To update these lock artifacts, change the `.in` inputs deliberately, run the pinned
resolver from `backend/`, review the dependency diff, then test both interpreter locks:

```bash
uv pip compile requirements.in --python-version 3.11 --universal --generate-hashes --no-header --output-file requirements.txt
uv pip compile requirements-dev.in --python-version 3.11 --universal --generate-hashes --no-header --output-file requirements-dev.txt
uv pip compile requirements-dev.in --python-version 3.12 --universal --generate-hashes --no-header --output-file requirements-dev-py312.lock
```

`requirements-dev.in` constrains its production set with `requirements.txt`, keeping
CI and Docker on the same production dependency versions.

`.github/workflows/live-smoke.yml` runs on its daily schedule or manual dispatch. It
checks HTTP status, critical browser console errors, and broken images on each public
route without submitting forms or changing server data. Neither workflow contains
SMTP/webhook notification configuration; GitHub account notifications remain under
GitHub's own settings.

Compose startup and container image builds were not part of these checks. The separate
isolated restore validation is recorded above. Hosted CI has not run the new uncommitted
workflows; a push or pull request is required to trigger those hosted checks. No commit,
push, branch-protection change, deployment, or external notification was made.
