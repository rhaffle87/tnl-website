import { expect, test, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const block = (id: string, type: string, props: Record<string, unknown> = {}, hidden = false) => ({ id, type, props, hidden });
const hero = block("hero", "inner_hero", { title: "CMS authored page", title_id: "Halaman kelolaan CMS", description: "Public and preview use the same authored composition.", description_id: "Halaman publik dan pratinjau memakai komposisi yang sama." });
const before = block("before", "rich_text", { html: "<p>Before dynamic content</p>", html_id: "<p>Sebelum konten dinamis</p>" });
const after = block("after", "rich_text", { html: "<p>After dynamic content</p>", html_id: "<p>Setelah konten dinamis</p>" });
const hidden = block("hidden", "rich_text", { html: "<p>HIDDEN_CONTENT_SENTINEL</p>" }, true);
const marker = { contact: "contact_form", publications: "publication_list", activity: "activity_tabs" } as const;
type ReservedSlug = keyof typeof marker;
const pages = {
  contact: [hero, before, block("form", "contact_form"), block("panel", "contact_panel"), block("map", "map", { label: "Laboratory map", label_id: "Peta laboratorium" }), after, hidden],
  publications: [hero, before, block("catalogue", "publication_list"), after, hidden],
  activity: [hero, before, block("activities", "activity_tabs"), after, hidden],
  portable: [hero, before, block("activities", "activity_tabs"), block("catalogue", "publication_list"), after, hidden],
};

async function fixtures(page: Page, locale: "en" | "id") {
  await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
  const failures: string[] = [];
  page.on("pageerror", error => failures.push(error.message));
  let mutationCount = 0;
  const suppressed = new Set<string>();
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, "");
    if (route.request().method() !== "GET") {
      mutationCount++;
      return route.fulfill({ status: 405, json: { detail: "This browser fixture only permits read requests." } });
    }
    if (path === "/public/settings") return route.fulfill({ json: { theme: {}, seo: {}, announcement: { enabled: false }, contact: { email: "fixture@example.test", address: "Room B-301, ITS", address_id: "Ruang B-301, ITS" }, social: {} } });
    const matched = path.match(/^\/(?:public\/pages\/([^/]+)|admin\/pages\/([^/]+)\/preview)$/);
    if (matched) {
      const slug = (matched[1] || matched[2]) as keyof typeof pages;
      const source = pages[slug];
      if (!source) return route.fulfill({ status: 404, json: { detail: "Not found" } });
      const blocks = source.map(item => suppressed.has(item.type) ? { ...item, hidden: true } : item);
      return route.fulfill({ json: { id: slug, slug, title: "CMS authored page", status: "published", blocks } });
    }
    if (path === "/public/publications") return route.fulfill({ json: [{ id: "paper", title: "Published research paper", ptype: "Journal", year: 2026, authors: "TNL research team", doi: "10.1000/fixture" }] });
    if (path === "/public/posts") return route.fulfill({ json: { items: [], total: 0, categories: [] } });
    if (path === "/public/stats") return route.fulfill({ json: { lecturers: 1, assistants: 1, research_tracks: 1, room: "B-301" } });
    if (["/public/projects", "/public/equipment", "/public/practicum", "/public/events", "/public/activities", "/public/partners", "/public/members"].includes(path)) return route.fulfill({ json: [] });
    return route.fulfill({ status: 404, json: { detail: "Not found" } });
  });
  await page.route("https://maps.google.com/maps**", route => route.fulfill({ contentType: "text/html", body: '<!doctype html><html lang="en"><title>Local map fixture</title><body><p>Map fixture.</p></body></html>' }));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:5244|maps\.google\.com)/, route => route.abort());
  return { failures, suppressed, mutations: () => mutationCount };
}

async function ordered(first: Locator, last: Locator) {
  const firstBox = await first.boundingBox();
  const lastBox = await last.boundingBox();
  expect(firstBox).not.toBeNull();
  expect(lastBox).not.toBeNull();
  expect(firstBox!.y + firstBox!.height).toBeLessThanOrEqual(lastBox!.y + 1);
}

for (const locale of ["en", "id"] as const) {
  test(`reserved CMS pages share preview, ordering, visibility and responsive layout (${locale})`, async ({ page }, info) => {
    const state = await fixtures(page, locale);
    for (const slug of ["contact", "publications", "activity"] as ReservedSlug[]) {
      for (const preview of [false, true]) {
        await page.goto(preview ? `/p/${slug}?preview=${slug}` : `/${slug}`);
        const intro = page.getByText(locale === "id" ? "Sebelum konten dinamis" : "Before dynamic content", { exact: true });
        const closing = page.getByText(locale === "id" ? "Setelah konten dinamis" : "After dynamic content", { exact: true });
        await expect(intro).toBeVisible();
        const dynamic = page.getByTestId(slug === "contact" ? "contact-form-container" : slug === "publications" ? "publications-heading" : "activity-panel-rd");
        await expect(dynamic).toHaveCount(1);
        await ordered(intro, dynamic);
        await ordered(dynamic, closing);
        await expect(page.getByText("HIDDEN_CONTENT_SENTINEL")).toHaveCount(0);
        if (slug === "contact") {
          await expect(page.getByTestId("google-maps-iframe")).toHaveCount(1);
          const form = page.getByTestId("contact-form-container");
          const panel = page.getByTestId("contact-address-card");
          // DOM order follows the CMS even when a two-column layout places them side by side.
          expect(await form.evaluate(node => Boolean(node.compareDocumentPosition(document.querySelector('[data-testid="contact-address-card"]')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
          await expect(panel).toHaveCount(1);
        }
        for (const scale of [100, 200]) {
          await page.evaluate(value => document.documentElement.style.fontSize = `${value}%`, scale);
          await page.evaluate(() => document.fonts.ready);
          try {
            await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
          } catch (error) {
            const overflow = await page.locator("body").evaluate(body => [...body.querySelectorAll("*")].map(node => {
              const rect = node.getBoundingClientRect();
              return { tag: node.tagName, testId: node.getAttribute("data-testid"), className: node.getAttribute("class"), text: node.textContent?.slice(0, 100), x: rect.x, width: rect.width, right: rect.right };
            }).filter(item => item.x < -1 || item.right > document.documentElement.clientWidth + 1));
            await info.attach(`${slug}-${preview ? "preview" : "public"}-${scale}-overflow`, { body: JSON.stringify(overflow), contentType: "application/json" });
            throw error;
          }
          if (slug === "contact") {
            for (const heading of await page.getByTestId("contact-form-container").locator("h2,h3").all()) {
              expect(await heading.evaluate(node => node.scrollWidth <= node.clientWidth + 1), "Enlarged form headings must wrap within the card instead of being clipped").toBe(true);
            }
            const caption = await page.locator('label[for="contact-message"]').evaluate(node => {
              const label = node.getBoundingClientRect();
              const count = node.nextElementSibling!.getBoundingClientRect();
              return label.right <= count.left + 1 || label.bottom <= count.top + 1;
            });
            expect(caption, "The message label and character count must wrap without overlapping").toBe(true);
            const fields = page.getByTestId("contact-form").locator('input:not([type=checkbox]):not([tabindex="-1"]),textarea');
            for (const field of await fields.all()) {
              if (!(await field.isVisible())) continue;
              const box = await field.boundingBox();
              expect(box!.x).toBeGreaterThanOrEqual(0);
              expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
            }
          }
        }
        if (preview) await page.screenshot({ path: info.outputPath(`${slug}-${locale}-preview-200.png`), fullPage: true });
      }
      state.suppressed.add(marker[slug]);
      await page.reload();
      await expect(page.getByText(locale === "id" ? "Sebelum konten dinamis" : "Before dynamic content", { exact: true })).toBeVisible();
      await expect(page.getByTestId(slug === "contact" ? "contact-form" : slug === "publications" ? "publications-heading" : "activity-panel-rd")).toHaveCount(0);
      state.suppressed.clear();
    }
    expect(state.failures).toEqual([]);
    expect(state.mutations()).toBe(0);
  });

  test(`catalogue markers work on custom CMS pages and remain accessible (${locale})`, async ({ page }, info) => {
    const state = await fixtures(page, locale);
    await page.goto("/p/portable");
    await expect(page.getByTestId("activity-panel-rd")).toHaveCount(1);
    await expect(page.getByTestId("publication-paper")).toBeVisible();
    await expect(page.getByTestId("activity-panel-rd").locator("..").locator("..")).toHaveClass(/activity-editorial/);
    await expect(page.getByTestId("publication-paper").locator("xpath=ancestor::section[1]")).toHaveClass(/editorial-publications/);
    const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    await info.attach("portable-marker-accessibility", { body: JSON.stringify(accessibility.violations), contentType: "application/json" });
    expect(accessibility.violations).toEqual([]);
    expect(state.failures).toEqual([]);
    expect(state.mutations()).toBe(0);
  });
}
