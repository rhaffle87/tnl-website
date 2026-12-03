# Operational safeguards release - 3 December 2026

## Identity and current verification state

Application `8c8dfbf19c7908700c0fec82080500dda0f35503`, release
`ops-20261203-8c8dfbf19c79`, was installed at **23:03:40 WIB / 16:03:40 UTC**.
It replaces `9e57a7f1a4450395840242652a24b15480c085f6` after protected
[PR #19](https://github.com/rhaffle87/tnl-website/pull/19) merged.
CalVer identity: `v2026.12.03.2`, pinned to the application commit above rather
than a later documentation commit.

The frontend artifact came from the exact merged-main
[CI run 47135774289](https://github.com/rhaffle87/tnl-website/actions/runs/47135774289).
All eleven jobs passed. This includes dependency/security, Python 3.11/3.12,
frontend, monitoring, disposable MongoDB, three-engine consent/CSP checks,
Docker builds and disposable Compose integration. The final exact-main CI summary records:

- 69 frontend test files / 962 unit tests passed.
- Python 3.12: 451 backend tests and 142 audit-helper regression tests passed.
  The Python 3.11 job also succeeded; its numeric output is not duplicated here.
- Layout: 32 passed, 10 skipped. Accessibility: 166 passed, 2 skipped.
- Offline/service-worker: 3 passed. Cross-browser consent/strict CSP: 21 passed.
- Disposable MongoDB scenarios passed, including four-process audit-chain checks;
  Mongo scenarios are not added to unit-test totals. Compose and standalone image
  checks verified the non-root media directory and application health.

Skipped cases are not counted as passes. Backend logs recorded 1,279 warnings.
All eight enlarged-hero EN/ID/theme cases passed on the final merged source tree;
this validates the b031 geometry sampling fix independently of the earlier failed
CI run. These CI counts are separate from production smoke checks below.

Post-install artifact/runtime and browser checks passed. The final health sample
was recorded at **23:19:01.087908 WIB / 16:19:01.087908 UTC**, 920.881232 seconds
after installation (reported as 920.9 seconds). Subsequent runtime and alert
checks completed at **23:19:04.157303 WIB / 16:19:04.157303 UTC**, 923.950627
seconds after installation. The health observation duration excludes those final
checks. All six recorded samples were healthy across the four nodes. Prometheus
reported no active alerts; the final backend journal scan found zero new
ERROR/CRITICAL/traceback lines since installation. The public evidence records
both timestamps and the duration basis so the intervals can be reconciled.

## Installed scope and behavioral contract

- Store session bearer credentials as SHA-256 digests and migrate valid legacy
  sessions without extending expiry or recent authentication. Digest replay is
  rejected. The entire old backend service was stopped before starting new code;
  old and digest-migrating versions must not overlap.
- Require the displayed policy revision and known EN/ID locale on every new
  registration. Missing, malformed or changed evidence receives a reload-required
  409. Existing historical registrations remain unchanged.
- Retain immutable, content-addressed policy evidence; reset agreement after
  revision/locale changes and append formula-safe export evidence columns after
  existing columns. Revalidate immediately before insertion. This is not a
  cross-collection transaction serializing independent policy publication.
- Keep cached event content readable while fresh policy lookup is unavailable,
  with registration explicitly disabled rather than accepting stale policy.
- Ship optional minimized aggregate Web Vitals with privacy-preference support
  and an exact TTL-index prerequisite. Production collection remains disabled;
  no real-user performance baseline is claimed.
- Install the external theme bootstrap, then enforce script CSP without
  `unsafe-inline` and with `script-src-attr 'none'` on app and edge. Intentional
  inline style allowance remains.
- Include non-root standalone/container media checks and narrower legacy ledger
  reads. Production continues to use systemd, not a Docker migration.
- Include seven publication seed metadata corrections. No production CMS seed,
  content rewrite or participant mutation was performed.

Installation covered 110 manifest files: 97 public frontend artifacts and 13
backend runtime files. No runtime dependency installation was required. Protected
environment, service and requirement-file baselines were preserved. Production
source comparisons before deployment normalized CRLF/LF for semantic comparison;
installation guards used exact byte hashes.

## Backup, restore and rollback

Fresh backup size: **161,205 bytes**. SHA-256:
`aaf2da81af57bb8221c45ce705a0980281dd982881f544a95f23607fad86b5c8`.
Gzip integrity, private-transfer checksum and isolated authenticated restoration
passed: **25 valid collections, 1,196 documents**. The temporary database was on
loopback port 27018 and was removed. Production was not the restore target.

The initial backup proof recorded the mutable `latest.archive.gz` alias. A separate
read-only identity check resolved and checksum-verified its immutable target:
`/var/backups/tnl/db/tnl-db-20261203-230207-GwaFz4Eg.archive.gz`. Its bytes match
the transferred, restored archive. Both proofs remain part of the evidence.

App snapshot: `/opt/tnl/.deploy-rollback/ops-20261203-8c8dfbf19c79`.
Edge snapshot: `/etc/nginx/.deploy-rollback/ops-20261203-8c8dfbf19c79`.
Existing snapshots were retained. The isolated filesystem rollback drill restored
1,781 original files and removed four newly introduced runtime files. It was a
shadow-directory rehearsal, not a production rollback. Old hashed frontend
assets remain available for clients retaining earlier shells.

Artifact SHA-256:
`f1b5fb956b9226d8f5ddd9b96a6b1d4eb24a135b77ad9fe45e4d8966015fa4d9`.
Rollback to raw-token-only code may require staff to sign in again. Do not restore
raw bearer values or roll back the production database merely to retain sessions.

## Post-install verification and observation

All 97 public frontend checksums and all 13 backend runtime checksums matched.
Public routes `/`, `/admin/login` and `/theme-bootstrap.js` returned strict script
CSP and revalidation headers. Current policy content rehashed to its revision;
unauthenticated auth returned 401. The initial backend log check found no new
ERROR/CRITICAL/traceback lines and app services were active.

Candidate and production each passed twelve portal profiles: mobile 320/390,
tablet 768/1024 and desktop 1440, EN/ID and light/dark variants. Two login-page
profiles passed on each. Checks covered portal heading/hero, facts placement,
responsive registration columns, home width, enlarged desktop navigation,
redirect/password controls and touch targets. No horizontal overflow or JavaScript
page errors occurred. All non-read browser requests were blocked. The smoke
contexts also blocked
service workers and requested reduced motion; they do not verify an existing
client's cached service-worker upgrade or the full-motion experience. Separate CI
offline/service-worker tests passed. These checks
did not submit production registrations, mutate CMS content or authenticate staff.
Physical-device and actual staff-authentication validation are not claimed.

Four additional production policy profiles (390/1440 pixels, EN/ID) confirmed
that the current content-addressed policy page is readable, the native consent
checkbox is required and initially unchecked, and its link carries the displayed
revision. No page errors or policy-page horizontal overflow occurred. These were
read-only checks; no registration was submitted.

The completed observation retained six healthy multi-node samples. The final
runtime check again matched all thirteen backend files and found all app services
active. This is evidence for the recorded observation window, not a guarantee
of future availability. Detailed public evidence is retained in
[`operational-release-evidence.json`](../audit/2026-12-03/operational-release-evidence.json).

## Explicit follow-up boundaries

At 16:06:50 UTC / 23:06:50 WIB on 3 December 2026, both operator-owned Telegram
files were absent. Delivery remains awaiting private configuration and real firing/
resolved acknowledgement. No token or chat identifier belongs in public evidence.
Staff 2FA enrollment, SMTP and Turnstile configuration remain explicitly skipped.
Retention/legal-basis/notice approval requires the owner; these technical safeguards
do not constitute compliance certification.

Historical candidate/test evidence remains in
[the implementation record](OPERATIONAL-FOLLOWUP-2026-12-03.md). Later failures
and review changes are distinct from final exact-main CI; the earlier failed
accessibility run must not be relabeled as successful.
