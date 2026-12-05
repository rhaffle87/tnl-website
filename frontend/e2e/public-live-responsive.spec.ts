import { expect, test, type Page } from "@playwright/test";

type PublicRoute = { label: string; path: string };
const liveScope = process.env.TNL_PUBLIC_LIVE_SCOPE || "full";
if (!["full", "announcement"].includes(liveScope)) throw new Error("TNL_PUBLIC_LIVE_SCOPE must be full or announcement");
const staticRoutes: PublicRoute[] = [
  { label: "home", path: "" }, { label: "members", path: "member" },
  { label: "research", path: "activity?tab=rd" }, { label: "practicum", path: "activity?tab=practicum" },
  { label: "events", path: "activity?tab=events" }, { label: "assistants", path: "activity?tab=assistant" },
  { label: "open-house", path: "open-house" }, { label: "news", path: "news" },
  { label: "publications", path: "publications" }, { label: "contact", path: "contact" },
  { label: "terms", path: "terms" }, { label: "privacy", path: "privacy" },
  { label: "verify", path: "verify" },
];

async function discoverPublicDetails(page: Page, baseURL: string) {
  const routes: PublicRoute[] = [];
  const discovery: { source: string; status: number | string; path?: string }[] = [];
  // The legacy alias may have no published event. Verify that API state explicitly
  // instead of treating its existing unavailable-state H3 as a published-page H1.
  const openHouseEndpoint = new URL("api/public/events/open-house-tnl", baseURL);
  const openHouse = await page.request.get(openHouseEndpoint.href);
  const openHouseUnavailable = openHouse.status() === 404;
  discovery.push({ source: openHouseEndpoint.pathname, status: openHouse.status(), path: "open-house" });
  // These are explicit GETs only. They never authenticate or access private records.
  for (const kind of ["posts", "events"] as const) {
    const endpoint = new URL(`api/public/${kind}${kind === "posts" ? "?limit=1" : ""}`, baseURL);
    const response = await page.request.get(endpoint.href);
    if (!response.ok()) { discovery.push({ source: endpoint.pathname, status: response.status() }); continue; }
    const body = await response.json();
    const rows: { slug?: unknown }[] = kind === "posts" ? body.items || [] : Array.isArray(body) ? body : [];
    const slug = rows.find(row => typeof row.slug === "string" && row.slug.length > 0)?.slug;
    if (typeof slug === "string") {
      const path = `${kind === "posts" ? "news" : "activity/events"}/${encodeURIComponent(slug)}`;
      routes.push({ label: kind === "posts" ? "actual-post" : "actual-event", path });
      discovery.push({ source: endpoint.pathname, status: response.status(), path });
    } else discovery.push({ source: endpoint.pathname, status: "no published slug" });
  }
  const sitemap = await page.request.get(new URL("sitemap.xml", baseURL).href);
  if (sitemap.ok()) {
    const document = await sitemap.text();
    for (const match of document.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)) {
      const url = new URL(match[1].replaceAll("&amp;", "&"), baseURL);
      const base = new URL(baseURL);
      const relative = url.pathname.startsWith(base.pathname) ? url.pathname.slice(base.pathname.length) : "";
      if (url.origin === base.origin && /^p\/[^/]+\/?$/.test(relative)) {
        routes.push({ label: "actual-cms-page", path: relative });
        discovery.push({ source: "sitemap.xml", status: sitemap.status(), path: relative });
        break;
      }
    }
    if (!routes.some(route => route.label === "actual-cms-page")) discovery.push({ source: "sitemap.xml", status: "no custom CMS slug" });
  } else discovery.push({ source: "sitemap.xml", status: sitemap.status() });
  const settingsResponse = await page.request.get(new URL("api/public/settings", baseURL).href);
  const announcement = settingsResponse.ok() ? (await settingsResponse.json()).announcement : undefined;
  const announcementShouldRender = Boolean(announcement?.enabled && (announcement.source === "manual" || routes.some(route => route.label === "actual-event")));
  discovery.push({ source: "api/public/settings", status: settingsResponse.status() });
  return { routes, discovery, openHouseUnavailable, announcementShouldRender };
}

async function geometry(page: Page, area: "primary" | "footer") {
  return page.evaluate(({ viewportWidth, area }) => {
    const tolerance = 2;
    const issues: { reason: string; text: string; left?: number; right?: number; limit?: number }[] = [];
    const checkedText = new Set<Node>();
    let textRangeCount = 0;
    let controlCount = 0;
    let announcementTextRangeCount = 0;
    let announcementControlCount = 0;
    let localScrollerExceptions = 0;
    let intentionalExcerptExceptions = 0;
    const label = (node: HTMLElement) => (node.getAttribute("data-testid") || node.getAttribute("aria-label") || node.textContent || node.tagName).trim().slice(0, 120);
    const visible = (node: HTMLElement) => {
      if (node.closest("[hidden], [inert], [aria-hidden=true], .sr-only")) return false;
      for (let parent: HTMLElement | null = node; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse" || Number(style.opacity) === 0) return false;
      }
      return [...node.getClientRects()].some(rect => rect.width > 0 && rect.height > 0);
    };
    const localScroller = (node: HTMLElement) => {
      // An announcement may scroll vertically; horizontal scrolling is a defect.
      if (node.closest("[data-testid=announcement-popup]")) return false;
      for (let parent = node.parentElement; parent && parent !== document.body && parent !== document.documentElement; parent = parent.parentElement) {
        if (["auto", "scroll"].includes(getComputedStyle(parent).overflowX) && parent.scrollWidth > parent.clientWidth + tolerance) return true;
      }
      return false;
    };
    if (area === "primary") {
      const panel = document.querySelector<HTMLElement>(".tnl-announcement-panel");
      if (panel && visible(panel)) {
        const frame = panel.getBoundingClientRect();
        if (frame.left < -tolerance || frame.right > viewportWidth + tolerance || frame.top < -tolerance || frame.bottom > innerHeight + tolerance) {
          issues.push({ reason: "announcement panel escapes viewport", text: "announcement", left: frame.left, right: frame.right, limit: viewportWidth });
        }
        if (panel.scrollWidth > panel.clientWidth + tolerance) {
          issues.push({ reason: "announcement scrolls horizontally", text: "announcement", right: panel.scrollWidth, limit: panel.clientWidth });
        }
      }
    }
    const ellipsizedHeaderBrand = (node: HTMLElement) => {
      if (!node.closest("header a[title]")) return false;
      for (let parent: HTMLElement | null = node; parent && parent.tagName !== "HEADER"; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        if (style.textOverflow === "ellipsis" && style.overflowX === "hidden") return true;
      }
      return false;
    };
    const targets = document.querySelectorAll<HTMLElement>(area === "footer"
      ? "footer h3, footer a, .signal-footer-collaboration-title, .signal-footer-collaboration-note"
      : "main h1, main h2, main h3, main p, main li, main label, main dt, main dd, main button, main a, header a, header button, [data-testid=announcement-popup]");
    for (const target of targets) {
      if (!visible(target)) continue;
      if (localScroller(target)) { localScrollerExceptions++; continue; }
      // Existing card excerpts may intentionally line-clamp; main headings are never exempt.
      if (!target.matches("h1,h2,h3") && Number.parseInt(getComputedStyle(target).webkitLineClamp, 10) > 0) {
        intentionalExcerptExceptions++;
        continue;
      }
      const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = walker.currentNode;
        if (checkedText.has(text) || !text.textContent?.trim() || !(text.parentElement instanceof HTMLElement) || !visible(text.parentElement)) continue;
        checkedText.add(text);
        // Secondary branding intentionally ellipsizes and retains its full link title.
        // This exemption never applies to content headings or control bounds.
        if (ellipsizedHeaderBrand(text.parentElement)) { intentionalExcerptExceptions++; continue; }
        const range = document.createRange();
        range.selectNodeContents(text);
        for (const rect of range.getClientRects()) {
          if (!rect.width || !rect.height) continue;
          textRangeCount++;
          if (text.parentElement.closest("[data-testid=announcement-popup]")) announcementTextRangeCount++;
          const excerpt = text.textContent.trim().slice(0, 120);
          if (rect.left < -tolerance || rect.right > viewportWidth + tolerance) {
            issues.push({ reason: "text range escapes viewport", text: excerpt, left: rect.left, right: rect.right, limit: viewportWidth });
          }
          // The H1's own box must contain its glyphs even when its ancestor masks overflow.
          if (target.matches("h1")) {
            const frame = target.getBoundingClientRect();
            if (rect.left < frame.left - tolerance || rect.right > frame.right + tolerance) {
              issues.push({ reason: "main H1 glyphs escape heading box", text: excerpt, left: rect.left, right: rect.right, limit: frame.right });
            }
          }
          for (let parent: HTMLElement | null = text.parentElement; parent; parent = parent.parentElement) {
            const style = getComputedStyle(parent);
            const frame = parent.getBoundingClientRect();
            const clipsPopup = text.parentElement.closest("[data-testid=announcement-popup]") && ["auto", "scroll"].includes(style.overflowX);
            if ((["hidden", "clip"].includes(style.overflowX) || clipsPopup) && (rect.left < frame.left - tolerance || rect.right > frame.right + tolerance)) {
              issues.push({ reason: `text clipped by ${parent.tagName}.${String(parent.className).slice(0, 90)}`, text: excerpt, left: rect.left, right: rect.right, limit: frame.right });
            }
          }
        }
      }
    }
    for (const control of document.querySelectorAll<HTMLElement>(area === "footer"
      ? "footer button, footer a[href]"
      : "main button, main a[href], main input:not([type=hidden]), main select, main textarea, header button, header a[href], [data-testid=announcement-popup] button, [data-testid=announcement-popup] a[href]")) {
      if (!visible(control)) continue;
      if (localScroller(control)) { localScrollerExceptions++; continue; }
      controlCount++;
      if (control.closest("[data-testid=announcement-popup]")) announcementControlCount++;
      const box = control.getBoundingClientRect();
      if (box.left < -tolerance || box.right > viewportWidth + tolerance) {
        issues.push({ reason: "visible control escapes viewport", text: label(control), left: box.left, right: box.right, limit: viewportWidth });
      }
      for (let parent = control.parentElement; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        const frame = parent.getBoundingClientRect();
        const clipsPopup = control.closest("[data-testid=announcement-popup]") && ["auto", "scroll"].includes(style.overflowX);
        if ((["hidden", "clip"].includes(style.overflowX) || clipsPopup) && (box.left < frame.left - tolerance || box.right > frame.right + tolerance)) {
          issues.push({ reason: "visible control clipped by container", text: label(control), left: box.left, right: box.right, limit: frame.right });
        }
      }
    }
    if (document.documentElement.scrollWidth > viewportWidth + 1) {
      issues.push({ reason: "horizontal document overflow", text: "document", right: document.documentElement.scrollWidth, limit: viewportWidth });
    }
    return { area, viewportWidth, documentWidth: document.documentElement.scrollWidth,
      heading: document.querySelector("main h1")?.textContent?.trim(),
      rootFontSize: getComputedStyle(document.documentElement).fontSize,
      textRangeCount, controlCount, announcementTextRangeCount, announcementControlCount, localScrollerExceptions, intentionalExcerptExceptions, issues };
  }, { viewportWidth: page.viewportSize()!.width, area });
}

for (const locale of ["en", "id"] as const) {
  test(`read-only live public text and controls reflow (${locale})`, async ({ context, page, baseURL }, info) => {
    test.skip(process.env.TNL_PUBLIC_LIVE_SMOKE !== "1", "Explicit read-only live smoke opt-in is required");
    const blocked: { method: string; path: string }[] = [];
    const errors: { path: string; message: string }[] = [];
    const evidence: unknown[] = [];
    const failures: unknown[] = [];
    const screenshotScales = new Set<number>();
    await context.route(/^https?:\/\//, route => {
      const request = route.request();
      if (["GET", "HEAD", "OPTIONS"].includes(request.method())) return route.continue();
      blocked.push({ method: request.method(), path: new URL(request.url()).pathname });
      return route.abort();
    });
    await page.addInitScript(({ origin, language }) => {
      if (location.origin === origin) localStorage.setItem("tnl-locale", language);
    }, { origin: new URL(baseURL!).origin, language: locale });
    page.on("pageerror", error => errors.push({ path: new URL(page.url()).pathname, message: error.message }));
    const discovered = await discoverPublicDetails(page, baseURL!);
    const routes = liveScope === "announcement"
      ? staticRoutes.filter(route => ["home", "contact"].includes(route.label))
      : [...staticRoutes, ...discovered.routes];
    if (liveScope === "announcement") expect(discovered.announcementShouldRender, "The live announcement scope requires an enabled published announcement").toBe(true);
    try {
      for (const route of routes) {
        const response = await page.goto(route.path, { waitUntil: "domcontentloaded" });
        expect(response?.status(), `${route.label} must return a readable public page`).toBeLessThan(400);
        const unavailableAlias = route.label === "open-house" && discovered.openHouseUnavailable;
        const contentState = unavailableAlias ? "unavailable-legacy-alias" : "published-page";
        if (unavailableAlias) {
          await expect(page.locator("main h1")).toHaveCount(0);
          await expect(page.locator("main h3")).toHaveText(locale === "id" ? "Acara tidak tersedia" : "Event unavailable");
          await expect(page.locator("main h3")).toBeVisible();
        } else {
          await expect(page.locator("main h1")).toHaveCount(1);
          await expect(page.locator("main h1")).toBeVisible();
          await expect(page.locator("main h1")).not.toHaveText(/^\s*$/);
        }
        await page.evaluate(() => document.fonts.ready);
        if (discovered.announcementShouldRender && (route.label === "home" || route.label === "contact")) {
          await expect(page.getByTestId("announcement-popup")).toBeVisible();
        }
        for (const scale of [100, 200]) {
          await page.evaluate(async value => {
            document.documentElement.style.fontSize = `${value}%`;
            window.scrollTo({ top: 0, behavior: "instant" });
            await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          }, scale);
          const primary = await geometry(page, "primary");
          expect(primary.textRangeCount, `${route.label} must contain measurable visible text`).toBeGreaterThan(0);
          expect(primary.controlCount, `${route.label} must expose measurable public controls`).toBeGreaterThan(0);
          if ((info.project.name === "mobile-320-light" && route.label === "contact") || (info.project.name === "desktop-1440-light" && route.label === "home")) {
            await page.screenshot({ path: info.outputPath(`${route.label}-${locale}-${scale}.png`), fullPage: false });
          }
          // Reveal the actual footer before measuring it; do not override its animation CSS.
          const footer = page.getByTestId("site-footer");
          await expect(footer).toBeAttached();
          await footer.scrollIntoViewIfNeeded();
          await page.evaluate(async () => {
            await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
          });
          const footerGeometry = await geometry(page, "footer");
          expect(footerGeometry.textRangeCount, `${route.label} footer text must become measurable after scrolling`).toBeGreaterThan(0);
          expect(footerGeometry.controlCount, `${route.label} footer controls must become measurable after scrolling`).toBeGreaterThan(0);
          const measured = { primary, footer: footerGeometry, issues: [...primary.issues, ...footerGeometry.issues] };
          evidence.push({ route: route.path, label: route.label, contentState, scale, ...measured });
          if (measured.issues.length) {
            failures.push({ route: route.path, scale, ...measured });
            if (!screenshotScales.has(scale)) {
              await page.screenshot({ path: info.outputPath(`failure-${locale}-${scale}.png`), fullPage: true });
              screenshotScales.add(scale);
            }
          }
          if (info.project.name === "desktop-1440-light" && route.label === "home" && scale === 200) {
            await page.screenshot({ path: info.outputPath(`footer-${locale}-200.png`), fullPage: false });
          }
        }
      }
    } finally {
      await info.attach("live-responsive-evidence", { body: JSON.stringify({
        baseURL, locale, scope: liveScope, discovery: discovered.discovery, routes: routes.map(route => route.path),
        geometry: evidence, blockedNonReadRequests: blocked, pageErrors: errors,
        readOnlyGuard: "All browser HTTP methods other than GET/HEAD/OPTIONS aborted; no form interactions performed.",
      }, null, 2), contentType: "application/json" });
    }
    expect(errors, "No JavaScript page errors may occur during read-only public navigation").toEqual([]);
    expect(failures.length, JSON.stringify(failures.slice(0, 4), null, 2)).toBe(0);
  });
}
