# Protected-main release - 3 December 2026

## Identity and scope

Application **`9e57a7f1a4450395840242652a24b15480c085f6`**, release
`main-20261203-9e57a7f1a445`, was installed at **14:45:13 WIB / 07:45:13 UTC**.
CalVer tag `v2026.12.03.1` identifies this application, not later documentation.
It replaces `aacd54f9adc87f3d80fb240bf2b6c2ce433ea31c`.

The `frontend-dist` artifact came directly from exact-source
[CI run 47058011321](https://github.com/rhaffle87/tnl-website/actions/runs/47058011321),
with all ten jobs successful: Python 3.11/3.12, frontend, dependency security,
repository guards, monitoring, MongoDB, Docker and Compose integration. It was
built using Node 26 and Motion 14.14.0, not the workstation's Node 22 builder.

Inspection found that all 41 runtime Python files already matched main after
CRLF/LF normalization, and all 47 locked runtime package versions were installed,
including bcrypt 5.0.0. Installation therefore changed only frontend assets and
backend `requirements.in` / `requirements.txt` metadata. No Python source,
runtime package, service, environment, Nginx configuration or schema was changed.
The backend was not restarted. After installation, 45 raw source/configuration
hashes, the service start state and all 88 installed distributions were preserved.

## Backup and rollback

Fresh archive: `tnl-db-20261203-144333-mcjyXBr7.archive.gz`, **160,283 bytes**.
SHA256: `3f44786e4c3370eb1d1df871d1624b926cdf4041e4fd08a868ee55f29017d5ff`.
The immutable filename was resolved and checksum-checked; the mutable `latest`
symlink is not the recorded restore target. Gzip integrity and private transfer
checksums passed. Existing dedicated read-only dump credentials were reused.

Snapshot: `/opt/tnl/.deploy-rollback/main-20261203-9e57a7f1a445`, containing the
previous frontend, requirement metadata, venv and private configuration. Previous
snapshots were retained. The file-install routine was exercised in a separate
shadow directory: apply candidate, apply snapshot, then verify **1,741 original
files**. This was an isolated filesystem rehearsal, not a production rollback.

The new backup was restored into a separate authenticated MongoDB on loopback
27018: **25 collections, 1,190 documents**, all collection validations successful.
The temporary instance/data were removed; production was not the restore target.

Artifact SHA256:
`0f368e05f3d0bf4c52e62175ce1960344f559a7f9bc0d7ef75dae5e139c74649`.
All **95 installed hashes** matched. Old hashed assets remain available for
clients retaining an older HTML/service-worker version.

## Browser and boundary checks

Candidate and production each passed twelve portal profiles: EN/ID, mobile
320/390, tablet 768/1024 and desktop 1440, with light/dark variants. Two login
profiles, desktop/mobile, passed on each environment. Portal heading, hero,
viewport/facts placement, registration section, responsive columns, home and
enlarged desktop text/keyboard navigation were checked. Desktop/mobile
screenshots were inspected. No JavaScript errors or horizontal overflow occurred.

All non-read browser requests were blocked, including two attempts per production
portal profile. No test registration, CMS content mutation or production login
was submitted. Authenticated CMS create/duplicate/publish scenarios passed using
isolated CI fixtures. Live login checks cover redirect, password controls, target
size and layout, not an authenticated staff production session.

All **93 public frontend hashes** matched. Hidden environment/Git paths returned
404; unauthenticated `/api/auth/me` returned 401 with no-store caching. Hashed
assets retain immutable caching; the stable hero uses
`max-age=3600, must-revalidate`. No new purge-all, DNS or WAF change was performed.

## Monitoring evidence and limitation

The first workstation watcher stopped at 07:45:48 UTC on TCP timeouts to edge
HTTP and app frontend ports over Tailscale. At that checkpoint, backend/DB/monitor
ports and public health succeeded. That failed check remains in the evidence;
the watcher was not continuous. Later readbacks reached all six ports.

Independent Prometheus raw scrape histories from installation through verification
cover about **68 minutes**. All recorded values were 1 for three `probe_success`
series (public site, edge health, backend health) and twelve `up` series. Interval
boundaries were within 65 seconds of the requested coverage and the maximum
observed sample gap was **30 seconds**. There were no active alerts or new backend
ERROR/CRITICAL/traceback journal lines. These are sampled observations, with the
separate workstation timeouts explicitly retained.

[Public evidence](../audit/2026-12-03/main-release-evidence.json) contains compact
results. Raw logs, screenshots, archives and private configuration snapshots stay
outside public Git and release attachments. No credentials or participant records
are included in the public evidence.

## Follow-up

Telegram code in Git was not activated on the monitoring node by this application
release. An operator-owned bot token and confirmed chat must be configured
privately, then firing/resolved delivery verified; see
[Telegram alerting](TELEGRAM-ALERTING.md). Staff 2FA, SMTP/Turnstile and
retention/consent remain separate operational follow-ups, not certified here.
