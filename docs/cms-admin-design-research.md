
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

## Automatic Open House style portals — 2 December 2026

Correction to the previous release: event duplication and inline forms were deployed, but the
Open House portal layout was still a dedicated page. Commit `da467dc41ace63e231348ff720b327a349f09742`
now renders a generic CMS event portal at every published `/activity/events/<slug>` route.
The portal uses the Open House visual structure with event-specific hero media, bilingual facts,
program, contacts, documentation and registration. No event-specific route or code edit is required.
The existing dedicated Open House route remains compatible.

Verification: 88 focused tests, lint, typecheck and production build passed. A new test first
reproduced the missing portal layout. All 24 browser regressions passed, including duplicate,
edit, publish and portal checks from CMS in EN/ID across desktop/mobile and light/dark profiles.
Production: 51/51 artifact hashes matched; four portal browser profiles passed with zero page
errors and zero application writes. All infrastructure health checks passed; backend error
journal empty. Backend source and production environment unchanged.
Backup: `tnl-backup-20261202-090546.archive`, 961.75 KB, SHA256
`002415ab7fd679f1952ef220b995d3474ab5d1c323910ee1801cd79f4110d1fb`.
Rollback snapshots: CT 103 `/opt/tnl/.deploy-rollback/20261202-090544`;
CT 102 `/etc/nginx/.deploy-rollback/20261202-090544`. Earlier snapshots retained.

## New event portal creation flow - 2 December 2026

Application commit: `992bf7b2b87017ec12cd6e40e82e2b2690eac051`.
Every published CMS event now exposes the same Event portal action in the event list and editor.
Remove the Open House-only portal action and explain automatic portal availability in CMS Events.
New events use the shared portal immediately after publication; duplication is optional.
Published events with working drafts keep stable live links when the draft slug changes.

Verification: 126 focused tests and all 32 isolated browser tests passed, including fresh event
creation, publication and navigation from both CMS and the public list, with zero duplicate calls.
The browser matrix covers desktop/mobile, light/dark and EN/ID. Lint, typecheck, production build
and diff checks passed. This release did not rerun or claim a clean full frontend suite.
All 51 public artifact hashes matched the release manifest. Production navigation to TNL PKM
at `/activity/events/item` passed four browser profiles with its inline registration form,
zero JavaScript errors and zero application data writes. Infrastructure health checks passed;
backend error journal empty and production environment unchanged. Frontend-only deployment.

Fresh backup: `tnl-backup-20261202-095949.archive`, 965.1 KB, SHA256
`01d2832542ac11201c610755923edc5deba413b3d9f262509c679b39a673b35e`.
Rollback snapshots: CT 103 `/opt/tnl/.deploy-rollback/20261202-095947`;
CT 102 `/etc/nginx/.deploy-rollback/20261202-095947`. Earlier snapshots retained.

## Editorial event portal redesign - 2 December 2026

Application commit: `86c7829038a4fec8bd6ed4435acddd69c35c9812`.
Redesign the shared CMS event portal with a serif editorial masthead, framed intact poster,
scannable facts, in-page navigation, a separate reading section, numbered programme,
and a two-column registration desk that stacks on mobile. Optional media and sections
adapt to each CMS record; no per-event page setup is required. Gallery images are deduplicated.
Styles are scoped to `.event-portal`; the dedicated legacy Open House page remains intact.
Use existing GSM theme tokens and the already-bundled Lora font. No new dependencies.

Verification: 129 focused unit/component tests passed. All 40 browser regressions passed,
covering fresh creation, duplication, publication, canonical WIB registration and popup flows.
After visual refinements, all eight editorial layout cases passed again on the final build,
including EN/ID, desktop/mobile, light/dark, 320px reflow, keyboard focus and Axe WCAG A/AA.
Lint, typecheck, production build and diff checks passed. Existing Vite configuration and
inlineDynamicImports deprecation warnings remain; no full frontend suite pass is claimed.
Read-only TNL PKM metadata was also previewed with the candidate and visually inspected.

Production: 52/52 artifact hashes matched. Four read-only browser profiles passed navigation
from Events to `/activity/events/item`, serif font, form header layout, inline registration,
viewport fit and canonical business date, with zero page errors and zero application writes.
All infrastructure health checks passed. Backend error journal empty; environment unchanged.
Fresh backup: `tnl-backup-20261202-102455.archive`, 965.72 KB, SHA256
`412a6d9eafaa6e6a85ee3d6d0cdcb02fe7e08ff1dce9e5df21e1ed966bea4c35`.
Rollback snapshots: CT 103 `/opt/tnl/.deploy-rollback/20261202-102453`;
CT 102 `/etc/nginx/.deploy-rollback/20261202-102453`. Earlier snapshots retained.

## Cinematic hero and finite motion - 2 December 2026

Application commit: `bb0d1dc44ab32e7d1bb1fc3413e4097d75f6d1b7`.
Use the first available CMS cover/poster/gallery asset as a full-width decorative hero backdrop.
Add a vertical transparent Obsidian gradient with an Oklab interpolation enhancement and
fallback syntax, large serif title, inverse hero text and an accent CTA. Preserve the full,
accessible poster below the hero in the overview. Events without imagery use a solid hero.
Stagger the eyebrow, title, host, CTA and facts once with opacity/transform animations.
Enable motion only for no-preference; reduced motion keeps all content visible and static.
Keyboard focus cancels hero entrances, and CTA arrow feedback stays under 200ms.
No looping animation, JavaScript scroll listener, new dependency or backend change.

Verification: 129 focused tests passed. The 40-case browser run passed 36 cases and exposed
one contrast defect in the back link in four light-theme registration cases. Fix the link
foreground, then rebuild and pass all eight targeted desktop/mobile light cases covering
those failures plus gradient, motion, reduced-motion, keyboard, 320px reflow and Axe checks.
Do not interpret this as a clean single full-suite run. Dark-theme, create, duplicate and popup
cases passed in the initial run. Lint, typecheck, build and diff checks passed; existing build
configuration deprecation warnings remain. Candidate imagery was visually inspected.

Production: 52/52 artifact checksums matched. Four read-only browser profiles passed the live
TNL PKM portal, CMS backdrop selection, entrance animation, reduced-motion visibility,
inline form, business date and viewport fit with zero page errors and zero application writes.
All infrastructure nodes healthy; backend error journal empty; environment unchanged.
Fresh backup: `tnl-backup-20261202-105716.archive`, 988899 bytes, SHA256
`66f5f8e2e866ce028d5501b47a48ac77bd30a1a7501b37319387af35d35670b7`.
Rollback snapshots: CT 103 `/opt/tnl/.deploy-rollback/20261202-105714`;
CT 102 `/etc/nginx/.deploy-rollback/20261202-105714`. Earlier snapshots retained.

## Campaign identity and responsive registration - 2 December 2026

Application commit: `fa9bdb1d0cca83632f5b96e834556ce170d5143c`.
Separate CMS hero artwork from the event poster. Supply an original text-free network SVG
when no dedicated hero is configured, retaining the event poster in the overview.
Expose optional hero_image, validated hero_position (center/top/bottom), portal_accent
(sand/sage/pearl), and per-question section (auto/details/responses/documents) in CMS.
Defaults keep existing records compatible; create, publish and duplicate preserve settings.
No production CMS records were modified to apply the new default artwork.

Scope the transparent compact navigation to loaded event portals; keep normal chrome for
loading/unavailable states and other routes. The header becomes solid on scroll and retains
the existing mobile dialog, focus return, language and theme controls. Group portal form
questions into native fieldsets while preserving authored order, field names, conditional
visibility and submission behavior. Stable group keys preserve native file selections when
an earlier conditional section appears. Existing registration dialogs remain ungrouped.

Verification: full backend suite 411 passed. Frontend focused run 147 passed, followed by
65 registration/chrome/detail checks including the native file retention regression (these
runs overlap; do not sum them as unique tests). All 40 isolated browser regressions passed.
After final grouping/header refinements, all eight layout cases passed on the final build,
covering EN/ID, light/dark, 320/390/768/1024/1440px, menu focus, reduced motion, Axe checks,
CMS accent/focus publication and actual browser file retention. Lint, typecheck, build,
Ruff and diff checks passed. Existing build deprecation warnings remain. No full frontend
suite pass is claimed. Candidate desktop/mobile artwork was visually inspected.

Deployment changed frontend and backend/models/content.py only, guarded by production
baseline hashes. No dependency installation, database migration or content mutation.
Production: 53/53 artifact hashes including SVG matched. Backend model SHA256:
`36af7038f85967bfa190b7c2ae0bb66eefcd9c7e72c360cfb739ce15987aafba`.
Service configuration and environment hashes unchanged. Four read-only browser profiles
passed live TNL PKM artwork selection, transparent header, grouped form, keyboard navigation,
canonical date, motion and reduced motion with zero page errors or application writes.
All infrastructure nodes healthy; backend error journal empty.
Fresh backup: `tnl-backup-20261202-112430.archive`, 995128 bytes, SHA256
`fbdb63724bccef9cb7564f10abb00a6b78b28d0e90cfa5c14b6b34c498fa4a8b`.
Rollback snapshots: CT 103 `/opt/tnl/.deploy-rollback/20261202-112430`;
CT 102 `/etc/nginx/.deploy-rollback/20261202-112430`. Earlier snapshots retained.
