import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const stamp = "2026-12-01T00:00:00Z";
const art = "/assets/events/portal-network.svg";
const block = (type: string, props: Record<string, unknown>) => ({ id: type, type, props });
const hero = (title: string, title_id: string) => block("inner_hero", { title, title_id, description: "Teaching, research and collaboration.", description_id: "Pengajaran, riset dan kolaborasi." });
const event = { id: "fixture-event", slug: "research-day", title: "Research, Ideas and Collaboration", title_id: "Riset, Ide dan Kolaborasi", type: "recruitment", status: "published", capacity: 40, seats_left: 12,
  start_date: "2026-12-02", end_date: "2026-12-05", registration_deadline: "2026-12-06", event_status: "ongoing", registration_state: "open", waitlist_open: true,
  description: "Explore practical research with the laboratory team.", description_id: "Jelajahi riset terapan bersama tim laboratorium.", location: "B-301 / ITS", hero_image: art,
  modules: [{ title: "Discuss your research", title_id: "Diskusikan riset Anda", detail: "Meet the team and plan your next steps." }], contacts: [{ name: "Programme team", email: "team@example.test" }],
  form_fields: [{ type: "text", label: "Full name", required: true, options: [] }], gallery_images: [], poster_urls: [], documentation: [], whatsapp_group_url: "PRIVATE_INVITE_NEVER_RENDER" };
const paper = { id: "paper", title: "Programmable networks for practical research", authors: "TNL Research Team", year: 2026, ptype: "Journal", venue: "Laboratory reference catalogue", abstract: "A full publication abstract for accessible reading and disclosure checks.", doi: "10.1000/fixture" };
const pages: Record<string, unknown[]> = {
  home: [block("hero", { title: "Telecommunication Network Laboratory", title_id: "Laboratorium Jaringan Telekomunikasi", intro: "Teaching and applied research at ITS.", intro_id: "Pengajaran dan riset terapan di ITS.", image_url: art, image_alt: "Network illustration", primary_label: "Explore the laboratory", primary_url: "/activity", secondary_label: "Events", secondary_url: "/activity?tab=events" }), block("about", { heading: "A place for practical research", body: "Faculty, researchers and students work together at TNL.", body_id: "Dosen, peneliti dan mahasiswa bekerja bersama di TNL." }), block("partners", {}), block("cta_band", { heading: "Visit the laboratory", heading_id: "Kunjungi laboratorium", cta_label: "Contact us", cta_href: "/contact" })],
  member: [hero("People and researchers", "Tim dan peneliti"), block("member_sections", {})],
  activity: [hero("Laboratory activities", "Aktivitas laboratorium"), block("activity_tabs", {})],
  news: [hero("News and stories", "Berita dan cerita"), block("news_feed", { heading: "Laboratory news", show_filters: true })],
  publications: [hero("Publications", "Publikasi"), block("publication_list", {})], contact: [hero("Contact the laboratory", "Hubungi laboratorium"), block("contact_panel", {}), block("contact_form", {}), block("map", {})],
  "research-guide": [hero("Research guide", "Panduan riset"), block("about", { heading: "Getting started", body: "Contact the laboratory to discuss a research visit." })],
};
const post = { id: "story", slug: "research-story", title: "Inside the network laboratory", title_id: "Di dalam laboratorium jaringan", excerpt: "A public laboratory story.", body: "<p>Teaching and research connect through practical laboratory work.</p><h2>Research in practice</h2><p>Students explore network design, measurement and collaboration.</p>", body_id: "<p>Pengajaran dan riset bertemu melalui praktik di laboratorium.</p><h2>Praktik riset</h2><p>Mahasiswa menjelajahi perancangan dan pengukuran jaringan.</p>", category: "research", tags: [], status: "published", author: "TNL", created_at: stamp, published_at: stamp, seo: {}, related: [] };
const member = { id: "person", name: "Laboratory Researcher", role: "lecturer", position: "head", position_label: "Head of Laboratory", is_head: true, status: "active", published: true, bio: "Teaching and research in programmable networks.", expertise: ["Computer Networks"], social: {}, projects: [], show_nim: false, show_personal_email: false, created_at: stamp, updated_at: stamp };

async function fixtures(page: Page, locale: "en" | "id") {
  await page.addInitScript(value => { if (location.origin === "http://127.0.0.1:5238") localStorage.setItem("tnl-locale", value); }, locale);
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname.slice(4);
    if (route.request().method() !== "GET") return route.fulfill({ status: 405, json: { detail: "Public design checks never submit data" } });
    if (path === "/public/settings") return route.fulfill({ json: { site_title: "TNL ITS", theme: {}, seo: {}, announcement: { enabled: false }, contact: { email: "lab@example.test" }, social: {} } });
    if (path.startsWith("/public/pages/")) { const slug = path.split("/").at(-1)!; return route.fulfill({ json: { id: slug, slug, status: "published", blocks: pages[slug] ?? [] } }); }
    const collections: Record<string, unknown> = {
      "/public/events": [event], "/public/equipment": [{ id: "equipment", name: "Network testbed", name_id: "Testbed jaringan", specs: "A programmable laboratory platform.", category: "networking", status: "active", photo_url: art, photo_alt: "Network testbed illustration" }],
      "/public/publications": [paper], "/public/projects": [], "/public/members": [member], "/public/partners": [{ id: "partner", name: "Research partner", logo_url: art, url: "https://example.test/", published: true }],
      "/public/practicum": [{ id: "module", name: "Computer networking", description: "Build and measure a local network.", shifts: [{ id: "shift", day: "Monday", time_slot: "08:00-10:00", coordinator_name: "Teaching team", room: "B-301" }] }],
      "/public/activities": [{ id: "activity", title: "Laboratory fieldwork", description: "Students explore network infrastructure.", category: "visit", gallery_images: [art, art + "?second"] }],
      "/public/posts": { items: [post], total: 1, categories: ["research"] },
    };
    if (path in collections) return route.fulfill({ json: collections[path] });
    if (path.startsWith("/public/events/")) return route.fulfill({ json: { ...event, slug: path.split("/").at(-1) } });
    if (path === "/public/posts/research-story") return route.fulfill({ json: post });
    if (path === "/verify/EXAMPLE") return route.fulfill({ json: { valid: true, name: "Example participant", event_title: event.title, code: "EXAMPLE", message: "Valid certificate" } });
    return route.fulfill({ status: 404, json: { detail: "Not found" } });
  });
  // Keep the real map frame structure without creating an opaque failed document
  // or allowing the browser fixture to contact Google's third-party endpoint.
  await page.route("https://maps.google.com/maps**", route => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: "<!doctype html><title>Map fixture</title><p>Map preview fixture.</p>",
  }));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:5238)/, route => route.abort());
}
async function fits(page: Page) {
  const viewportWidth = page.viewportSize()!.width;
  await expect.poll(() => page.evaluate(width => document.documentElement.scrollWidth <= width + 1, viewportWidth)).toBe(true);
}
for (const locale of ["en", "id"] as const) {
  test(`enlarged footer text keeps navigation words intact (${locale})`, async ({ page }, info) => {
    test.skip((page.viewportSize()?.width ?? 0) < 1024, "Large footer columns are used on wide viewports");
    await fixtures(page, locale);
    await page.goto("/");
    await expect(page.getByTestId("site-footer")).toBeAttached();
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await page.evaluate(() => document.fonts.ready);
    const footer = page.getByTestId("site-footer");
    const geometry = await footer.evaluate(node => {
      const nav = node.querySelector<HTMLElement>(".signal-footer-nav")!;
      const bar = node.querySelector<HTMLElement>(".signal-footer-bar")!;
      const splitWords: string[] = [];
      for (const label of node.querySelectorAll(".signal-footer-nav a")) {
        for (const text of [...label.childNodes].filter(child => child.nodeType === Node.TEXT_NODE)) {
          for (const match of text.textContent!.matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(text, match.index!);
            range.setEnd(text, match.index! + match[0].length);
            if (new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size > 1) splitWords.push(match[0]);
          }
        }
      }
      return {
        barVisible: bar.getBoundingClientRect().height > 0,
        navWidth: nav.getBoundingClientRect().width,
        fontSize: parseFloat(getComputedStyle(document.documentElement).fontSize),
        splitWords,
        documentWidth: document.documentElement.scrollWidth,
      };
    });
    await info.attach("enlarged-footer-geometry", { body: JSON.stringify(geometry), contentType: "application/json" });
    expect(geometry.barVisible).toBe(true);
    expect(geometry.navWidth).toBeGreaterThanOrEqual(geometry.fontSize * 10);
    expect(geometry.splitWords).toEqual([]);
    expect(geometry.documentWidth).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
    await footer.locator("nav").first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`footer-${locale}-200.png`) });
  });
  test(`mobile contact keeps readable columns and complete fields (${locale})`, async ({ page }, info) => {
    test.skip((page.viewportSize()?.width ?? 1440) >= 768, "Contact stacks below the tablet breakpoint");
    await fixtures(page, locale);
    await page.goto("/contact");
    await expect(page.getByTestId("contact-form")).toBeVisible();
    for (const scale of [100, 200]) {
      await page.addStyleTag({ content: `html { font-size: ${scale}% !important; }` });
      await page.evaluate(() => document.fonts.ready);
      const geometry = await page.evaluate(() => {
        const title = document.querySelector<HTMLElement>('.signal-inner-hero [data-testid="inner-hero-title"]')!;
        const intro = document.querySelector<HTMLElement>('.signal-inner-hero [data-testid="inner-hero-description"]')!;
        const layout = document.querySelector<HTMLElement>(".editorial-contact-layout")!;
        const directory = document.querySelector<HTMLElement>(".editorial-contact-directory")!;
        const compose = document.querySelector<HTMLElement>(".editorial-contact-compose")!;
        const field = document.querySelector<HTMLInputElement>("#contact-name")!;
        const introBox = intro.getBoundingClientRect();
        const fieldBox = field.getBoundingClientRect();
        return {
          columns: getComputedStyle(layout).gridTemplateColumns.split(" ").length,
          titleBottom: title.getBoundingClientRect().bottom,
          introTop: introBox.top,
          introContained: intro.scrollWidth <= intro.clientWidth + 1,
          directoryBottom: directory.getBoundingClientRect().bottom,
          composeTop: compose.getBoundingClientRect().top,
          fieldWidth: fieldBox.width,
          fieldLeft: fieldBox.left,
          fieldRight: fieldBox.right,
          documentWidth: document.documentElement.scrollWidth,
        };
      });
      await info.attach(`contact-geometry-${scale}`, { body: JSON.stringify(geometry), contentType: "application/json" });
      expect(geometry.columns).toBe(1);
      expect(geometry.introTop).toBeGreaterThan(geometry.titleBottom);
      expect(geometry.introContained).toBe(true);
      expect(geometry.composeTop).toBeGreaterThan(geometry.directoryBottom);
      const viewportWidth = page.viewportSize()!.width;
      expect(geometry.fieldWidth).toBeGreaterThanOrEqual(Math.min(240, viewportWidth * .5));
      expect(geometry.fieldLeft).toBeGreaterThanOrEqual(0);
      expect(geometry.fieldRight).toBeLessThanOrEqual(viewportWidth + 1);
      expect(geometry.documentWidth).toBeLessThanOrEqual(viewportWidth + 1);
      await page.screenshot({ path: info.outputPath(`contact-${locale}-${scale}.png`), fullPage: true });
    }
  });
  test(`all public routes remain readable, accessible and within the viewport (${locale})`, async ({ page }, info) => {
    await fixtures(page, locale);
    const errors: string[] = []; page.on("pageerror", error => errors.push(`${page.url()} ${error.stack || error.message}`));
    const routes = ["/", "/member", "/activity?tab=rd", "/activity?tab=practicum", "/activity?tab=events", "/activity?tab=assistant", "/activity/events/research-day", "/open-house", "/news", "/news/research-story", "/publications", "/contact", "/terms", "/privacy", "/verify", "/verify/EXAMPLE", "/p/research-guide", "/missing-page"];
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator("main h1")).toHaveCount(1);
      await expect(page.locator("main h1")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await fits(page);
      await expect(page.locator("body")).not.toContainText("PRIVATE_INVITE_NEVER_RENDER");
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      expect(axe.violations, `${route}: ${JSON.stringify(axe.violations)}`).toEqual([]);
      if (["/", "/member", "/activity/events/research-day", "/publications", "/contact"].includes(route)) {
        await page.screenshot({ path: info.outputPath(`${locale}-${route.replace(/\W+/g, "-") || "home"}.png`), fullPage: true });
      }
    }
    expect(errors).toEqual([]);
  });
  test(`publication search, direct registration anchors and enlargement work (${locale})`, async ({ page }) => {
    await fixtures(page, locale);
    await page.goto("/publications");
    await page.getByTestId("publications-search-input").fill("No matching title");
    await expect(page.getByTestId("publications-no-results")).toBeVisible();
    await page.getByRole("button", { name: locale === "id" ? "Hapus filter" : "Clear filters" }).click();
    await expect(page.getByTestId("publication-paper")).toBeVisible();
    await page.locator(".publication-abstract summary").click();
    await expect(page.locator(".publication-abstract p")).toBeVisible();
    await page.goto("/open-house#form-section");
    await expect(page.getByTestId("registration-form")).toBeVisible();
    await expect.poll(() => page.locator("#form-section").evaluate(node => node.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await fits(page);
    await page.goto("/activity/events/research-day");
    await page.getByTestId("event-register-button-research-day").click();
    await expect(page).toHaveURL(/#form-section$/);
    await expect(page.getByLabel("Full name")).toBeVisible();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    expect(await page.locator(".portal-masthead").evaluate(node => node.getAnimations({ subtree: true }).every(animation => animation.effect?.getTiming().iterations !== Infinity))).toBe(true);
  });
}
