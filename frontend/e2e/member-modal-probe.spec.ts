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

async function openMemberModal(page: Page, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  // Harness mode: the real MemberSections component against stubbed CMS data —
  // deterministic offline (the live /member route needs a running backend).
  await page.goto("/geom.html?only=member-modal", { waitUntil: "domcontentloaded" });
  // Wait for member cards to hydrate.
  await page.waitForSelector(".member-profile-action", { timeout: 30000 });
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

test("stats form a filled grid across desktop and mobile themes with live theme tokens", async ({ page }, testInfo) => {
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
    const left = Math.min(...boxes.map((box) => box.x));
    const top = Math.min(...boxes.map((box) => box.y));
    const width = Math.max(...boxes.map((box) => box.x + box.width)) - left;
    const height = Math.max(...boxes.map((box) => box.y + box.height)) - top;
    const filledArea = boxes.reduce((area, box) => area + box.width * box.height, 0);
    expect(filledArea / (width * height)).toBeGreaterThan(0.98);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: `${shots}/stats-${testInfo.project.name}-${dark ? "dark" : "light"}.png` });
  }
  const originalFill = await page.getByTestId("stat-lecturers").evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.evaluate(() => document.documentElement.style.setProperty("--gsm-primary", "#3a526b"));
  await expect.poll(() => page.getByTestId("stat-lecturers").evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe(originalFill);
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
