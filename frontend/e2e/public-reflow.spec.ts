import { expect, test, type Page } from "@playwright/test";

const art = "/assets/events/portal-network.svg";
const stamp = "2026-12-01T00:00:00Z";
const block = (type: string, props: Record<string, unknown>) => ({ id: type, type, props });
const hero = (title: string, title_id: string) => block("inner_hero", {
  title, title_id, description: "Teaching, research and collaboration.", description_id: "Pengajaran, riset dan kolaborasi.",
});
const event = {
  id: "fixture-event", slug: "research-day", title: "Research, Ideas and Collaboration", title_id: "Riset, Ide dan Kolaborasi",
  type: "recruitment", status: "published", live_status: "published", start_date: "2026-12-02", end_date: "2026-12-05",
  registration_deadline: "2026-12-06", event_status: "ongoing", registration_state: "open", registration_open: true,
  description: "Explore practical research with the laboratory team.", description_id: "Jelajahi riset terapan bersama tim laboratorium.",
  location: "B-301 / ITS", hero_image: art, modules: [], contacts: [{ name: "Programme team", email: "team@example.test" }],
  form_fields: [{ type: "text", label: "Full name", required: true, options: [] }], gallery_images: [], poster_urls: [], documentation: [],
};
const pages: Record<string, unknown[]> = {
  home: [block("hero", {
    title: "Telecommunication Network Laboratory", title_id: "Laboratorium Jaringan Telekomunikasi",
    intro: "Teaching and applied research at ITS.", intro_id: "Pengajaran dan riset terapan di ITS.", image_url: art,
    image_alt: "Network illustration", primary_label: "Explore the laboratory", primary_url: "/activity", secondary_label: "Events", secondary_url: "/activity?tab=events",
  })],
  member: [hero("People and researchers", "Tim dan peneliti"), block("member_sections", {})],
  activity: [hero("Laboratory activities", "Aktivitas laboratorium"), block("activity_tabs", {})],
  news: [hero("News and stories", "Berita dan cerita"), block("news_feed", { heading: "Laboratory news", show_filters: true })],
  publications: [hero("Publications", "Publikasi"), block("publication_list", {})],
  contact: [hero("Contact the laboratory", "Hubungi laboratorium"), block("contact_panel", {}), block("contact_form", {})],
  "research-guide": [hero("Research guide", "Panduan riset"), block("about", { heading: "Getting started", body: "Contact the laboratory to discuss a research visit." })],
};
const post = {
  id: "story", slug: "research-story", title: "Inside the network laboratory", title_id: "Di dalam laboratorium jaringan",
  excerpt: "A public laboratory story.", body: "<p>Teaching and research connect through practical laboratory work.</p>",
  body_id: "<p>Pengajaran dan riset bertemu melalui praktik di laboratorium.</p>", category: "research", tags: [], status: "published",
  author: "TNL", created_at: stamp, published_at: stamp, seo: {}, related: [],
};

async function fixtures(page: Page, locale: "en" | "id") {
  await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname.slice(4);
    if (route.request().method() !== "GET") return route.fulfill({ status: 405, json: { detail: "Reflow checks never submit data" } });
    if (path === "/public/settings") return route.fulfill({ json: { site_title: "TNL ITS", theme: {}, seo: {}, announcement: { enabled: false }, contact: { email: "lab@example.test" }, social: {} } });
    if (path.startsWith("/public/pages/")) {
      const slug = path.split("/").at(-1)!;
      return route.fulfill({ json: { id: slug, slug, status: "published", blocks: pages[slug] ?? [] } });
    }
    if (path === "/public/events") return route.fulfill({ json: [event] });
    if (path.startsWith("/public/events/")) return route.fulfill({ json: event });
    if (path === "/public/posts") return route.fulfill({ json: { items: [post], total: 1, categories: ["research"] } });
    if (path === "/public/posts/research-story") return route.fulfill({ json: post });
    if (path === "/verify/EXAMPLE") return route.fulfill({ json: { valid: true, name: "Example participant", event_title: event.title, code: "EXAMPLE", message: "Valid certificate" } });
    if (["/public/equipment", "/public/projects", "/public/partners", "/public/practicum", "/public/activities", "/public/publications", "/public/members"].includes(path)) return route.fulfill({ json: [] });
    return route.fulfill({ status: 404, json: { detail: "Not found" } });
  });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:5246)/, route => route.abort());
}

const routes = [
  "/", "/member", "/activity?tab=rd", "/activity?tab=practicum", "/activity?tab=events", "/activity?tab=assistant",
  "/activity/events/research-day", "/open-house", "/news", "/news/research-story", "/publications", "/contact", "/terms", "/privacy",
  "/verify", "/verify/EXAMPLE", "/p/research-guide", "/missing-page",
];

for (const locale of ["en", "id"] as const) {
  test(`public headings and controls reflow without clipping (${locale})`, async ({ page }, info) => {
    await fixtures(page, locale);
    const evidence: unknown[] = [];
    const failures: unknown[] = [];
    const capturedScales = new Set<number>();
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator("main h1")).toHaveCount(1);
      await expect(page.locator("main h1")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const scale of [100, 200]) {
        await page.evaluate(async value => {
          document.documentElement.style.fontSize = `${value}%`;
          await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        }, scale);
        const geometry = await page.evaluate(viewportWidth => {
          const tolerance = 2;
          const issues: { text: string; reason: string; left?: number; right?: number; limit?: number }[] = [];
          const heading = document.querySelector<HTMLElement>("main h1")!;
          const box = heading.getBoundingClientRect();
          const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const text = walker.currentNode;
            if (!text.textContent?.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(text);
            for (const rect of range.getClientRects()) {
              if (rect.left < Math.max(0, box.left) - tolerance || rect.right > Math.min(viewportWidth, box.right) + tolerance) {
                issues.push({ text: text.textContent.trim(), reason: "heading text escapes its box or viewport", left: rect.left, right: rect.right, limit: Math.min(viewportWidth, box.right) });
              }
              for (let parent = heading.parentElement; parent; parent = parent.parentElement) {
                const style = getComputedStyle(parent);
                const frame = parent.getBoundingClientRect();
                if (["hidden", "clip"].includes(style.overflowX) && (rect.left < frame.left - tolerance || rect.right > frame.right + tolerance)) {
                  issues.push({ text: text.textContent.trim(), reason: `heading clipped by ${parent.className}`, left: rect.left, right: rect.right, limit: frame.right });
                }
              }
            }
          }
          for (const target of document.querySelectorAll<HTMLElement>(".signal-footer-collaboration-title, .signal-footer-collaboration-note, .signal-footer-collaboration-action")) {
            const frame = target.getBoundingClientRect();
            const textNodes = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
            while (textNodes.nextNode()) {
              const text = textNodes.currentNode;
              if (!text.textContent?.trim()) continue;
              const range = document.createRange();
              range.selectNodeContents(text);
              for (const rect of range.getClientRects()) {
                if (rect.left < Math.max(0, frame.left) - tolerance || rect.right > Math.min(viewportWidth, frame.right) + tolerance) {
                  issues.push({ text: text.textContent.trim(), reason: `footer text escapes ${target.className}`, left: rect.left, right: rect.right, limit: Math.min(viewportWidth, frame.right) });
                }
              }
            }
            if (target.matches("a") && (frame.width < 44 || frame.height < 44)) issues.push({ text: target.textContent?.trim() || "footer action", reason: "footer action loses its 44px target" });
            for (const icon of target.querySelectorAll("svg")) {
              const rect = icon.getBoundingClientRect();
              if (rect.left < frame.left - tolerance || rect.right > frame.right + tolerance) issues.push({ text: "footer action arrow", reason: "footer icon is clipped", left: rect.left, right: rect.right, limit: frame.right });
              const iconStyle = getComputedStyle(icon);
              if (parseFloat(iconStyle.width) < 16 || parseFloat(iconStyle.height) < 16) issues.push({ text: "footer action arrow", reason: "footer icon content collapses below 16px", right: parseFloat(iconStyle.width), limit: 16 });
            }
          }
          const controls = [...document.querySelectorAll<HTMLElement>("main button, main a[href], main input:not([type=hidden]), main select, main textarea, .signal-header-controls button, .signal-header-controls a")];
          for (const control of controls) {
            const rect = control.getBoundingClientRect();
            const style = getComputedStyle(control);
            if (!rect.width || !rect.height || style.visibility === "hidden" || control.closest("[hidden], [inert]")) continue;
            let scrollsLocally = false;
            for (let parent = control.parentElement; parent; parent = parent.parentElement) {
              if (["auto", "scroll"].includes(getComputedStyle(parent).overflowX) && parent.scrollWidth > parent.clientWidth + tolerance) scrollsLocally = true;
            }
            if (!scrollsLocally && (rect.left < -tolerance || rect.right > viewportWidth + tolerance)) {
              issues.push({ text: control.getAttribute("data-testid") || control.getAttribute("aria-label") || control.textContent?.trim().slice(0, 90) || control.tagName, reason: "control escapes viewport", left: rect.left, right: rect.right, limit: viewportWidth });
            }
          }
          if (document.documentElement.scrollWidth > viewportWidth + 1) issues.push({ text: "document", reason: "page scrolls sideways", right: document.documentElement.scrollWidth, limit: viewportWidth });
          const offenders = [...document.querySelectorAll<HTMLElement>("main h2, main h3, main p, main a, main button, main input, main select, main textarea, main strong, main code, main li, main td, main th")].filter(node => {
            if (node.closest("h1")) return false;
            const rect = node.getBoundingClientRect();
            if (!rect.width || !rect.height) return false;
            const text = document.createRange();
            text.selectNodeContents(node);
            const spills = [...text.getClientRects()].some(box => box.right > viewportWidth + tolerance || box.left < -tolerance);
            if (!spills && rect.right <= viewportWidth + tolerance && rect.left >= -tolerance) return false;
            for (let parent = node.parentElement; parent; parent = parent.parentElement) {
              if (["auto", "scroll"].includes(getComputedStyle(parent).overflowX) && parent.scrollWidth > parent.clientWidth + tolerance) return false;
            }
            return true;
          }).slice(0, 16).map(node => {
            const rect = node.getBoundingClientRect();
            const style = getComputedStyle(node);
            const range = document.createRange();
            range.selectNodeContents(node);
            const textRight = Math.max(rect.right, ...[...range.getClientRects()].map(box => box.right));
            return { tag: node.tagName, className: node.className, testId: node.getAttribute("data-testid"), text: node.textContent?.trim().slice(0, 90), left: rect.left, right: rect.right, textRight, width: rect.width, minWidth: style.minWidth, whiteSpace: style.whiteSpace, display: style.display };
          });
          return { heading: heading.textContent, fontSize: getComputedStyle(heading).fontSize, documentWidth: document.documentElement.scrollWidth, viewportWidth, issues, offenders };
        }, page.viewportSize()!.width);
        evidence.push({ route, scale, ...geometry });
        if (route === "/") {
          await page.screenshot({ path: info.outputPath(`home-${locale}-${scale}.png`), fullPage: true });
        }
        if (geometry.issues.length) {
          failures.push({ route, scale, ...geometry });
          if (!capturedScales.has(scale)) {
            await page.screenshot({ path: info.outputPath(`clipping-${locale}-${scale}.png`), fullPage: true });
            capturedScales.add(scale);
          }
        }
      }
    }
    await info.attach("public-reflow-geometry", { body: JSON.stringify(evidence, null, 2), contentType: "application/json" });
    expect(failures.length, JSON.stringify(failures.slice(0, 3), null, 2)).toBe(0);
  });
}
