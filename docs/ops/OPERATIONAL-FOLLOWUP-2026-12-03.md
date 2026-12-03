# Operational follow-up implementation record - 3 December 2026

This is the historical implementation and candidate-validation record. The work
merged through PR #19 as `8c8dfbf19c7908700c0fec82080500dda0f35503` and was
installed on 3 December 2026 at 23:03:40 WIB / 16:03:40 UTC. Post-install checks
and the final 15-minute observation passed. See the
[release report](OPERATIONAL-RELEASE-2026-12-03.md) for rollout
scope and closure status. Earlier candidate failures and review outcomes below
remain historical evidence, not claims about the final release.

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

Every new submission requires the current displayed policy revision and a known
EN/ID locale. Missing, malformed or stale revisions and missing/unknown locales
receive 409 with consent_policy_changed before any registration or attachment write.
Older open forms must reload the registration page and review the current policy.
Historical registrations are not backfilled or reclassified: a missing revision
is not evidence that a specific policy was shown. This evidence supports auditing;
the owner must still approve retention, legal basis, notice wording, exports and
deletion practices.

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


## PR 19 review follow-up

All nine automated comments were triaged against reproducible behavior. Candidate
changes reset the native required consent checkbox on revision or locale changes,
render archived CMS hero/title/description using the same helper as current legal
pages, and append timestamp/revision/verification/locale columns to CSV and XLSX.
Existing export columns retain their positions; new text cells remain formula-safe.

The initial review patch retained an unverified compatibility path. Further triage
confirmed it still allowed a caller to bypass the revision check by clearing the
field. That path was removed before merge: all new submissions now require a matching
revision and known locale. Only historical records can lack captured policy evidence;
they remain unchanged. This is an intentional registration API contract change.
The missing-revision regression reproduced a successful 200 response before the fix
and now requires 409 with no inserted row.

Revision-aware submissions revalidate the current policy immediately before the
registration insert, after archival and attachment-intent preparation. A changed
revision rejects without inserting a registration or writing attachment bytes. The
recorded timestamp is the server's validation time, not proof of a user's reading.
This boundary check does not serialize independent policy publication and registration
across collections: the current standalone database has no cross-collection transaction
for that purpose. Do not describe this as an atomic global publication lock.

Fresh policy lookup failures from MongoDB leave cached event content readable with
registration explicitly unavailable. No stale policy is reused to accept a submission.
Cache misses still require the database. Metrics activation and every collection
request require an unfiltered expires_at TTL index with expireAfterSeconds zero;
otherwise they fail with 503 before storage. This guards missing/misconfigured indexes,
not asynchronous deletion delays or privileged concurrent removal after the check.

The standalone image now defaults MEDIA_DIR to the owned /data/media directory.
CI probes its UID/default environment and write/read/delete with network disabled,
in addition to the existing disposable Compose volume probe.

Session rollout must not overlap old raw-token code with digest-migrating code.
Drain requests and stop **all** old backend instances before installing and starting
the candidate. Verify that every running instance uses the same frozen SHA. A rolling
mixed-version deployment is unsupported. Rollback to pre-digest code requires users
to authenticate again; do not restore raw bearer credentials into the database.

Review validation is recorded separately from the initial 960/440-test baseline.
The initial review regressions reproduced six backend failures and one frontend
failure before the fixes. Production remains unchanged during this follow-up.


Post-review local checks: 17 targeted backend tests, 22 registration frontend tests
and 21 cross-browser checks passed; TypeScript, build, Ruff and lint passed (existing
lint warnings remain). Evidence hashes are in review-followup-evidence.json. Both
CI runs for bc67d4f passed, including disposable Mongo/Compose and image checks;
those results do not validate the later review changes. Exact updated-head CI remains
required before merge or release.


Final consent contract follow-up: the complete local backend suite passed 451 tests
after the required-revision change. Existing integration tests now explicitly submit
current policy fields through a fixture; missing/stale contract tests send their raw
payload unchanged. The HTTP client is not patched to add evidence automatically.
The separate evidence file required-revision-followup.json supersedes the legacy
compatibility limitation captured in review-followup-evidence.json.


## Responsive geometry gate follow-up

CI run 47128122320 passed backend/security/Mongo checks but failed two enlarged-text
hero assertions in the accessibility job. It sampled title, masthead and facts in
separate browser calls immediately after changing root font size. Twelve local
repetitions of the original test passed; no persistent CSS defect was reproduced.
The revised test reads every rectangle in one DOM evaluation and polls the actual
ordering/containment contract. It retains the original limits, additionally checks
post-zoom width/viewport fill, and attaches the final geometry. No CSS, timeout or
retry setting changed. Forty local cases passed across all four EN/ID/theme profiles.
Evidence and the PowerShell stderr-capture caveat are recorded in
responsive-geometry-followup.json. Exact-head CI is still required before release.
