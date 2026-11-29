# Modern Minimalist Design & Reusable UI Components — Research for the TNL Studio Website

**Date:** 2026-11-29 · **Scope:** research only (no code changes)
**Stack context:** FastAPI backend + Vite/React 19 frontend, Tailwind v4 (`@theme inline` token architecture in `frontend/src/index.css`), `motion` 12.x installed ([motion.dev](https://motion.dev/docs/react)), Lenis smooth scroll (`frontend/src/components/site/SmoothScrollProvider.tsx`), TipTap 3 admin editor, TanStack Query 5, PWA via vite-plugin-pwa, shadcn CLI 4.x already in devDependencies, `sonner` 2.x and `recharts` 3.x already installed.
**Current design language:** forest-green editorial ("GSM" tokens), signal-wave hero (`SignalHero.tsx`), hairline borders, Geist + JetBrains Mono + Lora type stack, WCAG-AA semantic tokens, admin runtime theme editor.

---

## 1. Design systems & aesthetic directions (2025/2026)

### 1.1 Vercel Geist — the canonical minimalist system

Source: [Geist Design System](https://vercel.com/geist/introduction), [Colors](https://vercel.com/geist/colors.md), [Typography](https://vercel.com/geist/typography.md).

Transferable principles:

- **Step-mapped color scales, not ad-hoc colors.** Every non-background scale has 10 steps (`100`–`1000`), and each step has a fixed *meaning*: 100/200/300 = default/hover/active background, 400/500/600 = default/hover/active border, 700/800 = high-contrast fill, 900/1000 = secondary/primary text ([Geist colors](https://vercel.com/geist/colors.md)). TNL's token file already does something similar (`--gsm-*` + shadcn `--primary/--accent/--muted`); the transferable idea is **naming tokens by role+state**, not by hue.
- **Two backgrounds only.** Background 1 for almost everything, Background 2 only for subtle differentiation ([Geist colors](https://vercel.com/geist/colors.md)). For the lab site: page vs. card/elevated — no third "section band" color.
- **Solid gray for borders; gray-alpha only when blending matters** (overlays, shadows); "draw each border once" — avoid overlapping alpha borders, and keep shadows translucent so they blend ([Geist colors](https://vercel.com/geist/colors.md)). Maps directly to TNL's `--tnl-border` hairline approach.
- **A closed type system of ~30 styles** in three families — Headings, Label, Copy — each pre-setting size/line-height/tracking/weight ([Geist typography](https://vercel.com/geist/typography.md)). Copy styles get more line-height than Labels; a `text-label-13` tabular-mono variant is reserved for numbers. The repo already ships Geist Variable + JetBrains Mono + Lora, so adopting a named scale (`display/heading-1..4/label/copy`) in `@theme` costs zero new dependencies.
- **Materials over decoration:** radii, fills, strokes, shadows are presets ([Geist introduction](https://vercel.com/geist/introduction)); the repo's `--radius-sm..4xl` multiplicative radius ladder already embodies this.

### 1.2 Linear — restraint + density

Source: [The Linear Method](https://linear.app/method) — product direction, scoped-down projects, "write issues not user stories," launching continuously. The design payoff visible on [linear.app](https://linear.app) (referenced by Aceternity's own "Lamp effect, as seen on Linear" and "Glare Card, as seen on Linear" component descriptions, [Aceternity components index](https://ui.aceternity.com/components)): tight 4px-grid spacing, very large single-weight headings, one accent color, subtle depth (glare/spotlight) instead of gradients, and keyboard-first interaction. Transferable: **one accent hue (their forest green fits), everything else grayscale; motion is short (150–300ms) and functional.**

### 1.3 Stripe / shadcn/ui — "beautiful defaults" distribution model

Source: [shadcn/ui Introduction](https://ui.shadcn.com/docs). shadcn/ui is explicitly **not a component library** — you copy the code ("Open Code"), components share a composable interface, distribution is a flat-file registry + CLI, and defaults are chosen so components "look good on their own" and unify as a system. The repo already imports `shadcn/tailwind.css` and has `shadcn` 4.23.1 in devDependencies — so the entire [shadcn Blocks](https://ui.shadcn.com/blocks) catalog (dashboard, login, sidebar blocks) and component families (Command, Empty, Skeleton, Field, Item, Kbd, etc. — [component list](https://ui.shadcn.com/docs/components)) are copy-paste-installable with the exact token names the repo already uses (`--background`, `--card`, `--muted-foreground`, `--ring`, `--radius`). Note the docs now expose a [Base UI](https://ui.shadcn.com/docs) variant alongside Radix; the repo pins `@base-ui/react` 1.6.0, so prefer the Base-flavored blocks where offered to avoid adding Radix packages.

### 1.4 Radix Colors — perceptual, contrast-pair token scales

Source: [Radix Colors](https://www.radix-ui.com/colors) (docs root; specific subpages 404 on direct fetch — see Sources). Radix's enduring contribution: **12-step perceptually uniform scales** with a guaranteed light/dark pairing for every step, so "the gray you use for text at step 12" has a dark-mode counterpart defined together. This is the model behind shadcn's `--muted/--foreground` pairings. For TNL's runtime admin theme editor, the useful idea is storing **pairs** (foreground/background, accent/accent-ink) rather than raw hues — which `--gsm-accent-ink`, `--gsm-text-secondary` already do.

### 1.5 Emil Kowalski — motion craft guidance

Source: [emilkowal.ski](https://emilkowal.ski/) (frontier posts: *You Don't Need Animations*, *7 Practical Animation Tips*, *The Magic of Clip Path*, *Building a Toast Component*, *Developing Taste*; Emil is ex-Linear/Vercel and author of [Sonner](https://sonner.emilkowal.ski/) and Vaul). Core transferable guidance from these articles:

- **You don't need animations** for most things — animate only state changes that would otherwise be jarring (enter/exit, layout shifts); never animate for decoration's own sake ([You Don't Need Animations](https://emilkowal.ski/)).
- Practical tips: use **springs for interrupts** (natural catch-up), **duration 150–300ms** for micro-interactions, animate `transform`/`opacity` only, prefer **clip-path reveals** over width/height animations ([7 Practical Animation Tips](https://emilkowal.ski/), [The Magic of Clip Path](https://emilkowal.ski/)).
- Toasts (Sonner) embody his rules: stacked, front-most is the only fully visible one, enter/exit with motion, reduced-motion aware.

### 1.6 Minimalist typography-led systems — synthesis for TNL

Combining the above with the repo's existing editorial direction: large Geist headings with tight tracking, hairline `--tnl-border` separators, generous whitespace (the Geist grid, [Geist introduction](https://vercel.com/geist/introduction)), numbers set in JetBrains Mono with `tabular-nums`, Lora reserved for quotes/abstracts. Motion stays below the fold of attention: 200ms defaults, springs on gestures, scroll-linked only for the existing signal-wave motif.

---

## 2. Animation: `motion` 12.x and the modern CSS animation stack

### 2.1 `motion` (framer-motion successor) — current APIs

Sources: [React animation guide](https://motion.dev/docs/react-animation), [Scroll animations](https://motion.dev/docs/react-scroll-animations), [AnimatePresence](https://motion.dev/docs/react-animate-presence), [layout animations](https://motion.dev/docs/react-layout-animations). Repo version: `motion@12.42.2` ([motion.dev docs](https://motion.dev/docs/react)).

What is current and relevant here:

- **Core primitives** — `motion.div`, `initial/animate/exit`, keyframes with **wildcard `null` keyframes**, variants with tree propagation and orchestration (`when: "beforeChildren"`, `delayChildren: stagger(0.3)`) ([animation guide](https://motion.dev/docs/react-animation)). Variants + stagger are the right tool for member-grid and publication-list reveals.
- **Gestures** — `whileHover`, `whileTap`, `whileFocus`, `whileInView`; springs are the default for transforms ([animation guide](https://motion.dev/docs/react-animation)).
- **AnimatePresence** for exit animations (dialogs, filter chips, admin repeater rows) ([AnimatePresence docs](https://motion.dev/docs/react-animate-presence)).
- **Scroll-triggered:** `whileInView` with `viewport={{ once: true }}`, or the `useInView` hook for state ([scroll guide](https://motion.dev/docs/react-scroll-animations)).
- **Scroll-linked:** `useScroll` + `useTransform` (+ `useSpring` smoothing); `useScroll({ target, offset: ["start end", "end start"] })` tracks an element through the viewport; the docs' recommended **parallax**, **clip-path image reveal**, and **horizontal sticky scroll** recipes all map to gallery/hero features ([scroll guide](https://motion.dev/docs/react-scroll-animations)). Performance note: Motion runs scroll-linked animations on the browser's native `ScrollTimeline` where possible and uses a pooled `IntersectionObserver` for triggered ones ([scroll guide FAQ](https://motion.dev/docs/react-scroll-animations)).
- **Layout animations** animate between any two layouts via transforms — ideal for the admin CMS list reorders and tag-filter changes ([layout animations](https://motion.dev/docs/react-layout-animations)).
- **MotionValues rendered as children** update the DOM text node directly with no React re-render — the docs' recommended technique for counters ([animation guide](https://motion.dev/docs/react-animation)); this is the cheapest correct implementation for the existing `CountUp.tsx`.
- **CSS variable animation** — `motion` can animate CSS variables and target `var(--x)` values ([animation guide](https://motion.dev/docs/react-animation)), which pairs well with TNL's theme-token architecture (e.g., animating `--gsm-accent-glow` on hover).
- **Reduced motion:** `MotionConfig` + `useReducedMotion` (see §4).

### 2.2 View Transitions API

Source: [MDN View Transition API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transitions_API), [MDN Document.startViewTransition()](https://developer.mozilla.org/en-US/docs/Web/API/Document/startViewTransition). Same-document (SPA) transitions via `document.startViewTransition()`, styled through `::view-transition-old/new/group` pseudo-elements; cross-document MPA transitions via `@view-transition { navigation: auto }` and the `pageswap`/`pagereveal` events. Key features for a React Router 7 SPA: `view-transition-name` (and `match-element` for per-item animation), `view-transition-class` for shared styling, and element-scoped transitions. Rationale per MDN: transitions "reduce cognitive load, keep context, and reduce perceived loading latency" ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/View_Transitions_API)). Chrome DevRel's guide covers the canonical patterns ([developer.chrome.com, Smooth transitions with the View Transition API](https://developer.chrome.com/docs/web-platform/view-transitions/)). Caveats MDN flags: while old/new snapshots coexist, watch for focus confusion and live-region announcement issues — wrap transitions and restore focus manually if needed ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/View_Transitions_API)). Reduced-motion should gate `startViewTransition` (skip when `prefers-reduced-motion: reduce`).

### 2.3 CSS scroll-driven animations (`animation-timeline: scroll()/view()`)

Source: [MDN animation-timeline](https://developer.mozilla.org/en-US/docs/Web/CSS/animation-timeline). Property takes `scroll()`, `view()`, or named `scroll-timeline-name`/`view-timeline-name` dashed idents; **Baseline 2026 "Newly available" — cross-browser since October 2026** ([MDN animation-timeline](https://developer.mozilla.org/en-US/docs/Web/CSS/animation-timeline)). Because `animation-timeline` is a reset-only member of the `animation` shorthand, it must be declared **after** the shorthand. Status implications for TNL: scroll-driven progress bars and reveal effects can now be done in pure CSS with zero JS (a hand-rolled fallback via `@supports not (animation-timeline: scroll())` is the documented pattern, [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/animation-timeline)). Practical take: use CSS scroll-driven animation for simple scroll-linked progress (the existing `ReadingProgressBar.tsx` is a candidate for a zero-JS rewrite); keep `motion` for anything with interrupts/springs.

### 2.4 `prefers-reduced-motion` patterns

Source: [web.dev, prefers-reduced-motion](https://web.dev/articles/prefers-reduced-motion). Canonical patterns:

- **CSS:** wrap decorative motion in `@media (prefers-reduced-motion: no-preference)` rather than trying to subtract with `reduce` (fail-open), and gate JS animations by listening to `matchMedia('(prefers-reduced-motion: reduce)')` change events — CSS won't stop Web-Animations-API/`motion` animations ([web.dev](https://web.dev/articles/prefers-reduced-motion)).
- Serve static image variants with `<source media="(prefers-reduced-motion: no-preference)">` for animated AVIF/GIF ([web.dev](https://web.dev/articles/prefers-reduced-motion)).
- Rationale: parallax and large reveal animations can trigger vestibular-disorder reactions; reducing motion is "a medical necessity" for some users ([web.dev](https://web.dev/articles/prefers-reduced-motion)).
- For `motion`: `useReducedMotion()` per component, or a global `<MotionConfig reducedMotion="user">` (see [motion.dev MotionConfig](https://motion.dev/docs/react-motion-config)).

---

## 3. Component catalog — what to consider adopting

Dependency legend: **copy** = copy-paste code, no runtime dep beyond what exists; **npm** = adds a package; **npm(R)** = adds a Radix-family package.

| Component | What it is | Primary source | Dependency cost | Where it fits on the lab site |
|---|---|---|---|---|
| **Aceternity UI** | 100+ animated copy-paste components (bento grids, spotlights, timelines, tracing beam, text effects) built on Tailwind + Motion, shadcn-compatible; "Blocks" (hero/feature/stats/team) are Pro/paid, many components are free ([Aceternity components](https://ui.aceternity.com/components)) | https://ui.aceternity.com | **copy** (Tailwind + `motion`, both present); some Pro blocks paid | Free-only adoption: `Spotlight`, `Bento Grid`, `Timeline` (sticky-header scroll beam), `Tracing Beam` for publications/newsletter long-reads, `Text Generate Effect` for hero. License check required per component (many are Pro). |
| **Magic UI** | 150+ free open-source animated components (shimmer button, marquee, dot patterns, animated gradient text, aurora), "perfect companion for shadcn/ui", React + TS + Tailwind + Motion ([Magic UI](https://magicui.design/)) | https://magicui.design | **copy** (registry-installable via shadcn CLI) | `Marquee` for partner/funder logos, `AnimatedGradientText` / `BorderBeam` for CTA cards, `DotPattern`/`GridPattern` backgrounds behind the signal hero. MIT-licensed. |
| **Motion-Primitives** | "Beautifully designed motion components. Easy copy-paste. Customizable. Open Source." — small focused set built directly on `motion` primitives (fade-in, text scramble, counter, animated tabs, accordion, scatter/stack) ([Motion-Primitives](https://motion-primitives.com/)) | https://motion-primitives.com | **copy** (only `motion` + `clsx`) | Closest match to a minimalist lab: `FadeIn`/`Stagger` wrappers for section reveals, `Counter` for stats, `Animated Tabs` for publication filters, `Text Scramble` for the signal-motif hero (on-brand with the wave aesthetic). |
| **Componentity / Framer-style card stacks** | Stacking-cards scroll effect (cards pin and stack as you scroll) popularized by Framer templates; implemented with `useScroll` + `useTransform` + `position: sticky` | Motion recipe: [scroll animations](https://motion.dev/docs/react-scroll-animations); pattern in [Aceternity Card Stack](https://ui.aceternity.com/components/card-stack) | **hand-rolled / copy** | Research-division or project showcase: each project card pins and the next slides over. Nice-to-have, not essential. |
| **daisyUI 5** | Pure-CSS Tailwind component plugin (btn, card, theme system with 30+ themes + generator), zero JS, now with Tailwind v4 `@plugin "daisyui"` support and an official MCP server ([daisyUI](https://daisyui.com/)) | https://daisyui.com | **npm (dev only, CSS-only)** | Not recommended as a second component system next to shadcn — its semantic-class philosophy conflicts with the repo's shadcn/CVA utilities. Its **theme system** (semantic color names + content pairs as CSS variables, [daisyUI colors](https://daisyui.com/)) is worth copying conceptually for the admin theme editor, not installing. |
| **shadcn/ui blocks** | Composed page-level blocks (dashboard, sidebar, login, calendar) distributed through the registry; installable with the shadcn CLI already in devDependencies ([shadcn Blocks](https://ui.shadcn.com/blocks), [docs](https://ui.shadcn.com/docs)) | https://ui.shadcn.com/blocks | **copy** (via `shadcn` CLI; Base UI variant available) | Admin CMS chrome: `sidebar-07`, dashboard blocks for the CollectionsManager view; `Empty` component ([shadcn Empty](https://ui.shadcn.com/docs/components/base/empty)) for empty admin lists. |
| **Tremor** | 35+ open-source, accessible dashboard/chart components built on **Recharts** + Tailwind, copy-paste or npm; also 250+ paid blocks. Note: "Tremor is joining Vercel" per their site ([Tremor](https://www.tremor.so/)) | https://www.tremor.so | **copy** (depends on `recharts` — **already installed**) | Analytics/admin dashboards (visit stats, publication counts) via `DonutChart`, `BarList`, `Tracker`, `ProgressBar`, KPI cards. Chart tooltips use `tabular-nums` — matches the Geist label guidance ([Geist typography](https://vercel.com/geist/typography.md)). |
| **Tweakcn** | Web-based theme editor/generator for shadcn/ui themes ("Beautiful themes for shadcn/ui") ([tweakcn](https://tweakcn.com/)) | https://tweakcn.com | **none** (design tool) | Rapidly produce alternate `:root`/`.dark` token palettes for the admin theme editor to offer as presets; export matches the exact `--background/--foreground/--chart-1..6/--radius` var names in `frontend/src/index.css`. |
| **cmdk** | Fast, unstyled, accessible command menu (⌘K) — composable `Command.Dialog`, built-in filtering/ranking, uses Radix Dialog under the hood ([cmdk README](https://github.com/dip/cmdk)) | https://github.com/dip/cmdk | **npm(R)** (cmdk + Radix Dialog) | Site-wide command palette (jump to People/Publications/Events) and admin quick-actions. Note: it composes Radix Dialog, while the repo leans Base UI — acceptable as an island, or hand-roll on shadcn `Command` ([shadcn Command](https://ui.shadcn.com/docs/components/base/command)). |
| **sonner** | Emil Kowalski's opinionated toast component; already installed in this repo ([emilkowal.ski](https://emilkowal.ski/), [sonner](https://sonner.emilkowal.ski/)) | https://sonner.emilkowal.ski | **already installed** | Standardize all admin/public form feedback (contact form, registration dialog) on one `<Toaster>` with `richColors` disabled to keep token-only styling. |
| **Number/count-up** | Motion-based counter rendering a MotionValue as child (no re-renders) ([motion docs](https://motion.dev/docs/react-animation)); Motion-Primitives `Counter` ([motion-primitives.com](https://motion-primitives.com/)) | — | **hand-rolled** (motion already present) | Replace/extend `frontend/src/components/site/CountUp.tsx` for stats band (papers published, grants, members). Gate to run once in view. |
| **Marquee / logo cloud** | Infinite horizontal scroll of partner logos | [Magic UI Marquee](https://magicui.design/), [Aceternity Infinite Moving Cards](https://ui.aceternity.com/components/infinite-moving-cards) | **copy** | Funder/partner strip below hero; pause on hover + `prefers-reduced-motion` off-switch required. |
| **Bento grids** | Modular asymmetric card grid | [Aceternity Bento Grid](https://ui.aceternity.com/components/bento-grid), [Magic UI Bento](https://magicui.design/) | **copy** | Homepage research-areas band: mix a stats tile, image tile, and text tiles on the same grid. |
| **Spotlight / glow cards** | Cursor-following radial-gradient spotlight on cards | [Aceternity Spotlight/Card Spotlight](https://ui.aceternity.com/components/card-spotlight); repo already has `SpotlightCard.tsx` | **copy / hand-rolled** | Member grid + event cards; reuse existing SpotlightCard, port Magic UI's `BorderBeam` variant for featured items. |
| **Animated timeline** | Vertical timeline with scroll-linked beam | [Aceternity Timeline](https://ui.aceternity.com/components/timeline) | **copy** | Lab history / milestones / event archive. |
| **Command palette** | ⌘K global search/navigation | [cmdk](https://github.com/dip/cmdk) or [shadcn Command](https://ui.shadcn.com/docs/components/base/command) | see cmdk row above | Site + admin navigation. |
| **Empty states** | Structured empty-state block (icon, title, description, actions) | [shadcn Empty](https://ui.shadcn.com/docs/components/base/empty) | **copy** | Admin lists ("No publications yet"), filtered-out search results on the public site. |
| **Skeleton loading** | Shimmer placeholder matching layout | [shadcn Skeleton](https://ui.shadcn.com/docs/components/base/skeleton), [shadcn shimmer utility](https://ui.shadcn.com/docs/utils/shimmer) | **copy** | TanStack Query `isPending` states on publications/events lists; PWA offline-first screens. |

---

## 4. Accessibility constraints per motion pattern + dark-mode token strategy

### 4.1 WCAG constraints

- **WCAG 2.3.3 (AAA) / 2.3.1 (AA):** motion triggered by interaction must not exceed one threshold; the underlying risk is motion-triggered vestibular disorder — parallax where background moves at a different rate than foreground is a named offender ([web.dev, prefers-reduced-motion](https://web.dev/articles/prefers-reduced-motion), citing [WAI Understanding 2.3.3](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions.html)). Per-pattern rules:
  - **Scroll-triggered reveals (fade/slide-in):** keep translations ≤ ~16–24px, duration ≤ 400ms, `viewport={{ once: true }}`; always render content in the DOM (animate opacity/transform only, never `display` for content) — screen readers must see it immediately.
  - **Parallax / horizontal sticky scroll / card stacks:** gate entirely behind `prefers-reduced-motion: no-preference` or `useReducedMotion()`; under reduce, render static layout ([web.dev](https://web.dev/articles/prefers-reduced-motion)).
  - **Count-up:** under reduce, render the final number immediately.
  - **Marquee:** pause on hover/focus, provide a visible pause control for long-running motion (WCAG 2.2.2), and disable under reduce.
  - **Spotlights/glow (cursor-follow):** harmless to motion-sensitive users (no scrolling motion) but must not be the *only* focus/hover indicator — pair with a visible border change; ensure contrast of text over the glow still passes AA.
  - **View transitions:** skip `startViewTransition` under reduce (snapshot pseudo-element animations are real animations and should be disabled); restore focus after transition, since old/new content coexisting can confuse focus and live-region announcements ([MDN View Transition API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transitions_API)).
  - **cmdk/dialog:** label the menu (`label` prop), keyboard nav is built in ([cmdk README](https://github.com/dip/cmdk)).
- **Focus visibility (WCAG 2.4.7/2.4.11):** every interactive element animated with `whileHover`/`whileTap` needs a `whileFocus` or CSS `:focus-visible` state; the repo's `--ring` token + shadcn defaults already do this — never remove the ring in favor of glow alone.
- **Reduced-motion global patterns:** CSS fail-open media queries (`no-preference` wraps decorative animation), JS listeners via `matchMedia(...).addEventListener('change', ...)`, and the user-side nuclear override (1ms durations) documented on [web.dev](https://web.dev/articles/prefers-reduced-motion) as the pattern sites should degrade gracefully under.

### 4.2 Dark-mode token strategy

The repo already uses the shadcn/Tailwind v4 convention (`@custom-variant dark (&:is(.dark *))`, `@theme inline` mapping `--color-*` → raw vars, `--chart-1..6`, `--radius` ladder in `frontend/src/index.css`). Recommended strategy, consistent with Radix Colors pairing principles ([Radix Colors](https://www.radix-ui.com/colors)) and Geist scale semantics ([Geist colors](https://vercel.com/geist/colors.md)):

1. **Define every color as a foreground/background *pair*** (`--card`/`--card-foreground`, `--accent`/`--accent-foreground`) — never use a bare hue on both themes. TNL's `--gsm-accent-ink` already follows this.
2. **Dark mode is not inversion:** re-tune saturation/brightness; keep `--tnl-green` slightly lighter in dark mode to hold AA contrast; borders get *alpha* in dark mode (Geist: gray-alpha only where blending matters — overlays/shadows) ([Geist colors](https://vercel.com/geist/colors.md)).
3. **Chart tokens:** keep `--chart-1..6` as a fixed categorical set validated against both `--card` values (use [tweakcn](https://tweakcn.com/) to generate and then hand-check contrast).
4. **Translucent shadows, one hairline border drawn once** — no stacked alpha borders ([Geist colors](https://vercel.com/geist/colors.md)).
5. Use [tweakcn](https://tweakcn.com/) exports as the source format for admin-theme presets since it targets exactly these variable names; shadcn's [theming docs](https://ui.shadcn.com/docs/theming) describe the same CSS-var contract.

---

## 5. Prioritized shortlist — top 10 for THIS codebase

Effort: S = hours, M = 1–2 days, L = multi-day.

| # | Component/pattern | Effort | Library | Dependency impact | A11y notes | Implementation sketch |
|---|---|---|---|---|---|---|
| 1 | **Standardize on `sonner` toasts** | S | existing dep (`sonner` 2.x) | none | Focus returns to trigger; announce politely; respect reduce (sonner does) | Mount `<Toaster />` in `SiteLayout.tsx`; route ContactForm + RegistrationDialog success/error through `toast()` instead of inline banners. |
| 2 | **Motion-Primitives-style `FadeIn`/`Stagger` wrappers** | S | hand-rolled (`motion` present) | none | Content in DOM from first paint; `useReducedMotion()` → render static | `frontend/src/components/site/Primitives.tsx`: add `FadeIn`, `StaggerContainer`, `StaggerItem` using variants + `whileInView={{ once: true }}` ([motion scroll docs](https://motion.dev/docs/react-scroll-animations)). Apply in `MemberSections.tsx` and `Blocks.tsx`. |
| 3 | **Upgrade `CountUp.tsx` to MotionValue counter** | S | hand-rolled | none | Reduced motion → final value instantly; `tabular-nums` per [Geist typography](https://vercel.com/geist/typography.md) | Rewrite `frontend/src/components/site/CountUp.tsx` to render a `useMotionValue` as child of `motion.span` with `animate()` ([motion docs](https://motion.dev/docs/react-animation)), trigger via `useInView`. |
| 4 | **shadcn Skeleton + Empty for query states** | S | copy via shadcn CLI | none | Skeletons `aria-hidden` with an SR-only "Loading…" region | `shadcn add skeleton empty`; use in publications/events list components where TanStack Query `isPending` / zero rows. |
| 5 | **Admin sidebar & dashboard blocks** | M | shadcn blocks | none (Base UI flavor to match `@base-ui/react`) | Keyboard-navigable sidebar; visible focus | `shadcn add sidebar-07` into admin layout; wrap CollectionsManager/MailOutbox as dashboard blocks ([Blocks](https://ui.shadcn.com/blocks)). |
| 6 | **Tremor charts for lab analytics** | M | copy (recharts already installed) | none | Tooltip focusable; color-blind-safe via `--chart-1..6` | Port Tremor `BarList` + `DonutChart` into admin dashboard, recolor via `chartUtils` mapped to `--chart-*` tokens ([Tremor](https://www.tremor.so/)). |
| 7 | **Marquee partner/funder strip** | S | copy from Magic UI | none | Pause on hover/focus; static fallback under reduce (WCAG 2.2.2) | `frontend/src/components/site/` add `Marquee.tsx` (CSS keyframes + `animation-play-state` on hover); feed from a new CMS block in `Blocks.tsx`. |
| 8 | **SpotlightCard → BorderBeam + reduced-motion pass** | S | hand-rolled (exists) + Magic UI BorderBeam copy | none | Spotlight is decorative only; keep `--ring` focus indicator | Extend `frontend/src/components/site/SpotlightCard.tsx` with a `variant="border"` (Magic UI `BorderBeam`) for featured publications/events; CSS-driven, gated by `prefers-reduced-motion`. |
| 9 | **Route-level View Transitions** | M | hand-rolled (React Router 7) | none | Skip under reduce; restore focus after transition ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/View_Transitions_API)) | Wrap `App.tsx` route changes: on location change call `document.startViewTransition()`; give member-card → member-page images matching `view-transition-name` for a shared-element morph. Fallback = no-op. |
| 10 | **Design-token contract doc + tweakcn presets** | S | tool only | none | n/a | Document the token semantics (role+state naming per [Geist colors](https://vercel.com/geist/colors.md)) in `frontend/src/index.css` comments; generate 3 dark/light presets with [tweakcn](https://tweakcn.com/) for the admin theme editor picker. |

Deliberately **not** recommended now: daisyUI (parallel class system vs. shadcn/CVA), cmdk npm package (Radix Dialog vs. the repo's Base UI — revisit if a command palette becomes a real requirement, then prefer shadcn `Command` Base variant), paid Aceternity blocks (license cost; free components cover the same needs), Lenis-adjacent horizontal sticky scroll sections (highest vestibular risk, lowest fit for an editorial lab site).

---

## Sources

- Motion docs — [React animation](https://motion.dev/docs/react-animation) · [Scroll animations](https://motion.dev/docs/react-scroll-animations) · [AnimatePresence](https://motion.dev/docs/react-animate-presence) · [Layout animations](https://motion.dev/docs/react-layout-animations) · [MotionConfig](https://motion.dev/docs/react-motion-config)
- [MDN — View Transition API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transitions_API)
- [developer.chrome.com — Smooth transitions with the View Transition API](https://developer.chrome.com/docs/web-platform/view-transitions/)
- [MDN — animation-timeline (Baseline 2026)](https://developer.mozilla.org/en-US/docs/Web/CSS/animation-timeline)
- [web.dev — prefers-reduced-motion](https://web.dev/articles/prefers-reduced-motion)
- [W3C WAI — Understanding WCAG 2.3.3 Animation from Interactions](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions.html)
- [Vercel Geist — introduction](https://vercel.com/geist/introduction) · [colors](https://vercel.com/geist/colors.md) · [typography](https://vercel.com/geist/typography.md)
- [The Linear Method](https://linear.app/method) · [linear.app](https://linear.app)
- [shadcn/ui — Introduction](https://ui.shadcn.com/docs) · [Blocks](https://ui.shadcn.com/blocks) · [Theming](https://ui.shadcn.com/docs/theming) · [Command](https://ui.shadcn.com/docs/components/base/command) · [Empty](https://ui.shadcn.com/docs/components/base/empty) · [Skeleton](https://ui.shadcn.com/docs/components/base/skeleton)
- [Radix Colors](https://www.radix-ui.com/colors)
- [emilkowal.ski](https://emilkowal.ski/) (*You Don't Need Animations*, *7 Practical Animation Tips*, *The Magic of Clip Path*, *Building a Toast Component*) · [Sonner](https://sonner.emilkowal.ski/)
- [Aceternity UI components](https://ui.aceternity.com/components) · [Card Stack](https://ui.aceternity.com/components/card-stack) · [Timeline](https://ui.aceternity.com/components/timeline) · [Bento Grid](https://ui.aceternity.com/components/bento-grid) · [Card Spotlight](https://ui.aceternity.com/components/card-spotlight)
- [Magic UI](https://magicui.design/) · [Motion-Primitives](https://motion-primitives.com/)
- [Tremor](https://www.tremor.so/)
- [Tweakcn](https://tweakcn.com/)
- [cmdk GitHub README](https://github.com/dip/cmdk)
- [daisyUI](https://daisyui.com/)
