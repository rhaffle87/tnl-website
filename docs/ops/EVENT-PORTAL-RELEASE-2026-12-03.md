# Event portal hero release - 3 December 2026

> Follow-up, 3 December 2026: the legacy CDN purge is now complete. See the [operational closeout](OPERATIONAL-CLOSEOUT-2026-12-03.md). Measurements and permission failures below retain their historical as-of status.

> Historical release: this application was superseded by the [protected-main release](MAIN-RELEASE-2026-12-03.md), SHA `9e57a7f1a4450395840242652a24b15480c085f6`, and then the [operational safeguards release](OPERATIONAL-RELEASE-2026-12-03.md). See the [changelog](../../CHANGELOG.md) and the applicable dated deployment report for later releases. The deployment and browser results below remain specific to this event-portal release SHA.

Application commit: `aacd54f9adc87f3d80fb240bf2b6c2ce433ea31c`.
The preceding local hero commit ef0c49a is included without rewriting its history.

## Changes and reproduced defects

The shared CMS event portal now uses a viewport-height masthead that can grow
with its content. Its content wrapper distributes available height to the hero,
so event facts finish the masthead. The prior candidate left a 528px lower gap
in a 1400px desktop viewport; both EN/ID regressions reproduced the defect.
The hero-specific fact size now follows the general fact declaration, preventing
the cascade from replacing its fluid typography.

Enlarging text to 200% exposed a second issue: non-shrinking desktop navigation
pushed header controls to x=1580 in a 1440px viewport. The desktop nav can now
shrink and scroll internally. Its links remain focusable and focus reveals the
last link within the viewport. The page does not hide overflow to mask the issue.

## Local verification

- 39 targeted unit tests passed for event details and CMS portal preview.
- 36 browser cases passed across six mobile/tablet/desktop profiles and EN/ID,
  including tall viewports, 200% root text sizing, keyboard reachability, Axe,
  public layout and CMS preview with submissions disabled.
- Production build/typecheck passed. Lint passed with existing warnings retained.
- Screenshot contact sheets reviewed at normal and tall viewport sizes.
- No new dependency or backend/schema change is included.

## Release status

Installed at 2026-12-03T03:27:33.525024+00:00 after all ten jobs of CI run 47026025730
passed. CI confirmed 953 unit tests, 32 geometry checks (10 configured skips),
166 accessibility/behaviour browser cases (two configured skips), and three
PWA checks. Both backend compatibility jobs, dependency audits, repository
hygiene, Docker builds and isolated Compose/MongoDB integration passed.

All 93 installed files and all 93 publicly retrieved artifact hashes matched.
The frontend-only release preserved 46 backend/environment/configuration
baselines, with no backend service restart, dependency installation or schema
migration. Existing hashed assets and prior rollback snapshots were retained.

Twelve live portal/home profiles passed at 320/390/768/1024/1440px, EN/ID and
light/dark. These include enlarged desktop text and keyboard navigation checks.
There were zero JS page errors or horizontal page overflow. Non-read requests
were blocked during browser verification; no registration or CMS mutation was
sent. Production screenshots were visually reviewed, including enlarged text.

- Artifact SHA256: `072d3c161f536954a9b313c9c090f1eaae94ae627fcb640d505134bf655ebacd`.
- App rollback snapshot: `/opt/tnl/.deploy-rollback/portal-hero-20261203-aacd54f9adc8`.
- Fresh database backup: `/var/backups/tnl/db/tnl-db-20261203-102723-iCHTjX6V.archive.gz`.
- Backup SHA256: `0e08e03e37f48a8dd84326cf1f5908d96a029c46233d620a34966f7860b8adbb` (156311 bytes).
- The backup command initially reported the latest.archive.gz alias. Read-only
  resolution confirmed the timestamped archive above and the same checksum.
  Transfer checksum and gzip integrity passed. This release did not repeat the
  isolated restore drill documented in the previous hardening release.

At 2026-12-03T03:42:50.729357+00:00, the observation completed after
15.3 minutes. All six checked node ports were healthy,
public health reported database and rate limiter connected, and the backend
journal scan since 03:27:30Z contained zero error/critical/traceback lines.
Prometheus returned no active alerts. These are bounded release checks, not
a certification of universal browser support, accessibility or legal compliance.

## Modern Web Guidance

- I applied `css-layout`'s instruction to set `min-inline-size: 0` on flex items
  that can overflow, and made the masthead wrapper a content-first flex column.
  The guide states: "flexbox when items dictate flow, grid when you define the skeleton first."
  This keeps taller translated/enlarged content in normal flow and gives the
  desktop navigation a bounded internal scroll region.

## Remaining operational boundary

The Cloudflare MCP connection is enabled. The last exact-URL purge was denied
with HTTP 401/code 10000 using the existing token; it has not been retried in
this release. Zone / Cache Purge permission for labtnl.site is still required
before the six previously documented stable asset paths can be purged. Fresh
cache keys respect the corrected origin policy; old cache entries are not
reported as cleared.

## Additional CI timing correction

Run 47025078139 passed 952 unit tests and failed one focus assertion. The
error node was rendered before the passive focus effect completed. Both field
and error-summary assertions now wait for the exact required focus state.
All 17 registration dialog tests passed locally after this test-only change.
No assertion was removed, no tolerance increased, and no production code changed
for this timing correction. That failed run never deployed.

See the [previous hardening release](HARDENING-RELEASE-2026-12-03.md) for
backend security, backup restore drills and branch-protection evidence.

Machine-readable [release evidence](../audit/2026-12-03/event-portal-release-evidence.json)
records the application SHA separately from any documentation-only commit.
