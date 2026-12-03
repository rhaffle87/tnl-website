# Responsive frontend production release - 2 December 2026

## Release identity and scope

- Application commit: `414baffafb080abf83839a9ae50c8a3cfb2cb483`.
- Branch: `feat/cms-editor-studio-polish-20261130`; application commit pushed to origin.
- Production: https://labtnl.site.
- Release: `responsive-20261202-193949-414baffafb08`.
- Installed at 2026-12-02 14:34:34 UTC (21:34:34 WIB), using the installed index inode change time.
- Frontend-only static release; 16 frontend source/test files and two design documents committed.
- The candidate was isolated from unrelated working-tree audit, security, backend, dependency,
  and server changes. Those changes were not included in this release.
- Shared CMS-driven event portal, responsive public homepage/portal, restrained motion,
  responsive CMS event table/actions, and sandboxed device-width portal previews.
- Preview uses public event data and disables registration submissions. Existing draft/publish
  permissions and live-versus-draft event links are preserved.
- Baseline committed dependency lockfile used; no production dependency installation,
  backend restart, schema migration, database content change, or Nginx reconfiguration.

## Candidate verification

- Lint, TypeScript typecheck, and production build passed. Existing native-loader/build
  deprecation warnings remain; the result is not a claim of warning-free tooling.
- Responsive browser checks: 24/24 passed across six viewport/theme profiles and EN/ID.
- Event/CMS browser regressions: 24/24 passed, including duplicate, edit, draft, publish,
  independent public portal and editorial rendering.
- Candidate build with read-only production public metadata: 12/12 passed.
- Full Vitest run: 946/952 passed, six failures, zero skipped. One failed test lacked the
  committed backend source context in the initially frontend-only candidate; five timed out.
- After restoring committed backend/scripts/docs source as test context, all three affected
  suites were rerun without increasing timeouts or removing assertions: 76/76 passed.
  Every failed assertion from the full run was confirmed present and passing in this recheck.
  A second full 952-test pass is not claimed.
- Visual contact sheet reviewed for desktop, tablet, mobile and the CMS device preview.
- GitHub Actions listed zero workflow runs for the application commit; no CI pass is claimed.
- Baseline npm install reported four moderate audit findings. This isolated frontend release
  does not claim to resolve the separately pending dependency/security audit.

## Backup and installation evidence

- Artifact SHA256: `5509783b6493f29d8951420d5e1855922edc601111126f816900ec375665824d`.
- Artifact and installed file checks: 92/92 matched.
- Public HTTPS artifact checks after installation: 92/92 matched, zero mismatches.
- Fresh database backup: `1036599` bytes, copied locally and checksum verified.
- Backup SHA256: `fab355a4c08db2ff869b8e6b5954a60b4736985969e32e5308574a8409caca6a`.
- Remote backup: `/var/backups/tnl/ad-hoc/responsive-20261202-193949-414baffafb08/tnl.archive`.
- Local backup: `backups/db/responsive-20261202-193949-414baffafb08.archive` (not committed).
- Rollback snapshot: `/opt/tnl/.deploy-rollback/responsive-20261202-193949-414baffafb08`.
- All older rollback snapshots retained. Old hashed frontend assets retained for existing clients.
- Seventy-nine backend/environment/service/Nginx configuration hashes matched the pre-release
  baseline after deployment. No backend or environment changes were installed.
- Installation copied assets before entrypoints and atomically replaced each target file.
  This is per-file atomic replacement, not a filesystem-wide atomic deployment.
- A database checksum verifies archive transfer, not a successful restore drill.

Two release-runner issues were resolved before any application files were changed:
Windows newline translation broke SSH shell input; the corrected transport sends UTF-8 bytes.
The initial unauthenticated dump was rejected by MongoDB. The successful backup used the
existing application connection privately, with a temporary root-only config removed afterward.
No credentials were printed, written to the repository, or placed in command arguments.
There were zero temporary connection files remaining after backup. No authentication or
server configuration was changed.

## Production verification

- Public portal and homepage: 12/12 browser profiles passed against actual production,
  covering 320, 390, 768, 1024, and 1440 CSS-pixel widths, light/dark and EN/ID.
- Actual event: TNL PKM PROJECT 2027, `/activity/events/item`.
- No horizontal page overflow or JavaScript page errors. Registration layout is one column
  through tablet width and two columns on desktop. Hero asset and form anchor present.
- Desktop/tablet/mobile production screenshots reviewed.
- CMS login smoke: 2/2 desktop/mobile passed, with authentication redirect, password visibility,
  theme control, 44px touch targets, no overflow, and no JavaScript page errors.
- Production tests did not authenticate, submit registrations, or mutate CMS/database content.
  All non-read requests were blocked. Observed blocked requests were exclusively Cloudflare
  `/cdn-cgi/rum` telemetry POSTs (two per public browser scenario).
- Backend direct health and public health: status `ok`, database `connected`, rate limiter `connected`.
- CT 102 edge, CT 103 app, CT 116 database, and CT 117 monitoring endpoints reachable.
- Backend/Nginx/Redis services active; Nginx configuration validation passed.
- Zero backend journal entries at error priority during the initial ten-minute check.
- Python urllib received a public 403 while Node fetch returned health 200 and browser traffic
  succeeded. Monitoring used the successful Node request path; no firewall change was made.

Final health/baseline check completed at 2026-12-02T14:37:57.730897+00:00, 3.38 minutes after installation.
All 79 preserved hashes still matched; no backend traceback, ERROR or CRITICAL markers appeared
in the journal since installation. This records the initial observation window, not a long-term uptime guarantee.

## Evidence locations

Local release evidence remains outside Git under `E:/Temp/kilo/`:

- `tnl-responsive-release-20261202/deployment-proof.json`
- `tnl-responsive-release-20261202/artifact-manifest.json`
- `tnl-responsive-release-20261202/frontend/test-results/release-vitest.json`
- `tnl-responsive-release-20261202/frontend/test-results/release-unit-recheck.json`
- `tnl-responsive-public-proof.json`
- `tnl-responsive-live-results.json`
- `tnl-responsive-production-browser.log`
- `tnl-responsive-production-login.log`
- `tnl-responsive-post-health.jsonl`
- `tnl-responsive-production-visual.jpg`

The later documentation commit does not change the deployed application commit in release.json.
