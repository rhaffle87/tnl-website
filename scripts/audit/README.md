# Read-only audit tools

Run from the repository root. Store raw output outside the Git checkout: dependency
and scanner reports can contain sensitive diagnostics. These tools do not authenticate,
submit registrations, change CMS records, run startup helpers, or modify remote settings.

```powershell
python scripts/audit/inventory.py --output E:/Temp/tnl-audit
python scripts/audit/live_probe.py --ssh --output E:/Temp/tnl-audit/live.json
$env:TNL_AUDIT_OUTPUT='E:/Temp/tnl-audit/browser.json'
node scripts/audit/browser-audit.cjs
python scripts/audit/publication_facts.py --output E:/Temp/tnl-audit/publications.json
python -m pytest scripts/audit/test_backup_health.py -q
```

- `inventory.py` hashes all tracked files, classifies them, parses Python/JSON and lists
  duplicate hashes. TypeScript config files use JSONC; use the compiler for those.
  The CSV explicitly marks automated coverage, not manual line-by-line approval.
- `live_probe.py` uses GET only. Its optional SSH checks read fixed backup metadata and
  classify log errors without writing raw log lines or connection strings to reports.
- `browser-audit.cjs` audits eleven routes at two viewports/locales with Axe, records
  observed navigation/resource/layout metrics and blocks every non-GET/HEAD request.
  Metrics are diagnostic laboratory samples, not CrUX data or a WCAG certification.
  Playwright routing disables HTTP cache, so these samples do not measure normal
  warm-cache visits.
- `publication_facts.py` compares DOI, title and year with primary Crossref metadata.
  A match does not prove author affiliation, citation counts or research conclusions;
  unavailable or missing DOI records remain unverified.
- `test_backup_health.py` executes the pure PowerShell metadata evaluator with fixtures.
  It never runs SSH or a backup. Windows PowerShell or pwsh must be installed.
- `test_alertmanager_renderer.py` checks explicit Telegram/webhook routing,
  token-file references, numeric chat IDs and rejection of incomplete configuration.
  It never contacts Telegram or sends a notification; native config validation
  and receiver-confirmed delivery remain separate checks.
- `test_media_migration_temp.py` replaces every SSH/SCP call with fixtures. It checks
  private staging directories, cleanup after upload/rewrite failures, rejection of an
  unexpected remote path, and conversion drift before uploading. It never executes
  the migration against a server. Run all helper regressions with `python -m pytest scripts/audit -q`.

`npm audit`, `pip-audit`, Bandit and Gitleaks are separate tools. Inspect false positives
and preserve unsuccessful runs in the audit trail. Never use `npm audit fix --force`
without inspecting dependency/API compatibility. Container validation needs a running
Docker engine; do not claim it passed when only source checks ran.

Backup/restore follow-up regressions:

- `test_database_backup_job.py` runs a path-remapped shell copy with fake mongodump
  and flock, tiny archives and fixture credentials. Linux uses real chmod/stat;
  Git Bash on NTFS simulates config ownership/mode. Git Bash also emulates symlinks,
  so these tests are not proof of native Linux locking or atomic symlink behavior.
- `test_manual_backup_wrapper.py` replaces SSH/SCP with PowerShell functions and
  checks checksum/empty-copy failures, private staging, input guards and cleanup.
- `test_restore_drill_metadata.py` uses tiny local archives and fake Docker to test
  native-output parsing, tar traversal/type guards and container cleanup. It does
  not restore a real MongoDB archive or require a Docker daemon.
- `test_legacy_backup_job.py` exercises the container backup with private fixture
  paths, fake mongodump/flock/stat and real local gzip/tar. It checks rejection,
  publication, retained archives and repeat runs without a database connection.
  Config ownership/modes are simulated on this harness; no Linux permission or
  real cross-process lock integration is claimed.
- `test_media_migration_temp.py` also verifies backup-before-mutation ordering and
  runs a path-remapped pre-migration shell payload with the same fake tools. Dry-run,
  skip-db, failed dumps, malformed acknowledgment and config rejection are covered.
  The generated rewrite is covered separately by the Node and native-shell fixtures below.

The 2 December read-only server validators ran Bash syntax checking on CT 116 and
`promtool check rules` from an anonymous in-memory file on CT 117. They did not
install scripts, reload services or execute backup/restore jobs.

Scoped migration regressions added in the next follow-up:

- `test_media_migration_rewrite.py` runs generated JavaScript in Node with fake
  `Mongo`/`fs`, checks URL allowlists/origins, typed values, private collections,
  optimistic conflicts, protected config guards and awaited asynchronous results.
- `test_media_migration_publication.py` executes upload/archive shell logic against
  remapped local files only, checking source/transfer checksums, collision refusal,
  retained originals and private staging cleanup. SSH and SCP are fixture functions.
- The final migration candidate has 60 passing focused tests: 25 rewrite, 26 pipeline
  and 9 publication cases. These are included in the helper suite, not additional
  independent totals. The latest 116-test full run preceded the native-file async
  wrapper fix; all 60 affected migration cases were rerun after that fix.

Native mongosh validation used `--nodb` with lexical fake connection/filesystem
bindings and raw UTF-8 stdin, not a production credential file or MongoDB write.
Linux validation of upload/archive payloads was syntax-only. No real migration or
restore is demonstrated by these tests.
