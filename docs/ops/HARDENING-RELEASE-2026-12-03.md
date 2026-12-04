# Hardening release - 3 December 2026

> Follow-up, 3 December 2026: CDN purge is complete and backup now uses a dedicated read-only account. See the [operational closeout](OPERATIONAL-CLOSEOUT-2026-12-03.md). Historical measurements below are preserved.

> Historical release: this report does not identify the current installed application. The later [protected-main release](MAIN-RELEASE-2026-12-03.md) and [operational safeguards release](OPERATIONAL-RELEASE-2026-12-03.md) record subsequent deployments. See the [changelog](../../CHANGELOG.md) and the applicable dated deployment report for later releases.

Subsequent frontend-only update: [event portal hero release](EVENT-PORTAL-RELEASE-2026-12-03.md).
This report retains the original hardening application SHA and evidence.

The application and operational changes below were installed and verified at the time of
this release. The CDN permission failure described below is historical; the later
operational closeout records the successful purge and dedicated backup-account setup.

## Scope

Candidate `ccc60efaf10321855bd0a4381604cf0e1f193a86` combines keyboard/focus corrections, compact CMS row padding,
build dependency overrides, accurate privacy fallback copy, backend request/media
boundaries, build-context exclusions, backup and CI/monitoring hardening.
The existing responsive event portal and shared CMS template are retained.

## Changes already applied and read back

- Scheduled database backup uses the installed hardened script and protected
  `/etc/tnl/mongodump.yml` (root, mode 0600). It uses the existing application
  connection; a dedicated least-privilege backup account has not been created.
- An actual authenticated restore of the fresh archive completed in a temporary
  isolated MongoDB instance on loopback port 27018: 25 collections and 1,175
  documents validated. The production database was not the restore destination;
  the temporary instance and data were removed. An initial failed isolated
  namespace-validation attempt was corrected before the successful drill.
- Media restore checked 207 regular files (70,478,966 bytes) against archived
  SHA256 values; all matched and temporary extraction was removed.
- App and edge Nginx configurations were compared with their known previous
  templates before replacement, snapshotted, syntax checked and reloaded.
  Only hashed production assets receive immutable caching. Stable asset names
  revalidate after one hour. Root hidden-file paths return 404.
- Prometheus successfully validated 22 rules, reloaded them, and reports all five
  backup rules healthy/inactive, including the new MongodbBackupFailed rule.
  This verifies rule loading and evaluation, not notification delivery.
- Main branch protection now requires a PR, strict current-head CI, resolution
  of conversations, and ten checks. Admins are included; force-push and deletion
  are blocked. Required approvals remain zero because there is no second
  writable collaborator. Independent human review requires adding a reviewer.

## CI diagnosis and local recheck

The first hygiene run found a false-positive credential fixture under scripts/test.
The scanner now excludes that dedicated fixture directory, while regression tests
prove paths such as backend/latest_token.py and scripts/ops/latest_token.py remain
covered (3/3 passed). No production source directory was blanket-excluded.

The next run passed 150 browser tests but failed eight CMS table cases because
new cell padding overrode the compact-row contract (68px versus maximum 60px).
Padding was restored without shrinking 44px controls. The recheck also surfaced
an obsolete mobile expectation for controls intentionally hidden in compact
containers; coverage now verifies their hidden state and the retained title/menu.
All eight original CMS identities pass, including touch size, keyboard, draft,
pagination, retry and deletion fixtures. No original row bound was relaxed.
Screenshot contact sheet was inspected across desktop/mobile light/dark.

## Prepared artifact

- App commit: `ccc60efaf10321855bd0a4381604cf0e1f193a86`.
- Package SHA256: `2d013a3c8f5f1973ac9a6fb3bc0d607700f817300f204c1318bbebdff5612c7d`.
- 101 packaged files: 93 frontend build files and eight backend Python files.
- Backend dependencies, environment, service definition and database schema are
  outside this deployment scope. Source equality and installed hashes are guards.
- Browser tests on production must not submit participant data or mutate CMS.

## Boundaries

Automated Chromium/emulated mobile checks and Axe results do not certify legal
compliance or universal accessibility. Live form-error testing uses local browser
route fulfillment, with all other non-read requests blocked. It validates the live
bundle without creating registrations. SMTP/CAPTCHA credentials, staff TOTP
enrollment, immutable historical consent evidence, external human review and
notification delivery are separate operator tasks. No destructive media migration
or deletion of original files is authorized by a successful release.

## Additional CI timing regression

Run 47007047425 passed 152 browser cases and failed six dashboard cases that
read 16px padding immediately after changing the viewport to a 24px breakpoint.
The exact padding contract now uses Playwright expect.poll while the media query
settles; there is no arbitrary sleep, increased tolerance or removed assertion.
All eight EN/ID, light/dark, desktop/mobile dashboard cases then passed locally.
Commit ccc60ef changes only this test helper. The production build remains the
one tested after the compact table correction.

## Evidence ledger

Raw local evidence is retained under E:/Temp/kilo/tnl-release-20261203/, including
failed CI logs, configuration snapshots/checksums, successful restore counts,
main protection read-back, exact-SHA artifact manifest, targeted browser logs and
the screenshot contact sheet. Private configuration contents, archive data and
participant data are not included in this report.

## Confirmed final frontend and backend CI results

For ccc60ef, GitHub Actions run 47008542405 has confirmed: 953/953 frontend
unit tests across 68 files; geometry 32 passed / 10 configured skips (project-specific checks and the optional deployed-origin probe);
accessibility/behaviour browser matrix 158 passed / 2 deliberate skips; PWA
3/3 passed. Backend Python 3.11 and 3.12 jobs both succeeded; Python 3.12
logs confirm 422 backend tests and 119 audit helper tests. Dependency audit
reports zero npm vulnerabilities and no known Python vulnerabilities.
Both Docker images built successfully and disposable Compose startup/integration
passed. All ten jobs on this exact application SHA concluded successfully.

## Installed application and production verification

- Installed at 2026-12-03T01:18:48.088603+00:00; app commit `ccc60efaf10321855bd0a4381604cf0e1f193a86`.
- All 101 packaged files matched on CT 103. Public retrieval matched all 93
  frontend artifact hashes. Seventy other baseline files, including environment
  and service configuration, were preserved. No dependency install or schema
  migration was run on production. Previous hashed assets remain for old clients.
- Fresh release backup: `/var/backups/tnl/db/tnl-db-20261203-081832-btz4hXZO.archive.gz`, 153827 bytes; SHA256
  `745124c69656494fe64b25d4fd829f96fc58cec5c96125b4b7101f74ed2afb03`. Transfer checksum and gzip integrity passed.
- App rollback snapshot: `/opt/tnl/.deploy-rollback/hardening-app-20261203-ccc60efaf103`. All older snapshots were preserved.
- Twelve real public portal/home profiles passed (320/390/768/1024/1440px,
  EN/ID, light/dark); four live-bundle long-form error/focus cases and two login
  profiles passed. There were no JS page errors or document overflow in these
  checks. The form POST was fulfilled in browser routing and never reached the
  server; all other non-read requests were blocked. No CMS writes were sent.
- Production screenshot contact sheet inspected: portal hero at mobile/tablet/
  desktop, long-form errors and focus at mobile/desktop, and mobile login.
- Direct backend unauthenticated auth response is 401 with
  `Cache-Control: private, no-store, max-age=0` and `X-Robots-Tag: noindex, nofollow`.
  Public auth is 401/no-store; `/.env` and `/.git/config` are 404.
- New backend journal scan found zero error/critical/traceback lines. This is a
  bounded post-release observation, not a guarantee against all possible errors.

## CDN correction and remaining permission boundary

Origin and edge already return one-hour revalidation for stable `/assets` names,
but Cloudflare had a four-hour Browser Cache TTL minimum and cached older
immutable responses. The existing token successfully changed Browser Cache TTL
from 14400 to 0 (respect origin), and read-back confirmed it. Fresh versioned
requests now return `max-age=3600, must-revalidate`; hashed files remain immutable.

The exact-URL purge failed with HTTP 401/code 10000. After the user asked to use
their MCP, only the existing Cloudflare MCP entry was re-enabled in the local
Codex configuration. Other MCP settings were preserved and a private config
backup retained. The cached `cloudflare-mcp-pro` 1.1.0 server initialized with 69
tools; `list_zones` succeeded, the purge preview succeeded, and the approved
exact-URL `purge_cache` call failed with the same provider authentication error.
The MCP uses the same token. No token was printed or replaced, no broader
permissions were granted, and no purge-all or DNS/WAF change was attempted.

**Not completed:** some unversioned stable assets still have an old Cloudflare
HIT with immutable headers. The existing token needs Zone / Cache Purge for
labtnl.site, followed by purging the six stable asset paths and their checked
release-query variants. This cannot be reported as purged or fixed merely
because fresh cache keys have the corrected policy. Prior browser caches also
require URL versioning when asset contents actually change.

## Modern Web Guidance

- I used `form-factor-adaptation` to retain controls "at least 44×44 on touch
  screens" while restoring compact cell padding. The existing labeled checkbox
  hit area remains 44px rather than shrinking controls to make the row fit.
- I checked `responsive-table`; native table/header relationships and the named
  keyboard-scrollable region remain. The correction changes only padding and
  tests the container-dependent hiding of redundant controls.

## Current evidence and follow-up

Machine-readable results are in
[hardening-release-evidence.json](../audit/2026-12-03/hardening-release-evidence.json).
The previous 2 December local reports remain historical records. This release
updates their deployment, backup, CI and branch-protection status; it does not
turn every backlog item into a closed finding. Backup validation is not a full
infrastructure disaster-recovery rehearsal, and source privacy-copy corrections
do not establish actual retention or rewrite historical consent.

## Final observation and excluded local work

At 2026-12-03T01:53:17.293279+00:00, 34.5 minutes after installation, all six checked
node ports remained available. Public health reported database and rate limiter
connected. The backend journal scan since 01:18:39Z contained zero
error/critical/traceback lines, and Prometheus returned no active alerts.

CI retained existing lint/pytest warnings; passing checks do not mean a warning-free
codebase. Application verification and the exact-SHA CI results refer to ccc60ef,
not to a subsequent documentation-only commit.

Uncommitted changes to EventPortal.tsx and event-portal.css were found after the
release: hero sizing and event-facts styling. They are preserved locally and
excluded from this deployed artifact and documentation commit; they have not
been verified or deployed as part of this release.
