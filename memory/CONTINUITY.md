# TNL project continuation

## Current checkpoint - 11 December 2026, CMS audit & main consolidation

- **Main branch consolidated (`1f55c0a`):** PR `#36` merged 10 unpushed `main` commits
  (`3b98759..749b06c`: scoped XLSX/CSV registrar exports, Event Selection Announcement
  Portal, full-stack & CMS audit fixes, gallery legacy pruning, and custom equipment
  categories) together with Dependabot PRs `#29`–`#35` cleanly onto `main`. All 10
  required GitHub Actions CI jobs + Cross-browser Consent & Strict CSP passed (`11/11` jobs).
- **Clean `main`-only workspace:** All remote Dependabot branches and `sync/*` temporary
  refs were deleted; all 19 historical detached-HEAD worktrees under `E:/Temp/` were verified
  ancestors of `main` and removed; 3 old December 3–4 stashes were archived outside Git at
  `E:/Temp/tnl-stash-archive-20261210/stash-{0,1,2}.patch` and cleared from `git stash list`.
- **Live deployment & local verification (10 December 2026):** `749b06c` (containing the full
  application feature and CMS audit set before documentation updates and Dependabot lock/CI
  bumps) was deployed via `scripts/deploy/deploy.ps1 -Execute` to CT 103 & CT 102 with all
  4 LXC nodes passing health audit. Final consolidated local `main` (`1f55c0a`) passed:
  backend `ruff` & `mypy`, `pytest backend/tests` (`734 passed, 1 skipped`), `pytest scripts/audit`
  (`190 passed`), frontend `oxlint` (`0` warnings / `0` errors across 236 files),
  `tsc -b --noEmit`, `vitest` (`79` files / `1,094 passed`), `vite build`, and `npm audit --audit-level=high`.

---

## Previous checkpoint - 6 December 2026, production follow-up closed

This checkpoint supersedes the pending release and data-plan statements in the
historical sections below. Application commit
`d58ff6bf346f915054ab80c9466b05492a2b829a` was deployed through Tailscale at
18:13:28 WIB and verified through public URLs and VM readback. Both exact-source
CI and the subsequent main CI passed all eleven jobs. Documentation-only commits
after this application commit do not change the running application marker.

See [the completed operations record](OPERATIONS-2026-12-06.md) for scope,
verification, recovery locations and evidence limits. Frontend lint is now zero
warnings/errors; live browser checks passed 12/12 and 360 measurements. The real
registration/upload write checks, isolated database restore drill and guarded
production metadata backfill passed. All 50 registrations have derived attachment
keys; 36 legacy consents are explicitly unverified, with their original evidence
unchanged. CTA and image-URL inventories needed no additional rewrite. Eight
unavailable seed resource placeholders were removed from current CMS lists with
private preimages and preserved revisions.

The TCP investigation localized synchronized timeouts to the observer-to-tailnet
path and verified recovery; its exact historical packet-loss cause remains
unproven. Physical-device and real notification tests were explicitly excluded by
the owner. Do not report either as tested. The final operator evidence is outside
Git at `E:/Temp/tnl-followup-20261206T060342Z/`; its reports retain all failed
attempts, retry outcomes and subsequent verification.

All development remains directly on `main`. Concurrent feature commits were
preserved, integrated and deployed. Non-main branches were archived outside Git
and removed; keep branch protection and never force-push. Production data
maintenance was performed separately with backups and reviewed transforms, not
as a release/startup side effect. Historical instructions below that say these
specific migrations are still pending are superseded by this checkpoint.

Recovered on 5 December 2026 from project-scoped Codex sessions, the repository,
GitHub CI and read-only production checks. Conversation summaries are historical
context; the actual checkout, remote and live hashes take precedence.

## Working agreement recovered

Owner update on 6 December 2026: develop directly on `main` from now on. Do not
create feature, release, verification or backup branches or additional PRs. The
root `AGENTS.md` records this workflow for future sessions. Recovery archives
belong outside Git branch references.

Continue existing TNL work, preserve concurrent changes, verify and commit, and
deploy to the existing VM over Tailscale after exact-source CI succeeds. The owner
requested direct main integration without creating further PRs. Preserve branch
protection and never force-push. PR #27 already existed before this continuation.
Do not manufacture credentials, policy decisions or historical consent evidence.

## Reconciled threads

- Automatic event pages, CMS, shared motion stages 1–9 and release integration:
  `01a23458-f4ab-72b3-b819-89b1efb073ee`.
- Public responsive audit and production verification:
  `01a243c2-ee23-72a2-828c-9b83d6761883`.
- Editorial implementation: `01a23f48-6b1f-7e71-8b2f-b316caa3a16a`.
- Security, performance and consent follow-up:
  `01a23f6c-bb49-7ad0-93b3-cf27b8d49b1e`.
- SEO: `01a23f6d-64c2-7dc2-9275-e9f2dc45c64e`.
- Event hero and footer: `01a23982-43e9-7ae3-ae1b-9f1a26d9f674`.
- Registration/upload operations: `01a2355e-8b3b-7af0-b570-5f87f17af838`.

The SEO, audit and editorial worktrees were clean and their committed work was
already contained in local main. Do not replay their old uncommitted-change
handoffs or overwrite their worktrees.

## Verified state at recovery

- Local main started at `96a48aa3c25854745c0ba1562a35acced11d139c`, 17 commits ahead
  of remote main (`383474260cbb34c529726d749c1865cf9886e2cc`), with a clean tree.
- GitHub CI #189 and #190 passed all eleven jobs for `96a48aa`. The frontend job
  recorded 1,079 unit tests, 36 geometry checks, 194 accessibility checks and
  three PWA checks. These are historical exact-commit results, not evidence for
  the additional continuation changes.
- Production had changed after the previous responsive release. All 49 compared
  tracked backend Python/requirement sources matched `96a48aa` after newline
  normalization. The live shell SHA-256 was
  `9bffa6d4582d59ed1c6ee815d7c2e642f57c7bb4c074979f6ac9e66cac824202`.
  The release marker was absent; the backend started at 22:01:39 WIB on December 5.
  A single source commit does not establish the historical build provenance.
- A 96-file local frontend bundle was preserved outside Git, with a complete
  comparison against the 166-file live static tree. Inspect the comparison before
  attributing additional retained assets or claiming a full artifact match.
- Public health reported connected database and rate limiter. Tailscale was
  disabled on the workstation; it was changed to Manual and started to restore
  the existing connection. SSH then succeeded.

## Continuation changes

Both contact implementations now send affirmative consent, locale and an explicit
notice identifier. The backend requires a strict boolean `true`, an EN/ID locale
and either `contact-page-v1` or `contact-block-v1`; it timestamps acceptance on the
server and protects contact responses with no-store. The notice identifiers refer
to source-defined contact labels. They do not identify or certify a revision of
the linked CMS privacy policy. Bump the relevant identifier when its notice changes.
Existing messages are not rewritten.

New registrations persist canonical `attachment_keys` with their attachment
intent; startup defines a non-sparse multikey lookup index. Individual upload
checks query matching indexed rows plus legacy rows without the field and still
reject any expired, anonymized, pending-erasure or tombstoned shared reference.
Erasure clears the derived keys. No historical attachment backfill was run;
legacy records still require compatibility scanning. The 10,000-row regression
measures application-side iteration, not a production MongoDB query-plan benchmark.

## Verification and release work

At this checkpoint, targeted backend regressions passed 131 tests, both contact
frontend suites passed 19 tests, TypeScript and Ruff passed, and the full backend
plus audit-helper run passed 864 tests with one skip. Full frontend/build and
exact-candidate remote CI must be confirmed before release.

The previous V7 release helper and proof files in the operator folder are retained
as historical evidence. They assume an older live baseline and twelve runtime
sources. This continuation also changes `backend/lib/db.py` and `backend/server.py`.
Do not silently reuse or widen the V7 allowlist: review a fresh baseline, scoped
runtime installation, compilation/import fences, rollback and exact-main artifact.
Frontend and backend contact changes must ship together.

The CTA migration remains a standalone dry-run-by-default operation. Do not run
the seed, rewrite CMS pages or apply the CTA migration as a release side effect.
Any content migration needs its own reviewed dry-run and explicit approval.

Operator evidence and test logs are outside Git under
`E:/Temp/tnl-project-resume-20261205/` and `E:/Temp/tnl-resume-*.log`.
Never publish raw session transcripts, secrets, backup archives or participant data.
