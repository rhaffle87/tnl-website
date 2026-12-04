# CMS block consistency follow-up — 4 December 2026

This follow-up addresses the confirmed page-builder, publication and public
composition findings. It does not claim a security audit of every repository
file or a production deployment.

## Worktree and scope

- Application worktree: `E:/Projects/tnl-website`.
- Branch: `rhaffle87/fix/cms-block-editor-consistency`, started from `origin/main`
  at `b5cc59d0020d62554f0804700aaf2eb6a248cb4f`, then fast-forwarded to merged
  main `8897a581de66c506f4edbe28dc775a65a77f8f7b` before final verification.
- Monitoring PR #25 is maintained separately in
  `E:/Temp/kilo/tnl-alert-review-20261204`. Its Telegram activation and operator
  delivery acknowledgement are documented in the monitoring runbook.
- Production inspection was limited to public GET requests listing the block
  types on Contact, Publications and Activity. No CMS document or registration
  was changed to test these repairs.

## Findings and resulting behavior

| Finding | Correction | Regression coverage |
| --- | --- | --- |
| Opening another block, closing settings or leaving the builder discarded edits | Dirty-state confirmation, unload warning and bounded per-user/page session recovery | `AdminPageBuilderSafety`, browser editor scenarios |
| Restoring a revision left metadata inputs at their old values | Explicit restore resets inputs to the returned revision; ordinary refetches update clean fields only | Restore/save, failed restore, clean/dirty refetch cases |
| Failed background refresh unmounted the editor | Keep cached editor mounted and show a retryable error banner | Offline refresh/retry with dirty metadata and block JSON |
| Nested/raw editor buffers could replace newer JSON or lose invalid text | Explicit source switching, invalid-draft discard confirmation, recovery of raw and nested buffers | Dual-source and multi-invalid-field recovery cases |
| Generic property controls mixed English into Indonesian Studio | Translate mode controls, property labels, placeholders and validation feedback | EN/ID component and browser coverage |
| Contact/Publications dropped blocks shown by preview | Use the same authored composition on reserved routes and Studio preview | Added, reordered, hidden and removed block cases |
| Accepted Activity/Publications markers rendered blank on custom pages | Implement portable catalogue markers and add them to the EN/ID block library | Portable-marker and catalogue integration coverage |
| Duplicated dynamic blocks emitted duplicate regions/IDs | Render the first visible Activity/Publications/form marker once in document order | Hidden-first and duplicate-marker cases |
| Malformed accepted properties crashed public pages | Validate server-side shapes and skip malformed legacy blocks during public projection; preserve valid siblings | Backend contract/API tests and renderer legacy-data tests |
| Missing image alt bypassed publication checks | Check image/hero/gallery image locations even when alt is absent; support explicit boolean `decorative` | Publication blockers and successful correction cases |
| Image/gallery/hero alternative text did not follow the chosen locale | Use meaningful EN/ID fallback consistently, preserving decorative intent in the lightbox | Thumbnail, image, hero and lightbox cases |
| Localized URLs bypassed URL validation | Validate the base property name for both EN and `_id` URLs, including video embeds | Unsafe localized URL and valid bilingual round-trip cases |

## Composition contract

The CMS, backend and renderer support 26 block types. Activity and Publications
content is represented by `activity_tabs` and `publication_list` respectively.
The Contact page uses its authored `contact_panel`, `contact_form` and `map`.
Visible blocks retain their authored order; hiding or removing a dynamic marker
suppresses that content. Missing markers are not automatically recreated on an
existing CMS document. The library lets editors insert them again.

Compatibility fallback is reserved for a genuinely missing CMS document. A
pending or failed request must not briefly display a form or catalogue that the
CMS may have hidden. Public projection removes hidden blocks, and Studio preview
uses the same composition rules without exposing drafts through public APIs.

The read-only production inventory contained the expected markers:

- Contact: `inner_hero`, `contact_panel`, `contact_form`, `map`.
- Publications: `inner_hero`, `publication_list`.
- Activity: `inner_hero`, `activity_tabs`.

Catalogue modules and reserved-page preview components are loaded on demand.
The first integration build exposed three ineffective dynamic-import warnings;
the corrected build removes those warnings and keeps the main JavaScript chunk
at approximately 484 KB (139 KB gzip), compared with 532 KB (149 KB gzip) in that
intermediate build. These are local build sizes, not real-user performance data.

## Recovery and publication boundaries

Session recovery is scoped to the authenticated user and page, limited to
750,000 characters and 24 hours, and offered through an explicit restore or
discard choice. It is not a saved server draft. Successful saves and intentional
discard/restore clear the relevant browser copy. A missing recovered block is
not silently recreated over a changed document.

Malformed legacy blocks are omitted from the public projection without changing
stored source records. Editors must correct invalid existing data before saving
or publishing it again. Empty blocks remain valid drafts. Publication still
requires the existing content quality gates, permissions, draft isolation and
version comparison checks.

## Verification

Initial new tests reproduced 13 frontend renderer failures, 10 editor failures,
10 reserved-page composition failures, and 47 backend contract failures before
their corresponding fixes. Additional review supplied regressions for failed
refresh, duplicate dynamic markers, source switching and image alternatives.

Backend verification completed with 630 passed and one existing environment
skip (`TNL_TEST_NGINX` required for the real-Nginx test). Focused contract and CMS
boundary suites passed 188 tests; Ruff and mypy passed for the changed helpers.
Machine-readable reports are local ignored artifacts in `backend/test-results`.

Final local verification used Node 26.14.0:

- Full frontend suite: 1,046 passed, zero failures.
- Final strengthened reserved-page/Home singleton regression: 16 passed.
- TypeScript and production build: passed. Main chunk: 484.48 KB / 139.38 KB gzip.
- Lint and `git diff --check`: passed. Existing React lint warnings and the PWA
  `inlineDynamicImports` deprecation remain; these checks are not warning-free.
- Editor browser matrix: 24 passed, zero failures/skips/flaky results.
- Public/preview block-parity matrix after the final CSS fixes: 24 passed,
  zero failures/skips/flaky results.

Both browser matrices cover 320/390 px mobile, 768/1024 px tablet and 1440 px
desktop, light/dark and EN/ID. Parity checks include 200% text, authored ordering,
hidden/removed markers, portable catalogues and accessibility assertions. Editor
checks cover dirty navigation, invalid JSON recovery and revision metadata.
Mobile screenshots were inspected. These are emulated browsers, not physical
device tests. Browser checks use isolated API fixtures, block external delivery,
and do not submit production registrations or CMS changes.

Final independent diff review found no material release blocker. Machine-readable
frontend and browser reports remain ignored local artifacts under
`frontend/test-results`.

The first PR CI run exposed 20 existing browser scenarios whose fixtures still
omitted Contact/Activity CMS records or supplied an empty Activity composition.
Those fixtures are updated to contain the published dynamic markers; the
assertions remain intact. An empty authored composition continues to suppress
its catalogue. All 20 affected browser cases passed under the existing a11y
configuration after this fixture correction, without skips or flaky results.
Release readiness requires the replacement CI run to pass.

A read-only compatibility check against the current public API verified eight
published CMS pages and all 23 returned blocks against the new validator and
projection: zero blocks omitted, source inputs unchanged. Settings and sitemap
reads found no additional custom page slugs. This covers currently public
records, not private drafts or historical revisions.

## Operational status

These repairs require a frontend and backend release. Commit, PR, merge and
deployment states must be recorded independently; a passing local build is not
evidence that production has received these changes.
