
## Event CMS release — 2 December 2026

Application commit: `7e3591aa80a3e8d951791b9410288cdaf2db06cf`.
Deployed directly to production and pushed to `feat/cms-editor-studio-polish-20261130`.

- CMS event duplication creates independent drafts with fresh IDs/slugs and clears private WhatsApp invites.
- Published dynamic event pages render CMS registration forms inline.
- Registration windows, inclusive deadlines, and public cache keys use the WIB business calendar.
- Backend: 409 tests passed. Frontend: 937/938 passed in the full run; the remaining pagination test
  exceeded its existing 5-second limit. Its separate complete file run passed all 31 tests,
  including that test in 3.8 seconds. No timeout or assertion was relaxed.
- Lint, typecheck, Ruff, production build, and diff checks passed.
- All 24 isolated browser tests passed across desktop/mobile, light/dark, EN/ID.
- All 51 public artifact checksums and all five deployed backend file hashes matched the candidate.
- Production smoke passed four profiles: inline form, WIB date, zero page errors and zero application
  data writes. Cloudflare telemetry was blocked and excluded from application mutation counting.
- All four infrastructure nodes healthy; backend error journal empty after release.
- Fresh backup: `backups/db/tnl-backup-20261202-084355.archive` (954.1 KB).
  SHA256: `2d0ed6cddf8cdf6808fd419b904e36884ec2c1378db68f88b88bb879f13b16ec`.
- Rollback: CT 103 `/opt/tnl/.deploy-rollback/20261202-084352`;
  CT 102 `/etc/nginx/.deploy-rollback/20261202-084352`. Older snapshots retained.
- Production environment unchanged; no dependency installation or database schema migration.
