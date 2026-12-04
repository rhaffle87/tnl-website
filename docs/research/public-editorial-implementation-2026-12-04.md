# TNL public editorial design implementation

Date: 4 December 2026  
Scope: public web routes only; no CMS administration, backend, or server changes.

## Direction

Use a restrained laboratory-editorial system: the existing forest, obsidian, ivory,
and sand tokens; the existing Geist interface and Lora display families; short
functional transitions; real catalogue records; and generous but compact reading
widths. The work adapts the interface around TNL content rather than importing a
template or fabricating product claims.

The CMS remains the source of truth for page blocks, event portals, registration
questions, publication metadata, equipment, partners, member profiles, and contact
settings. The shared event renderer remains the portal for each event. Existing
routes, permissions, privacy boundaries, forms, query keys, registration semantics,
URL state, CMS publication state, consent payload, and localized EN/ID behavior
remain in force.

## Page-by-page changes

- Home: keep authored CMS blocks in their existing order. Add at most two live
  equipment and publication excerpts, plus an eligible published event, before the
  existing partners/contact close. Omit each section when its source collection is
  empty. Excerpts display API values; they do not create project claims, metrics, or
  guessed catalogue entries. Preserve the supplied illustration caption when the
  CMS contains one; label the built-in illustration as an illustration otherwise.
- Members: keep the existing directory, profile disclosure, and division filters.
  Use the same display-heading family and retain small-screen row layout. Do not
  replace member records with an invented team story.
- Activity tabs: preserve URL-based navigation and current access-state copy. Fetch
  only the active public collection, while retaining the same cached query keys and
  tab semantics. Make the event list a clear summary and portal entry point; keep
  modules, private invite links, full contacts, and registration questions on the
  event portal.
- Event portal and `/open-house`: use the same CMS renderer and registration form.
  Preserve event status, quota, waitlist, dates, available CMS images, independent
  portal settings, registration API behavior, and private post-registration invite
  handling. A registration link points into the page's own form. The old Open House
  URL continues to resolve to its CMS event.
- News: retain the existing article/index contract and show reading progress only
  on long article pages, not legal terms or privacy pages. Keep supplied article
  content, metadata, authorship, and links intact.
- Publications: retain filtering, DOI links, member cross-links, and citation copy.
  Make abstracts a native disclosure, distinguish a failed request from an empty
  catalogue, and give a zero-result search a clear reset action.
- Contact: remove repeated address/department chips and the unverified response-time
  promise. Keep the existing map, contact channels, consent language, honeypot,
  server payload, and CMS settings. On failure, retain entered values, show an inline
  error summary linked to invalid fields, move focus to the summary, and guard a
  duplicate submission.
- Certificate verification: distinguish a server/network error from a verified
  invalid code, allow retry, and ignore older responses that arrive after a newer
  lookup.
- Terms, privacy, custom CMS pages, and not-found pages: retain authored legal/CMS
  content and existing recovery links. Remove the progress overlay from pages that
  are not long articles.

## Enhancement and removal decisions

Keep the brand illustration, translucent vertical hero treatment, editorial display
type, CMS-owned artwork and copy, route-specific actions, native semantic links and
forms, bilingual copy, visible keyboard focus, and accessible 44px shared controls.
Keep restrained heading/section transitions only where they help orientation and
honor reduced-motion preferences.

Remove the duplicated partner marquee, inferred partner categories, surplus contact
quick-info strip, decorative pointer spotlight, auto-advancing galleries, gallery
pagination dots that duplicate controls, default-open publication abstracts,
registration actions repeated beside the portal link, and ornamental gradients that
do not communicate content. Use browser-native scrolling instead of a global wheel
animation layer. Retain motion controls and full-screen imagery only when explicitly
requested by the visitor.

Do not add a new image dependency, animation framework, external analytics, fake
statistics, public application promises, unverified research copy, generated logo,
or global redesign of the admin CMS.

## Responsive and interaction contract

Review targets: 320px and 390px mobile; 768px and 1024px tablet; 1440px desktop;
light and dark themes; English and Indonesian; keyboard; and 200% text zoom. Media
reserve their aspect ratio. Grids collapse by available width, text headings balance,
content may wrap, and no horizontal document overflow is acceptable. Preserve DOM
and keyboard order when the visual layout changes. Respect `prefers-reduced-motion`.

Forms continue to use visible labels, server validation, `aria-describedby`, a useful
error summary, and focus recovery. The public event test fixture intentionally
contains a sentinel in its private WhatsApp field; browser coverage asserts it is
never rendered and that no registration submission is made.

## References reviewed

The following user-supplied references informed visual restraint, component
selection, inspiration breadth, and non-copying reuse:

- [Oversight sections](http://supply.madebyoversight.com/sections), [Oversight
  templates](http://supply.madebyoversight.com/?collection=all), and [Oversight
  components](http://supply.madebyoversight.com/components).
- [Shipframe](http://getshipframe.com), [Lucide](https://lucide.dev),
  [Jiro](https://jiro.build), [Header.design](https://header.design),
  [Recent](https://recent.design), [Landdding](https://landdding.com), and
  [Font in Logo](https://fontinlogo.com).
- [RYUX design intelligence](https://github.com/ryuxdsgn/design-intelligence) and
  [Superior Skills](https://github.com/KodekaTeam/superior-skills).
- Existing repository research: `docs/research/modern-design-components.md`,
  `docs/research/cms-admin-design-research.md`, and `GSM-DESIGN-SYSTEM.md`.

### Modern Web Guidance

- Responsive layout: "Use dynamic viewport units (`dvh`, `dvw`) instead of
  `vh`/`vw`" where viewport height matters. The event and utility hero already
  reserve space with safe viewport units; the other pages use intrinsic content.
- CSS layout: "Lean on the browser's layout engine when possible." The new grids
  use intrinsic tracks, `minmax(0, ?)`, natural wrapping and reserved media ratios.
- Accessible forms: "Move focus to the first invalid field (or an error summary) when
  a form submission fails validation." Contact errors now link to fields and focus
  the summary; verification failures preserve their retry route.
- Motion: "Respect reduced motion for any smooth scrolling." Route scrolling uses
  the browser, runs immediately for route changes, and honors the user's motion
  preference for requested scrolling. Gallery changes are visitor-controlled.
- `css-layout`: "Do NOT use `overflow: hidden` to mask layout issues". Contact's
  narrow-screen tracks now stack at the source, rather than hiding clipped copy.
- `responsive-design`: "Use `@container` queries". Footer columns respond to their
  actual content width and rem-based text size, including 200% enlarged text.
- `forms`: "DO use single-column layouts for scanning." Contact's directory and
  form stack on mobile while retaining the reading and keyboard order.

The integration review retrieved `css-layout,responsive-design,forms` with Modern
Web Guidance skill version `2026_11_10-47b4c80e` and read the complete guidance.

## Verification

Status: integration verification on isolated branch
`feat/public-editorial-20261204`, based on `origin/main` at
`251741bd6737d153a1304b3cb983df6d45c16e99`.

The integration preserves all 36 original draft files and includes the footer
already merged to main. Review reproduced two regressions before fixing them:
Contact's hero and form stayed in two columns at 320px/390px, and the home-evidence
retry test omitted two query `refetch` mocks. Mobile Contact now stacks, and retry
coverage asserts that equipment, publications, and events each refetch once. A
separate 200% text check reproduced four cramped footer columns on desktop; rem-based
container queries now retain readable navigation widths and unbroken words.
The existing mobile footer suite then exposed another real layout problem: enlarged
home-event headings widened the mobile layout viewport beyond the requested width.
Illustration labels and long hero/event heading words now wrap intrinsically. The
browser assertions compare document width to the configured viewport rather than
`innerWidth`, which can itself expand when mobile content overflows. All four
320px/390px EN/ID footer checks pass at both 100% and 200%, with their complete
44px targets and overlay-clearance assertions retained. Native immediate and
reduced-motion scrolling explicitly use `instant`, avoiding inherited CSS smooth
scrolling on route changes.
The stronger public width guard also reproduced a 320px/200% overflow in Open
House's shared registration consent row. Give the consent text a shrinkable flex
item with word wrapping and let the portal imprint row wrap. Both EN/ID regressions
then pass with document width exactly 320px and no element extending past it.

- Production bundle build and TypeScript checks pass on the final source.
- Oxlint exits successfully. It reports existing project-wide React compiler
  warnings; no warnings are suppressed by this change.
- Full integrated Vitest: 982/982 passed in 71 files; exit code 0, no unhandled
  errors. The four focused integration files also pass 41/41 tests. After the
  final native-scroll correction, 15/15 motion/footer tests pass and the full repeat
  also passes 982/982 in 71 files. The two registration-focused files pass 45/45
  after the final consent-layout correction.
- First browser pass caught an opaque external map-frame error in the fixture.
  Replacing only the third-party frame response with a local fixture stopped outbound
  calls while preserving the page layout and accessibility checks.
- The final existing responsive suite passes 40 tests with 8 deliberate viewport
  skips, including footer overlay clearance at 100%/200%, enlarged portal heroes,
  and CMS previews. The final comprehensive public suite is running against the
  frozen candidate and must pass before release. The preceding run passed 32 with
  14 skips and exposed the two 320px consent-layout failures described above; both
  targeted browser regressions pass after correction. An earlier integrated run
  passed 34 tests with 14 viewport skips; these do not replace final-source verification.
  The focused new geometry checks pass 10 tests, with 14 deliberate skips for
  inapplicable viewport sizes: Contact at 320px/390px and 100%/200% text, plus
  enlarged footer navigation at 1024px/1440px. These are browser viewport profiles,
  not physical-device tests.
- No server writes, production changes, migrations, registration submissions, CMS
  edits, or private external messages were made. Production deployment is deferred
  while another agent owns the active root-project release.
