import { test, expect, type Page } from "@playwright/test";

// Member profile modal probe: opens a member modal on /member at desktop and
// mobile widths, screenshots both, and verifies Escape closes it.
const shots = "e2e/__screenshots__/member-modal-probe";

type TransitionRecord = { before: number; after: number; ready: string };
declare global {
  interface Window { memberTransitions?: TransitionRecord[] }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("tnl-locale", "en");
    window.memberTransitions = [];
    const start = document.startViewTransition?.bind(document);
    if (!start) return;
    const namedPortraits = () => Array.from(document.querySelectorAll<HTMLElement>("[style]"))
      .filter((element) => element.style.viewTransitionName === "member-portrait").length;
    document.startViewTransition = ((update: () => void) => {
      const record = { before: namedPortraits(), after: 0, ready: "pending" };
      window.memberTransitions!.push(record);
      const transition = start(async () => {
        await update();
        record.after = namedPortraits();
      });
      void transition.ready.then(() => { record.ready = "ready"; }, (error: Error) => { record.ready = error.name; });
      return transition;
    }) as typeof document.startViewTransition;
  });
});

async function openMemberModal(page: Page, viewport: { width: number; height: number }, presentation?: { dark: boolean; textScale: number }) {
  await page.setViewportSize(viewport);
  // Harness mode: the real MemberSections component against stubbed CMS data —
  // deterministic offline (the live /member route needs a running backend).
  await page.goto("/geom.html?only=member-modal", { waitUntil: "domcontentloaded" });
  // Wait for member cards to hydrate.
  await page.waitForSelector(".member-profile-action", { timeout: 30000 });
  if (presentation) {
    await page.evaluate(({ dark, textScale }) => {
      document.documentElement.classList.toggle("dark", dark);
      document.documentElement.style.fontSize = `${textScale}%`;
    }, presentation);
    await page.evaluate(() => document.fonts.ready);
  }
  // Dismiss the announcement popup if it appeared over the page.
  const announcement = page.getByTestId("announcement-popup");
  if (await announcement.isVisible({ timeout: 1500 }).catch(() => false)) {
    await page.keyboard.press("Escape");
    await expect(announcement).not.toBeVisible();
  }
  const trigger = page.locator(".member-profile-action").first();
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect.poll(() => page.locator('[style*="view-transition-name"]').count()).toBe(0);
  return { trigger, dialog };
}

test("member modal at 1440 and 390 with Escape close", async ({ page }) => {
  // Desktop
  const desktop = await openMemberModal(page, { width: 1440, height: 900 });
  await expect(desktop.dialog.locator("[data-testid='member-profile-body']")).toBeVisible();
  await page.screenshot({ path: `${shots}/member-modal-1440.png`, fullPage: false });
  const overflowDuring = await page.evaluate(() => document.body.style.overflow);
  expect(overflowDuring).toBe("hidden");
  await page.keyboard.press("Escape");
  await expect(desktop.dialog).not.toBeVisible();
  // Exit animation delays the unmount that restores body overflow — poll for it.
  await expect
    .poll(() => page.evaluate(() => document.body.style.overflow), { timeout: 5000 })
    .toBe("");
  expect(await desktop.trigger.evaluate((el: HTMLElement) => el === document.activeElement)).toBe(true);

  // Mobile
  const mobile = await openMemberModal(page, { width: 390, height: 844 });
  await expect(mobile.dialog.locator("[data-testid='member-profile-body']")).toBeVisible();
  // Body scrolls, dialog never wider than the viewport.
  const box = (await mobile.dialog.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(390);
  await page.screenshot({ path: `${shots}/member-modal-390.png`, fullPage: false });
  await page.keyboard.press("Escape");
  await expect(mobile.dialog).not.toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.body.style.overflow), { timeout: 5000 })
    .toBe("");
  expect(await mobile.trigger.evaluate((el: HTMLElement) => el === document.activeElement)).toBe(true);
});

test("native portrait transition has one source and destination and cleans up before reopening", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openMemberModal(page, { width: 1440, height: 900 });
  await expect(page.getByTestId("member-status-active-filter").locator('span[aria-hidden="true"]')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => window.memberTransitions?.[0]?.ready)).toBe("ready");
  expect(await page.evaluate(() => window.memberTransitions?.[0])).toEqual({ before: 1, after: 1, ready: "ready" });
  await expect.poll(() => page.locator('[style*="view-transition-name"]').count()).toBe(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.locator('[data-testid="assistant-card-m-2"] .member-profile-action').click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.memberTransitions?.[1]?.ready)).toBe("ready");
  expect(await page.evaluate(() => window.memberTransitions?.[1])).toEqual({ before: 1, after: 1, ready: "ready" });
});

test("reduced motion skips native transitions and shows the dialog at its final scale", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { dialog } = await openMemberModal(page, { width: 390, height: 844 });
  const activeFilter = page.getByTestId("member-status-active-filter");
  await expect(activeFilter.locator('span[aria-hidden="true"]')).toHaveCount(0);
  expect(await activeFilter.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
  expect(await page.evaluate(() => window.memberTransitions)).toEqual([]);
  expect(await dialog.evaluate((element) => getComputedStyle(element).transform)).toBe("none");
  await expect(page.getByTestId("member-modal-close-button")).toBeFocused();
});

test("mobile profile keeps its close control and scrollable dossier reachable at 200% text", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 640, height: 900 }]) {
    for (const dark of [false, true]) {
      const { dialog, trigger } = await openMemberModal(page, viewport, { dark, textScale: 200 });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      });
      const close = page.getByTestId("member-modal-close-button");
      const body = page.getByTestId("member-profile-body");
      const bounds = await dialog.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const closeBox = el.querySelector('[data-testid="member-modal-close-button"]')!.getBoundingClientRect();
        const body = el.querySelector<HTMLElement>('[data-testid="member-profile-body"]')!;
        const bodyBox = body.getBoundingClientRect();
        return { left: box.left, right: box.right, top: box.top, bottom: box.bottom,
          closeTop: closeBox.top, closeBottom: closeBox.bottom, closeRight: closeBox.right,
          closeWidth: closeBox.width, closeHeight: closeBox.height, bodyHeight: body.clientHeight,
          bodyTop: bodyBox.top, bodyBottom: bodyBox.bottom, horizontalOverflow: body.scrollWidth - body.clientWidth,
          scrollable: getComputedStyle(body).overflowY };
      });
      const context = `${viewport.width}px, ${dark ? "dark" : "light"}, 200%: ${JSON.stringify(bounds)}`;
      expect(bounds.left, context).toBeGreaterThanOrEqual(-1);
      expect(bounds.right, context).toBeLessThanOrEqual(viewport.width + 1);
      expect(bounds.top, context).toBeGreaterThanOrEqual(-1);
      expect(bounds.bottom, context).toBeLessThanOrEqual(viewport.height + 1);
      expect(bounds.closeTop, context).toBeGreaterThanOrEqual(bounds.top);
      expect(bounds.closeBottom, context).toBeLessThanOrEqual(bounds.bottom);
      expect(bounds.closeRight, context).toBeLessThanOrEqual(bounds.right);
      expect(bounds.closeWidth, context).toBeGreaterThanOrEqual(44);
      expect(bounds.closeHeight, context).toBeGreaterThanOrEqual(44);
      expect(bounds.bodyHeight, context).toBeGreaterThan(80);
      expect(bounds.bodyTop, context).toBeGreaterThanOrEqual(bounds.top);
      expect(bounds.bodyBottom, context).toBeLessThanOrEqual(bounds.bottom + 1);
      expect(bounds.horizontalOverflow, context).toBeLessThanOrEqual(1);
      expect(bounds.scrollable, context).toBe("auto");
      await body.focus();
      const lastLink = body.getByRole("link").last();
      await lastLink.scrollIntoViewIfNeeded();
      await lastLink.focus();
      await expect(lastLink).toBeInViewport();
      expect(await body.evaluate(el => el.scrollTop), context).toBeGreaterThan(0);
      await expect(close).toBeVisible();
      if (viewport.width === 320 && dark) await page.screenshot({ path: testInfo.outputPath("member-320-dark-200pct.png") });
      await page.keyboard.press("Escape");
      await expect(dialog).not.toBeVisible();
      await expect(trigger).toBeFocused();
    }
  }
});

test("stats form a clean centered grid across desktop and mobile themes with live theme tokens", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/geom.html?only=stats");
  await expect(page.getByTestId("stat-lecturers")).toContainText("12");
  for (const dark of [false, true]) {
    await page.evaluate((enabled) => document.documentElement.classList.toggle("dark", enabled), dark);
    const boxes = await page.locator('[data-testid="stats-grid"] > [data-testid^="stat-"]').evaluateAll((elements) => elements.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    }));
    expect(boxes).toHaveLength(4);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const overlaps = a.x < b.x + b.width - 1 && a.x + a.width > b.x + 1 && a.y < b.y + b.height - 1 && a.y + a.height > b.y + 1;
        expect(overlaps, `stat ${i} overlaps ${j}`).toBe(false);
      }
    }
    const rowCount = new Set(boxes.map((box) => Math.round(box.y))).size;
    expect(rowCount).toBe(testInfo.project.name === "desktop" ? 1 : 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${shots}/stats-${testInfo.project.name}-${dark ? "dark" : "light"}.png` });
  }
  const originalFill = await page.getByTestId("block-stats").evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.evaluate(() => document.documentElement.style.setProperty("--gsm-bg-elevated", "#3a526b"));
  await expect.poll(() => page.getByTestId("block-stats").evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe(originalFill);
  if (testInfo.project.name === "mobile") {
    const initialViewport = page.viewportSize()!;
    await page.evaluate(() => document.documentElement.style.setProperty("font-size", "200%", "important"));
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(overflow, `mobile ${width}px @ 200% overflow`).toBeLessThanOrEqual(1);
      const boxes = await page.locator('[data-testid="stats-grid"] > [data-testid^="stat-"]').evaluateAll((elements) => elements.map((element) => {
        const { x, y, width: w, height: h } = element.getBoundingClientRect();
        return { x, y, width: w, height: h };
      }));
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          const overlaps = a.x < b.x + b.width - 1 && a.x + a.width > b.x + 1 && a.y < b.y + b.height - 1 && a.y + a.height > b.y + 1;
          expect(overlaps, `mobile ${width}px @ 200%: stat ${i} overlaps ${j}`).toBe(false);
        }
      }
    }
    await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
    await page.setViewportSize(initialViewport);
  }
});

test("deployed public interactions preserve profiles, filters, and theme behavior", async ({ page }, testInfo) => {
  const origin = process.env.TNL_SMOKE_URL;
  test.skip(!origin, "Set TNL_SMOKE_URL to verify a deployment");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(`${origin}/member`);
  const settingsResponse = await page.request.get(`${origin}/api/public/settings`);
  expect(settingsResponse.ok()).toBe(true);
  const settings = await settingsResponse.json();
  if (settings.announcement?.enabled) {
    await expect(page.getByTestId("announcement-popup")).toBeVisible();
    await page.getByTestId("announcement-close-button").click();
    await expect(page.getByTestId("announcement-popup")).toBeHidden();
  }
  const trigger = page.locator(".member-profile-action").first();
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  if (await page.evaluate(() => typeof document.startViewTransition === "function")) {
    await expect.poll(() => page.evaluate(() => window.memberTransitions?.[0]?.ready)).toBe("ready");
  }
  await expect.poll(() => page.locator('[style*="view-transition-name"]').count()).toBe(0);
  await expect(page.getByTestId("member-modal-close-button")).toBeFocused();
  await page.screenshot({ path: `${shots}/production-member-${testInfo.project.name}.png` });
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await page.getByTestId("member-status-alumni-filter").click();
  await expect(page.getByTestId("member-status-alumni-filter")).toHaveAttribute("aria-pressed", "true");
  const batchTabs = page.getByRole("tablist");
  if (await batchTabs.getByRole("tab").count() > 1) {
    const firstTab = batchTabs.getByRole("tab").first();
    await firstTab.focus();
    await page.keyboard.press("ArrowRight");
    await expect(batchTabs.getByRole("tab").nth(1)).toBeFocused();
    await expect(batchTabs.getByRole("tab").nth(1)).toHaveAttribute("aria-selected", "true");
  }
  await page.goto(`${origin}/news`);
  await expect(page.getByTestId("news-category-all-button")).toHaveAttribute("aria-pressed", "true");
  await page.goto(`${origin}/`);
  await expect(page.getByTestId("stats-grid")).toBeVisible();
  for (let toggle = 0; toggle < 2; toggle++) {
    const wasDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
    await page.getByTestId("theme-toggle-button").click();
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(!wasDark);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
  expect(errors).toEqual([]);
});
