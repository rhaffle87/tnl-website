# Changelog

User-visible milestones are grouped by the original production deployment date.
The initial CalVer tags and GitHub release records were backfilled on
3 December 2026; their creation/publication timestamps are not the original
deployment timestamps. Each tag identifies the exact historical application
commit, not a later documentation or infrastructure-only change.

## Unreleased

### Main integration

- Reconcile the CMS/event release branch with the reviewed dependency updates
  already merged into `main`: Node 26 builder/CI, Motion 14, Node 26 types,
  paired Vitest/V8 coverage 5.1.2 and bcrypt 5.
- Retain the newer dependency hardening overrides, serialized frontend tests,
  request/media security checks and Telegram configuration regressions.
- Preserve legacy bcrypt verification and UTF-8 password-limit tests alongside
  the newer authentication tests. Regenerate the npm lock from the merged manifest.
- Use an up-to-date `main` as the development baseline after protected PR #17
  merges. Historical application tags continue to identify deployed versions;
  this repository integration is not a production deployment.

See the [branch integration record](docs/ops/MAIN-INTEGRATION-2026-12-03.md).

### Operations and repository maintenance

- Add Telegram routing with a separate bot-token file, validated numeric chat ID,
  plain-text messages and both firing/resolved notifications. Existing webhook
  routing and the explicit no-delivery default remain available. Real Telegram
  delivery is not enabled until operator-owned bot and chat configuration exists.
- Record the successful Cloudflare MCP purge of 12 legacy asset URLs and their
  corrected revalidation headers on 3 December 2026.
- Switch the scheduled MongoDB dump to a dedicated account with `read` on `tnl`;
  verify a fresh archive and restore it to an isolated authenticated instance.
- Establish repository description/topics, additive labels, release-note
  categories and a documented historical release policy.

These follow-ups do not change the installed frontend/backend application SHA.
See [operational closeout](docs/ops/OPERATIONAL-CLOSEOUT-2026-12-03.md).

## [2026.12.03] - 2026-12-03

Application: `aacd54f9adc87f3d80fb240bf2b6c2ce433ea31c`.

### Fixed

- Fill the shared event masthead's available height without a large lower gap;
  preserve fluid event-fact typography and content-driven growth.
- Keep desktop navigation controls reachable at 200% text size through a bounded
  internal scroll region, with keyboard focus revealing the focused link.
- Restore registration error-field/summary focus and dialog opener focus.
- Preserve compact CMS rows and responsive controls across viewport changes.
- Enforce browser-origin/private-cache boundaries and media path safeguards.
- Correct unsupported claims in fallback privacy copy.

### Maintenance and verification

- Harden dependency resolution, Docker build contexts, backup tooling, monitoring
  rules and exact-commit CI on feature branches.
- Latest application CI: ten jobs successful, 953 frontend unit tests,
  166 accessibility/behaviour cases, 32 geometry checks and three PWA checks;
  configured skips are detailed in the release report.
- Twelve live responsive profiles and 93 public artifact hashes verified.
- Scheduled backup recovery, isolated database/media restore drills and protected
  main-branch checks are recorded separately from application deployment.

Evidence: [hero release](docs/ops/EVENT-PORTAL-RELEASE-2026-12-03.md),
[preceding hardening release](docs/ops/HARDENING-RELEASE-2026-12-03.md).

## [2026.12.02] - 2026-12-02

Application: `414baffafb080abf83839a9ae50c8a3cfb2cb483`.

### Added

- Automatic shared event portals at `/activity/events/<slug>` for CMS-published
  events, including TNL PKM, without a new route or code edit per event.
- Duplicate events as independent drafts with new IDs/slugs; do not copy
  participants, registration history or private WhatsApp group invites.
- Render CMS-configured registration forms inline on the event's own portal.
- Use the WIB business calendar for registration windows, inclusive deadlines
  and calendar-dependent public cache keys.
- Add event hero media, campaign artwork, editorial sections and restrained motion.
- Add responsive CMS event actions and sandboxed portal previews by device width.

### Verification boundary

- Final responsive release: 24 responsive cases, 24 event/CMS cases, 12 live
  public profiles and 92 artifact hashes passed.
- Full unit run was 946/952; all affected suites subsequently passed 76/76.
  A second full-suite pass and exact-SHA remote CI were not claimed for that release.
- Later 3 December hardening resolved separately tracked dependency/operational work.

Evidence: [event CMS history](docs/cms-admin-design-research.md),
[responsive frontend release](docs/design/FRONTEND-DESIGN-RELEASE-2026-12-02.md).

## [2026.12.01] - 2026-12-01

Application: `7e395d0c9dffeaef9202c8770cb82a01aa23e246`.

### Added

- Unified CMS actions, clearer editor saves and compact administration layouts.
- Automatically select the latest published event for the announcement popup,
  retaining manual mode and bilingual content.

### Fixed

- Preserve waitlist CTA behaviour and explicit manual labels.
- Dismiss the announcement on navigation and persist event-specific dismissal.

### Verification boundary

- Popup-focused frontend tests 72/72, backend tests 17/17, isolated browser
  tests 8/8 and four live public profiles passed.
- Fifty critical public artifact hashes matched. These were focused checks,
  not a new full application test suite.

Evidence: [recorded CMS/popup release](docs/research/cms-admin-design-research.md#hasil-deploy-popup-event-2026-12-01).

## Earlier development history: 17-30 November 2026

The repository begins at `5e3e601` on 17 November 2026. Earlier commits cover the
public site/CMS baseline, certificates, publications/member linking, practicum
resources, infrastructure tooling, caching, access controls and design refinements.
They remain available in Git history. No earlier deployment certification or
artificial historical release tag is inferred from a commit title alone.

[2026.12.03]: https://github.com/rhaffle87/tnl-website/releases/tag/v2026.12.03
[2026.12.02]: https://github.com/rhaffle87/tnl-website/releases/tag/v2026.12.02
[2026.12.01]: https://github.com/rhaffle87/tnl-website/releases/tag/v2026.12.01
