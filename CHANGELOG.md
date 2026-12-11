# Changelog

User-visible milestones are grouped by the original production deployment date.
The initial CalVer tags and GitHub release records were backfilled on
3 December 2026; their creation/publication timestamps are not the original
deployment timestamps. Each tag identifies the exact historical application
commit, not a later documentation or infrastructure-only change.

## Unreleased

### CMS audit hardening, event selection portal & scoped registrar tools (`3b98759..1f55c0a`)

- **Event Selection Announcement Portal (`4d30e58`, `6b9cea3`, `fb25daf`):** Added
  whole-page `100svh` 2-step NRP selection lookup at
  `/activity/events/:slug/announcement` and `/announcement/:slug` backed by rate-limited
  `POST /api/public/events/{slug}/announcement/check`, private
  `announcement_accepted_list` / `announcement_whatsapp_url` projections, onboarding
  `next_steps`, and CMS Follow-Up & Selection Announcement controls with TSV bulk paste.
- **Scoped registrar exports & accurate event badges (`3b98759`, `0d01a39`):** Scoped
  registrar XLSX and CSV exports to the active `event_id`/`status` filters, removed
  redundant/unused columns, added event-title filename fallbacks for generic slugs, added
  distinct closed vs full/waitlist status badges, supported `extended_registration_deadline`,
  and cleared legacy `reg_close_date` when `registration_deadline` is set.
- **Custom equipment categories & partner controls (`35cf171`):** Enabled manual custom
  equipment categories in the CMS and dynamic filter pills on public equipment listings,
  alongside configurable partner category controls.
- **Full-stack & CMS audit hardening (`e42cfe6`, `4561bca`, `3f45a53`, `749b06c`):**
  Pruned legacy gallery fields on asset removal; hardened media dot-segment path
  checks, AVIF magic-byte sniffing, ZIP-based `.pkt` detection, and WebP derivative writes;
  enforced `pages:edit` on `lab-photos` mutations, strict `super_admin`/`registrar` gates on
  registrar management actions, `super_admin`-only `MailOutbox` visibility, and
  canonical 4-division `DivisionSelector` scoping (`media`, `academics`, `event`, `research`);
  added CSV `formula_safe` neutralization across registrar, content, and audit exports; refined
  `quality.py` (`orcid`/`website` in `MemberSocial`, empty `funding` handling, `news_feed` /
  `collection_list` exemptions, `cta_band` `&` preservation); and fixed editor raw-HTML
  buffering, Media Picker preselection & pagination, Settings retention drafts, Pages URL
  parameter sync, and repeater state handling.
- **Dependencies, containers & CI consolidation (`1f55c0a`, PR `#36`):** Consolidated
  Dependabot PRs `#29`–`#35` cleanly onto `main` (FastAPI `0.165.1`, Uvicorn `0.55.0`,
  Cryptography `>=51.0.0`, bcrypt `5.1.0`, React/Vite/oxlint updates, `@testing-library/jest-dom`
  `8.0.0`, `actions/setup-node` `v7.2.0`, `python:3.15-slim` & `node:26-slim` Docker bases) and
  cleaned up all stale non-`main` branches, worktrees, and stashes.

### Earlier Dec 3–6 CMS & public hardening (retained)

- Keep the mobile member profile inside the viewport at 200% text, with flexible
  portrait sizing, wrapping role labels and reachable dossier content.
- Verify the separate scroll-exit and scroll-dissolve effects, scroll-back and
  reduced-motion behavior; isolate geometry test output from other browser suites.
- Cap admin media and lab-photo requests at 11 MiB before multipart parsing,
  count streamed bytes even with missing or understated lengths, close partial
  temporary uploads on rejection, and bound lab-photo file reads to 10 MiB + 1.
- Use the configured quote font for mobile member-profile serif text.
- Bound admin media-upload reads to the 10 MB limit plus one detection byte,
  rejecting oversized files before storage or metadata writes.
- Require affirmative contact-form consent on the server, record its language,
  source notice version and acceptance time for new messages, and keep contact
  responses private and non-cacheable. Historical consent is not backfilled.
- Index attachment references on new registrations and narrow individual upload
  access lookups while preserving erasure, retention and shared-reference checks.
  Existing unindexed registrations retain the compatibility path.
- Preserve unsaved page edits and recoverable raw JSON, use the same block
  catalogue in editor and renderer, and honor authored block order and visibility.
- Keep dynamic contact, activity and publication sections consistent in previews
  and published pages, including localized validation and image descriptions.
- Add structured collection editors, clearer Registrar answer and attachment
  previews, and registration attachments in the authorized Media Library.
- Archive selected audit entries without rewriting historical hashes; retain
  archived evidence for verification and export. Background workers do not
  automatically delete audit history.
- Allow optional registration email addresses without inventing a student email
  address from the submitted student number.
- Refine the responsive footer, partner marquee, contact hero and CMS layouts;
  keep event capacity managed in CMS without displaying it in the portal facts.
- Improve light-theme draft status contrast and let public headings, member
  filters and certificate controls wrap on narrow screens at enlarged text sizes.
- Support direct-to-main integration at the owner's request while retaining strict
  required CI checks and prohibiting force pushes and branch deletion.

### Public pages and search metadata

- Reuse the shared event portal for event detail pages and the Open House alias.
- Show catalogue excerpts on the homepage, load activity collections on demand,
  and replace automatic gallery rotation with visitor-controlled navigation.
- Keep contact form feedback accessible, prevent repeated submissions, and retain
  readable contact/footer layouts on narrow screens and at enlarged text sizes.
- Use native scrolling with immediate route restoration and deferred CMS anchors;
  show reading progress only on news articles.
- Deduplicate and escape server/client search metadata, preserve published
  canonical slugs, and localize initial HTML using the configured site language.
- Return noindex HTML shells with 404 for missing public content and 503 for
  temporary lookup failures; keep previews and private certificate pages noindex.
- Preserve escaped paths and preview queries through the SEO proxy, and keep
  static administration pages out of search indexes with a private robots header.

### Responsive footer and CMS

- Reserve the mobile registration bar's measured height so footer links and the
  back-to-top control remain reachable at 200% text size in English and Indonesian.
- Let mobile registration actions and footer legal links wrap within narrow
  viewports; clear the reserved space when the bar is hidden or dismissed.
- Preserve the responsive gradient footer wordmark and deduplicate repeated CMS
  tag/media-list entries when parsing editor input.
- Make waitlist FIFO fixtures deterministic at BSON millisecond precision and
  cover stable ID ordering when timestamps tie.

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
  categories and a documented historical release policy. (That 3 December closeout
  note covered ops-only changes; later commits `3b98759..1f55c0a` updated both
  application sources and dependencies.)
  See [3 December operational closeout](docs/ops/OPERATIONAL-CLOSEOUT-2026-12-03.md) and
  [6 December operations record](memory/OPERATIONS-2026-12-06.md).

## [2026.12.03.2] - 2026-12-03

Application: `8c8dfbf19c7908700c0fec82080500dda0f35503`.

### Operational safeguards

- Require the displayed policy revision and EN/ID locale for every new event
  registration; return a reload-required 409 for old or incomplete forms.

- Store session bearer values as non-replayable digests, upgrading legacy sessions
  without extending expiry; preserve recent-auth and session revocation behavior.
- Bind new registration forms to a content-addressed policy revision, retain the
  original EN/ID policy text, and reject stale acceptance with localized feedback.
- Add optional first-party aggregate Web Vitals with browser privacy preferences,
  payload minimization, bounded storage and a default-off bilingual CMS setting.
- Extract early theme initialization to an external script and enforce stricter
  script CSP on app and edge; add non-root Compose checks and narrower ledger reads.
- Add Chromium/Firefox/WebKit consent/CSP checks and bilingual event field help.
- Correct seven seed publication identifiers/creator lists from primary metadata;
  retain separate proposals for CMS review. Production content is not rewritten.

The exact-main artifact is installed and the 15-minute production observation
passed with no active alerts or new backend journal errors. Telegram still awaits
private configuration. See the
[release report](docs/ops/OPERATIONAL-RELEASE-2026-12-03.md).

## [2026.12.03.1] - 2026-12-03

Application: `9e57a7f1a4450395840242652a24b15480c085f6`.

### Main integration and dependencies

- Deploy the protected PR #17 integration from `main`, retaining CMS/event
  features, dependency overrides, serialized tests and security regressions.
- Install the exact-SHA CI frontend artifact built with Node 26 and Motion
  14.14.0; retain paired Vitest/V8 coverage 5.1.2 and Node 26 types.
- Align backend requirement metadata with bcrypt 5.0.0. All 47 locked runtime
  versions and 41 Python source files already matched (normalizing line endings
  for source comparison); no installation, backend restart or migration was needed.

### Release verification

- Pass all ten post-merge CI jobs, twelve candidate/twelve production portal
  profiles and two candidate/two production login profiles. Authenticated CMS
  flows use isolated CI fixtures, not production content writes.
- Verify 95 installed artifact hashes and all 93 public frontend hashes.
- Create a fresh backup and application/venv/config snapshot. Rehearse filesystem
  rollback in isolation and restore the new archive into authenticated temporary
  MongoDB: 25 valid collections, 1,190 documents.
- Preserve 45 source/config baselines and 88 installed distributions. All recorded
  monitoring samples across more than an hour were healthy, with no active alerts
  or new backend error lines. The initial workstation watcher stopped on two TCP
  timeouts; the release report preserves that failed check separately.

See the [release report](docs/ops/MAIN-RELEASE-2026-12-03.md) and
[public evidence](docs/audit/2026-12-03/main-release-evidence.json).
Telegram delivery remains awaiting private bot/chat configuration.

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

[2026.12.03.1]: https://github.com/rhaffle87/tnl-website/releases/tag/v2026.12.03.1
[2026.12.03]: https://github.com/rhaffle87/tnl-website/releases/tag/v2026.12.03
[2026.12.02]: https://github.com/rhaffle87/tnl-website/releases/tag/v2026.12.02
[2026.12.01]: https://github.com/rhaffle87/tnl-website/releases/tag/v2026.12.01
