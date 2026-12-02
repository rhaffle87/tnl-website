# Frontend design implementation - 2 December 2026

## Scope and release state

Implemented locally following `FRONTEND-DESIGN-RESEARCH-2026-12-02.md`. This pass refines the shared event portal, homepage hero rhythm/motion, CMS event listing/editor, and actual event portal preview. It does not replace every public page or every CMS resource preview.

No server access, production mutation, deployment, Git commit or push was performed in this pass. Existing backend, infrastructure and audit changes in the working tree were preserved.

## Applied design

- Shared event portal: stronger serif title hierarchy, restrained accent, generous editorial spacing, readable description measure, full hero background and existing transparent vertical gradient/focal position. Poster remains separate and uncropped. Empty optional sections follow existing content conditions.
- Responsive composition: desktop registration has two columns; tablet and mobile stack. Container queries adapt portal sections to their available width. Long contact addresses wrap, media retains intrinsic dimensions, and mobile hero uses dynamic viewport height.
- Homepage: refined hero spacing and tablet composition, retaining the established heading scale. Replaced decorative repeating hero motion with short entrance motion and removed looping footer effects. Existing reduced-motion support remains.
- CMS event listing: compact semantic table, keyboard-accessible local horizontal scrolling, sticky action column. Small containers hide the thumbnail and redundant Edit control; the title link and action menu remain. This is not a card-based list replacement.
- CMS event editor: wrapping toolbar/status groups and viewport-aware modal dimensions. Existing draft, publish, permissions, local recovery and API behavior remain.
- Event preview: the actual public EventPortal renderer inside a sandboxed iframe. Presets are Mobile 320 px, Tablet 768 px and Desktop 1280 px. The canvas scrolls locally when the selected preset is wider than the editor viewport. EN/ID preview is independent of application locale.
- Preview safety: explicit public event projection excludes private invitation/history fields; no registration mutation hook mounts; disabled fieldset and submit guard prevent registration submission. External links cannot navigate; fragment links scroll inside the preview. Escape in the iframe closes preview and returns focus to the trigger.
- Preview availability is illustrative: the notice explicitly says dates and capacity remain calculated by the server. Preview does not claim authoritative admission status.
- Removed the unreachable legacy event preview branch rather than maintaining a second representation.

## Verification

| Check | Result |
| --- | --- |
| Focused unit/component/style tests | 140 passed across four files before removal of the unreachable legacy branch |
| New responsive browser suite | 24 passed across six profiles and EN/ID |
| Existing portal/new-event/duplicate-publish browser regressions | 24 passed across four profiles and EN/ID |
| Full frontend unit suite, first run | 950 passed, 2 failed out of 952; both failures were page-builder menu tests |
| Isolated page-builder locale rerun | All 57 passed without assertion or timeout changes |
| Full frontend suite, single-worker run | 951 passed, 1 failed out of 952; the only failure was a source-string assertion for the removed legacy event preview |
| Corrected preview/alt-text tests | All 10 passed after updating the obsolete source assertion and verifying actual poster alt text in EN/ID |
| Final preview browser check after legacy preview removal | 12 passed across six profiles and EN/ID |
| Final lint, typecheck and production build | Passed; lint warnings remain in existing code |
| Git diff whitespace checks | Passed; Git reported existing LF/CRLF notices |

The first full run overlapped browser tests. The isolated rerun passing does not prove the exact cause of its two failures. Both page-builder cases passed in the single-worker full run. Its only failure expected the removed legacy preview to call `adminEventCoverAlt`; the replacement preview uses the public renderer and the localized event title as meaningful poster alt text. The stale source assertion was updated to require the shared preview, and actual EN/ID poster alt assertions were added and passed. No application source changed after that full run. The entire suite was not run a third time after these test-only corrections; the full-run result remains recorded as 951/952 rather than presented as a clean 952/952 run.

Responsive profiles: 320 x 800 light touch, 390 x 844 dark touch, 768 x 1024 light touch, 1024 x 768 dark touch, 1440 x 900 light and 1440 x 900 dark. Tests check document overflow, expected registration columns, real iframe viewport widths, both preview locales, disabled submission including a synthetic submit event, private data omission, Escape/focus return, and automated portal accessibility checks. Automated accessibility checks are not a complete compliance certification.

Screenshots were visually inspected using two local contact sheets: `E:/Temp/kilo/tnl-responsive-review.png` and `E:/Temp/kilo/tnl-responsive-review-secondary.png`. Inspection covered portal hero, registration, contacts/footer, homepage tablet composition, CMS event list and preview dialog across mobile/tablet/desktop. Current CMS preview screenshots are in `frontend/test-results/responsive-design/`; the contact sheets also preserve the public/layout observations from the earlier complete responsive run.

Evidence logs are local in `E:/Temp/kilo/tnl-responsive-*.log`; test outputs are ignored generated artifacts. Browser tests used fictional local fixtures and blocked external requests. No production event or participant data was submitted.

## Modern Web Guidance applied

- I applied responsive-design: "Use dynamic viewport units (`dvh`, `dvw`) instead of `vh`/`vw`" for mobile hero/modal height, while retaining bounded fluid typography and media geometry.
- I applied form-factor-adaptation: "Let components respond to their container" through portal/editor/table container queries and retained 44 px preview controls.
- I applied responsive-table: "The core of a responsive table is maintaining the relationship between data cells and their headers." The event list keeps native table semantics with local scrolling and accessible actions.
- I applied motion: "Keep the final state". Decorative animation ends visibly, reduced-motion retains content, and persistent decorative loops were removed in the touched hero/footer/CMS badge.

Guidance was retrieved with the repository Modern Web Guidance skill version `2026_11_10-47b4c80e`. No dependency was added for this design work.
