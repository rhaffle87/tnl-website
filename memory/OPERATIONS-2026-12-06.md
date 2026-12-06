# Production follow-up, 6 December 2026

Application commit `d58ff6bf346f915054ab80c9466b05492a2b829a` was activated
through SSH over Tailscale at **18:13:28 WIB**. The public release marker and
frontend/backend readback matched at 18:13:36 WIB. Documentation commits after
this application commit do not require another application deployment.

## Delivered and verified

- Development is on `main`. The earlier 18 local and 29 remote branches were
  removed with a verified recovery bundle outside Git. A subsequently recreated
  remote feature branch was integrated into `main`, archived outside Git, and
  removed again. No open pull requests remain. Branch protection was preserved;
  no force-push was used.
- The lint cleanup, extended event registration deadline, editorial portal
  asset, and optional bilingual partner category changes are included. Concurrent
  commits were preserved. Frontend lint and TypeScript pass with zero diagnostics.
- All eleven CI jobs passed for the deployed application, both in the existing
  exact-source run [47630765186](https://github.com/rhaffle87/tnl-website/actions/runs/47630765186)
  and the subsequent [main run 47642036473](https://github.com/rhaffle87/tnl-website/actions/runs/47642036473).
  These include backend checks, frontend coverage/build, browser geometry and
  accessibility, cross-browser consent/CSP, dependency security, monitoring
  configuration, MongoDB integration, both image builds and Compose integration.
- The release installed the unchanged CI frontend artifact plus its release
  marker: **98 files**, verified through public URLs. The two reviewed backend
  runtime sources matched committed bytes. Existing immutable assets, protected
  secrets and edge configuration were preserved. A real shadow rollback drill
  and three targeted failure/signal recovery tests passed. The initial attempt
  stopped before activation because its narrow import check omitted an explicit
  CTA-schema import; the corrected check passed before the successful release.
- A fresh database backup was transferred privately over Tailscale and its
  SHA-256 matched: `53e428b401dc12c2a46e482a77a8c195f5f598f41a52cc2187baa2168b3220dc`.
  Separately, an earlier fresh backup was restored twice into an isolated,
  loopback-only MongoDB process: **27 collections / 1,253 documents**, full
  validation, matching collection data hashes and indexes. Production was not
  restored or stopped. Both temporary restores were removed and the isolated
  process was stopped.
- Real production write checks passed: registration with a **4 MiB attachment**,
  persisted attachment keys and policy evidence, signed download byte equality,
  duplicate rejection, authenticated media upload/read/delete, and **413** for
  an oversized admin upload without a persisted rejected asset. Exact owned
  fixtures were removed; registration/media counts returned to 50/65. No real
  notification was sent.
- The historical metadata migration was staged against a restored copy, applied
  twice to prove idempotence, and rolled back to identical BSON. It was then
  applied to all **50 production registrations** with private preimages and
  optimistic concurrency checks. Attachment metadata is complete, matches the
  original upload references, and every referenced attachment exists.
- **14 verified consent records** were preserved. The other **36** are explicitly
  classified `legacy_unverified`; their original acceptance, timestamps and data
  remain unchanged. Missing historical policy revisions/locales were not invented.
  Both archived policy hashes validate. This closes the migration task without
  claiming that old consent evidence has been recovered.
- CTA blocks already existed on **8/8 published system pages**, so no redundant
  content migration was run. Current public image references already use WebP;
  the scan found zero referenced PNG URLs. Original PNG files were retained for
  historical revisions and rollback.
- Eight unavailable practicum resource URLs were confirmed to be seed
  placeholders. They were removed from four current CMS resource lists, with
  original values retained in private preimages and CMS revisions. Publication
  and download flags stayed unchanged. Current resource lists have no missing
  files; historical revisions intentionally retain their original URLs. Actual
  teaching materials were not created or claimed to have been recovered.
- Live Chromium checks passed **12/12**, EN/ID across six viewport profiles and
  100%/200% text: **360 measurements**, zero geometry issues and zero JavaScript
  page errors. The browser run blocked non-read requests. Monitoring readback
  showed **12/12 targets up**, no active alerts, and ready Alertmanager.

## TCP investigation and evidence limits

The earlier two TCP timeouts were investigated using node journals, Tailscale
status/netcheck/ping, repeated concurrent connections and VM-to-VM comparisons.
The follow-up reproduced two synchronized five-port timeout bursts from the
Windows observer across all four VMs; all ten retries recovered. Three
VM-to-VM comparisons passed, public health remained healthy, and the observed
connections used the Singapore DERP relay. The extended post-release observer
also records initial failures and recovered retries separately.

The evidence identifies the shared observer-to-tailnet path as the failure
scope. It does **not** establish the exact historical packet-loss cause within
Windows, its network, or the relay path: the local incident log is empty. Do not
rewrite this as a proven server outage or claim every initial TCP probe passed.
Deployment operations retain bounded timeouts and inspect remote state after
an interrupted command before retrying a mutation.

Physical-device testing and real notification delivery were explicitly excluded
by the owner's “tidak usah” response. Viewport emulation is the recorded browser
coverage. Production SMTP is not configured; no delivery claim is made.

## Evidence and recovery

The operator evidence directory is
`E:/Temp/tnl-followup-20261206T060342Z/`. Its final `REPORT.md`,
`completion-proof.json` and `manifest.json` summarize the completed session;
individual proofs retain timestamps, source hashes, CI identity and readbacks.
The extended observer writes `followup-observation-proof.json` there. Private
archives, participant preimages and raw diagnostics are excluded from public
reports and the repository.

The activated rollback snapshot is
`/opt/tnl/.deploy-rollback/followup-20261206-d58ff6bf346f-attempt2`.
Production metadata preimages are root-only under
`/var/backups/tnl/followup-metadata-20261206/` on the application VM. Inspect
concurrent state before any targeted restoration; never restore the entire
production database merely to undo this metadata migration.

The migration is an explicit maintenance command, not a startup side effect.
Keep future development directly on `main`, run relevant checks and preserve
branch protection. Do not seed production or replay archived migrations to
manufacture missing content or consent evidence.
