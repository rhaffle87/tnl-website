# Operational follow-up candidate ? 3 December 2026

Status: source candidate, not a production release. The deployed application baseline
remains `9e57a7f1a4450395840242652a24b15480c085f6`; verify the installed release before
any new deployment. Work is isolated from the shared `main` documentation checkout.

## Scope and explicit exclusions

This candidate adds session credential digest storage, versioned registration policy
evidence, optional aggregate Web Vitals, localized event field help, a strict script
CSP bootstrap, non-root Compose execution, and narrower legacy ledger reads.
Staff 2FA enrollment, SMTP and Turnstile operational configuration are explicitly
out of scope at the operator's request. This is technical evidence, not a legal
compliance certification or approval of the current policy wording.

## Session storage and rollback

New session cookies remain random, HttpOnly bearer values. MongoDB stores a prefixed
SHA-256 digest in the existing uniquely indexed `token` field. Presenting that digest
as a cookie is rejected. A valid legacy cookie is upgraded atomically on first use;
its expiry and authentication time are not extended. Existing expiry, account state,
auth-version checks and recent-auth requirements remain enforced.

Rollback to a version that only understands raw stored tokens invalidates digest-backed
sessions: staff must sign in again. Digests are not reversible. Do not attempt to
reconstruct cookies or weaken digest replay rejection to preserve rollback sessions.
No password, staff enrollment or service credential is changed by this feature.

## Registration policy evidence

The pinned fallback EN/ID policy is captured in
`backend/policies/registration-fallback.json`. A browser test compares its section text
with the rendered fallback: do not regenerate it silently to silence a mismatch.
Any deliberate policy change must update both sources and receive owner review.
Published privacy/terms CMS supplements and the precise consent notice contribute to
a content-addressed revision. Draft-only changes do not change that revision.

Public event responses obtain fresh policy metadata after the event-cache lookup.
New forms submit the displayed revision and locale. A stale revision is rejected with
409 before registration or upload storage; reload and review the updated notice.
A successful submission stores the revision in its registration, and `$setOnInsert`
archives the policy without overwriting earlier revisions. Reads re-hash archived
content and fail closed if it has been altered. The archive contains public policy
content, not participant records. Reading an uncaptured current revision performs
no database write; a superseded revision with no registrations may therefore be absent.

Older clients without a revision remain temporarily compatible and are marked
`consent_revision_verified: false`. Their record is not proof that a particular
revision was shown. Existing registrations are not backfilled or reclassified.
This evidence supports auditing; the owner must still approve retention, legal basis,
notice wording, exports, deletion practices and any legacy-client sunset decision.

## Optional aggregate Web Vitals

`web_vitals_enabled` defaults to false and is exposed as a bilingual CMS setting.
Review the privacy notice before an operator enables collection. No activation is
part of this candidate. Verify the `expires_at` TTL index (expireAfterSeconds=0)
before enabling; a startup warning is not retention evidence. Browser DNT and Global Privacy Control suppress collection.
Admin, preview, verification and legal documents are excluded. Metrics use the
official `web-vitals` package, initialized at most once per document; observations
are document-level, not an invented SPA per-route Core Web Vitals score.

The reporter sends only LCP/INP/CLS name/value, a coarse page category, and a
mobile/desktop category. It sends no metric ID, full URL, event slug, user ID or
cookies, and suppresses the Referer. It feature-detects `fetchLater`, replaces the
queued snapshot with AbortController and uses a visibility-change keepalive fetch
fallback where unavailable. Delivery is best effort, not guaranteed analytics.
Unsupported browser metrics are omitted rather than represented as zero.

`POST /api/public/performance` rejects extra fields, non-finite/out-of-range values,
duplicate metric names, cross-origin requests and bodies larger than 2 KiB. It is
rate-limited. Stored rows are daily metric/page/device counters and fixed histogram
buckets, with a 31-day TTL. TTL deletion is asynchronous. Normal server access logs
may still record request IPs; this feature does not change their retention.
`GET /api/admin/performance` requires `settings:read` and returns seven days of
aggregates over seven UTC calendar dates, including today. Its p75 is a histogram upper bound, explicitly not an exact percentile.
No real-user baseline, pass rate or improvement is claimed before real collection.

Primary implementation references:
- https://github.com/GoogleChrome/web-vitals
- https://developer.mozilla.org/en-US/docs/Web/API/DeferredRequestInit
- https://developer.chrome.com/docs/modern-web-guidance/guides/performance/full-session-analytics

## Script CSP and deployment sequencing

A synchronous external `theme-bootstrap.js` preserves early theme/favicon setup.
Nginx candidates remove script `unsafe-inline` and add `script-src-attr 'none'`.
Style `unsafe-inline` and the existing external provider allowlist remain intentional.
Deploy and verify the new HTML/bootstrap asset together before enforcing the stricter
edge policy; an old HTML shell with an inline bootstrap must not be served under the
new policy. Check direct and SEO-shell routes, CDN cache, PWA updates and subpath builds.
These templates are not proof that the policy is installed on CT102/CT103.

## Compose and ledger boundaries

The backend image runs as UID/GID 10001 with a writable `/data/media` directory.
The default Compose stack uses the built source rather than a source bind mount;
rebuild after development changes or provide an explicit local-only override.
Existing media volumes owned by root require a separately reviewed ownership migration
before switching users. Never recursively change a host path or production volume
as an implicit part of a test. Production systemd deployment is a separate path.
CI verifies the actual container UID and a write/read/delete in its disposable volume.
The local Docker daemon was unavailable; image startup must pass CI before release.

Legacy ledger initialization streams only allocation fields, excluding personal
answers and attachments. It keeps every allocation, with no truncation. This narrows
the migration working set but does not remove the complete-ledger document size limit
or make allocation independent of participant count.

## Telegram status

The latest read-only CT117 readiness check still found neither
`/etc/tnl/alertmanager.env` nor `/etc/prometheus/secrets/telegram-bot-token`.
The operator said the files will be placed at these runbook paths. Do not invent
credentials, change the recipient, or report delivery until configuration exists and
both firing/resolved delivery are verified under `TELEGRAM-ALERTING.md`.

## Publication metadata follow-up

The 21 public records were re-read without authentication or CMS mutations. Crossref
initially rate-limited several requests; a paced retry completed those lookups.
The evidence is `docs/audit/2026-12-03/publication-followup.json`.
Five missing identifiers have exact registry title/year matches and named-author
overlap. The dataset's identifier and six creators are confirmed in DataCite.
The radar article's existing identifier disagreed with both the institutional
repository and its correct Crossref record; the supported identifier is
`10.1109/ACCESS.2025.3581842`. These seven identifier/creator corrections are applied
to repository seed fixtures only. Do not run the seed against production to apply them.
The evidence contains current/proposed values for a controlled CMS editorial update.

PIER and JAREE publisher pages confirm two identifiers that returned 404 in Crossref:
a Crossref 404 is not proof that a publisher's identifier or article is fabricated.
The Sewagati display title is shortened; its identifier/year are supported. The ISO
37301 item has a longer candidate title and different conference metadata and remains
an editorial review item. No claims about full author affiliation, research results,
citation counts or blanket accuracy of every publication field follow from this audit.

## Verification record

Local verification:
- Full frontend: 69 files / 960 tests passed.
- Full backend: 440 tests passed; nine targeted final contract tests passed after
  the final policy-version and seven-calendar-date adjustments. CI must verify
  the exact committed source before release.
- Strict-CSP, pinned fallback and archived-policy browser checks: 21/21 passed.
- Ruff, mypy's four-file CI scope, TypeScript, production build and diff checks passed.
- Cache/credential-guard regressions: 17/17 passed.
- Lint passed with existing React effect warnings. Existing Vite native-loader and
  `inlineDynamicImports` warnings remain visible; they are not reported as fixed.
- The first dot-reporter frontend run stalled and was stopped without claiming a
  result. The later complete verbose run is the 960-test result above.
- Docker startup and UID/media-volume assertions await CI; no local Docker daemon
  was available. No new production deployment or Telegram delivery is claimed.

The machine-readable evidence records log hashes, not credentials or participant
records: `docs/audit/2026-12-03/operational-followup-evidence.json`.
Browser coverage uses
Playwright Chromium desktop, Firefox tablet viewport and WebKit mobile emulation;
it is not a claim of testing physical devices or the installed Safari application.
Any production release requires fresh scope checks, backup, rollback snapshot,
checksums, health/login/portal verification and observation of logs.
