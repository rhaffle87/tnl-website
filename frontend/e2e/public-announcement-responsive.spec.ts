import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";

const origin = "http://127.0.0.1:5248";
const storageKey = "tnl-announcement-4101";
const programmeUrl = "https://labtnl.site/news/telecommunication-network-laboratory-research-and-collaboration-programme-2027";
const programmeToken = "TNLNetworkResearchCollaborationProgramme2027";
const copy = {
  en: {
    title: "Research, collaboration and practical learning at the Telecommunication Network Laboratory",
    body: `${Array(4).fill("Explore laboratory activities, talk with the research team and learn how practical network experiments connect teaching with collaboration. All visitors can read the complete programme before choosing their next step.").join(" ")} Programme reference: ${programmeUrl}`,
    cta: `Read the complete laboratory programme: ${programmeToken}`,
  },
  id: {
    title: "Riset, kolaborasi dan pembelajaran terapan di Laboratorium Jaringan Telekomunikasi",
    body: `${Array(4).fill("Jelajahi kegiatan laboratorium, diskusikan ide bersama tim peneliti dan pelajari hubungan eksperimen jaringan dengan pengajaran serta kolaborasi. Semua pengunjung dapat membaca seluruh program sebelum menentukan langkah berikutnya.").join(" ")} Referensi program: ${programmeUrl}`,
    cta: `Baca seluruh program kegiatan laboratorium: ${programmeToken}`,
  },
};

async function fixtures(context: BrowserContext, locale: "en" | "id", style: "card" | "modal") {
  const mutations: string[] = [];
  await context.addInitScript(value => {
    if (location.origin === "http://127.0.0.1:5248") localStorage.setItem("tnl-locale", value);
  }, locale);
  // Catch writes across every origin before the fixture server or any external
  // service can receive them. These checks only read the mocked public surface.
  await context.route("**/*", route => {
    const request = route.request();
    const method = request.method();
    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
      mutations.push(`${method} ${new URL(request.url()).pathname}`);
      return route.abort();
    }
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    if (method === "OPTIONS") return route.fulfill({ status: 204, body: "" });
    const path = url.pathname.slice(4);
    if (path === "/public/settings") {
      return route.fulfill({ json: {
        site_title: "TNL ITS", theme: {}, seo: {}, contact: { email: "lab@example.test" }, social: {},
        announcement: {
          enabled: true, source: "manual", style, version: 4101,
          title: copy.en.title, title_id: copy.id.title,
          body: copy.en.body, body_id: copy.id.body,
          cta_label: copy.en.cta, cta_label_id: copy.id.cta,
          url: "/news?source=announcement-fixture",
        },
      } });
    }
    if (path.startsWith("/public/pages/")) {
      const slug = path.split("/").at(-1)!;
      return route.fulfill({ json: { id: slug, slug, status: "published", blocks: [{
        id: "page-hero", type: "inner_hero", props: {
          title: "Contact the laboratory", title_id: "Hubungi laboratorium",
          description: "A deterministic public announcement fixture.", description_id: "Pengujian pengumuman publik yang deterministik.",
        },
      }] } });
    }
    if (path === "/public/posts") return route.fulfill({ json: { items: [], total: 0, categories: [] } });
    if (["/public/events", "/public/partners", "/public/publications", "/public/projects", "/public/members", "/public/equipment", "/public/practicum", "/public/activities"].includes(path)) {
      return route.fulfill({ json: [] });
    }
    return route.fulfill({ status: 404, json: { detail: "Missing announcement fixture" } });
  });
  return mutations;
}

async function settleTextScale(page: Page, scale: number) {
  await page.evaluate(async value => {
    document.documentElement.style.fontSize = `${value}%`;
    await document.fonts.ready;
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const panel = document.querySelector<HTMLElement>(".tnl-announcement-panel");
    if (panel) panel.scrollTop = 0;
  }, scale);
}

async function reachableControl(control: Locator) {
  await control.scrollIntoViewIfNeeded();
  await expect(control).toBeVisible();
  const geometry = await control.evaluate(node => {
    const control = node as HTMLElement;
    const rect = control.getBoundingClientRect();
    const panel = control.closest<HTMLElement>(".tnl-announcement-panel")!;
    const frame = panel.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return {
      width: rect.width, height: rect.height,
      left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
      viewportWidth: innerWidth, viewportHeight: innerHeight,
      panelLeft: frame.left, panelRight: frame.right, panelTop: frame.top, panelBottom: frame.bottom,
      hit: Boolean(hit && (control === hit || control.contains(hit))),
    };
  });
  expect(geometry.width).toBeGreaterThanOrEqual(44);
  expect(geometry.height).toBeGreaterThanOrEqual(44);
  expect(geometry.left).toBeGreaterThanOrEqual(Math.max(0, geometry.panelLeft) - 1);
  expect(geometry.right).toBeLessThanOrEqual(Math.min(geometry.viewportWidth, geometry.panelRight) + 1);
  expect(geometry.top).toBeGreaterThanOrEqual(Math.max(0, geometry.panelTop) - 1);
  expect(geometry.bottom).toBeLessThanOrEqual(Math.min(geometry.viewportHeight, geometry.panelBottom) + 1);
  expect(geometry.hit).toBe(true);
  return geometry;
}

for (const style of ["card", "modal"] as const) {
  for (const locale of ["en", "id"] as const) {
    test(`${style} announcement keeps complete text and reachable controls (${locale})`, async ({ context, page }, info) => {
      const mutations = await fixtures(context, locale, style);
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.stack || error.message));
      await page.goto("/contact");
      await expect(page.locator("main h1")).toHaveCount(1);
      const popup = page.getByTestId("announcement-popup");
      const panel = popup.locator(".tnl-announcement-panel");
      const close = page.getByTestId("announcement-close-button");
      const cta = page.getByTestId("announcement-cta-button");
      const dismiss = page.getByTestId("announcement-dismiss-button");
      await expect(popup).toBeVisible();
      await expect(popup).toHaveAttribute("data-announcement-style", style);
      await expect(panel.locator("h2")).toHaveText(copy[locale].title);
      await expect(panel.locator("p")).toHaveText(copy[locale].body);
      await expect(cta).toHaveText(copy[locale].cta);
      await expect(cta).toHaveAttribute("href", "/news?source=announcement-fixture");
      if (style === "modal") {
        await expect(popup).toHaveAttribute("role", "dialog");
        await expect(popup).toHaveAttribute("aria-modal", "true");
      } else {
        await expect(popup).not.toHaveAttribute("role", "dialog");
        expect(await page.locator("main").evaluate(node => Boolean(node.closest("[inert], [aria-hidden='true']")))).toBe(false);
      }

      const evidence = [];
      for (const scale of [100, 200]) {
        await settleTextScale(page, scale);
        const geometry = await panel.evaluate(node => {
          const panel = node as HTMLElement;
          const frame = panel.getBoundingClientRect();
          const body = panel.querySelector<HTMLElement>("p")!;
          const issues: string[] = [];
          const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const text = walker.currentNode;
            const owner = text.parentElement;
            if (!text.textContent?.trim() || !owner || owner.closest("[aria-hidden='true']")) continue;
            const range = document.createRange();
            range.selectNodeContents(text);
            for (const rect of range.getClientRects()) {
              if (!rect.width || !rect.height) continue;
              if (rect.left < Math.max(0, frame.left) - 1 || rect.right > Math.min(innerWidth, frame.right) + 1) {
                issues.push(`Text escapes the panel or viewport: ${text.textContent.trim()}`);
              }
              for (let ancestor: HTMLElement | null = owner; ancestor; ancestor = ancestor.parentElement) {
                const css = getComputedStyle(ancestor);
                const box = ancestor.getBoundingClientRect();
                if (["hidden", "clip", "auto", "scroll"].includes(css.overflowX) && (rect.left < box.left - 1 || rect.right > box.right + 1)) {
                  issues.push(`Text clipped horizontally by ${ancestor.className}: ${text.textContent.trim()}`);
                }
                if (ancestor === panel) break;
              }
            }
          }
          return {
            left: frame.left, right: frame.right, top: frame.top, bottom: frame.bottom,
            viewportWidth: innerWidth, viewportHeight: innerHeight,
            documentWidth: document.documentElement.scrollWidth,
            panelScrollWidth: panel.scrollWidth, panelClientWidth: panel.clientWidth,
            panelScrollHeight: panel.scrollHeight, panelClientHeight: panel.clientHeight,
            overflowY: getComputedStyle(panel).overflowY,
            bodyScrollHeight: body.scrollHeight, bodyClientHeight: body.clientHeight,
            issues,
          };
        });
        await info.attach(`announcement-text-geometry-${scale}`, { body: JSON.stringify({ style, locale, scale, geometry }), contentType: "application/json" });
        expect(geometry.issues).toEqual([]);
        expect(geometry.documentWidth).toBeLessThanOrEqual(geometry.viewportWidth + 1);
        expect(geometry.left).toBeGreaterThanOrEqual(0);
        expect(geometry.right).toBeLessThanOrEqual(geometry.viewportWidth + 1);
        expect(geometry.top).toBeGreaterThanOrEqual(0);
        expect(geometry.bottom).toBeLessThanOrEqual(geometry.viewportHeight + 1);
        expect(geometry.panelScrollWidth).toBeLessThanOrEqual(geometry.panelClientWidth + 1);
        expect(geometry.bodyScrollHeight).toBeLessThanOrEqual(geometry.bodyClientHeight + 1);
        if (geometry.panelScrollHeight > geometry.panelClientHeight + 1) expect(["auto", "scroll"]).toContain(geometry.overflowY);
        const controls = {
          close: await reachableControl(close),
          cta: await reachableControl(cta),
          dismiss: await reachableControl(dismiss),
        };
        if (style === "modal") {
          // Exercise the real focus trap while the copy needs its own vertical
          // scrollport. Every focused control must also be revealed on screen.
          await close.scrollIntoViewIfNeeded();
          await close.focus();
          for (const next of [dismiss, cta, close]) {
            await page.keyboard.press("Tab");
            await expect(next).toBeFocused();
            await expect.poll(() => next.evaluate(node => {
              const rect = node.getBoundingClientRect();
              const panel = node.closest<HTMLElement>(".tnl-announcement-panel")!.getBoundingClientRect();
              return rect.top >= Math.max(0, panel.top) - 1 && rect.bottom <= Math.min(innerHeight, panel.bottom) + 1;
            })).toBe(true);
          }
        }
        evidence.push({ style, locale, scale, geometry, controls });
        if (page.viewportSize()!.width === 320 && scale === 200) {
          await close.scrollIntoViewIfNeeded();
          await page.screenshot({ path: info.outputPath(`${style}-${locale}-${scale}-header.png`) });
          await cta.scrollIntoViewIfNeeded();
          await page.screenshot({ path: info.outputPath(`${style}-${locale}-${scale}-actions.png`) });
        }
      }
      await info.attach("announcement-geometry", { body: JSON.stringify(evidence), contentType: "application/json" });
      await page.keyboard.press("Escape");
      if (style === "modal") {
        await expect(popup).toBeHidden();
        await page.evaluate(key => localStorage.removeItem(key), storageKey);
        await page.reload();
        await expect(popup).toBeVisible();
      } else {
        await expect(popup).toBeVisible();
      }
      await close.scrollIntoViewIfNeeded();
      await close.click();
      await expect(popup).toBeHidden();
      expect(await page.evaluate(key => localStorage.getItem(key), storageKey)).toBe("dismissed");
      await page.reload();
      await expect(page.locator("main h1")).toBeVisible();
      // The announcement opens after 900 ms; checking beyond that deadline
      // confirms dismissal survives a reload instead of observing the delay.
      await page.waitForTimeout(1100);
      await expect(popup).toBeHidden();
      expect(mutations).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}
