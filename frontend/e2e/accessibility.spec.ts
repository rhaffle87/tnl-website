import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function audit(page: Page) {
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

test.beforeEach(async ({ context, page, baseURL }) => {
    await context.route(/^https?:\/\//, (route) =>
        new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort(),
    );
    await page.addInitScript(() => {
        if (!localStorage.getItem("tnl-locale")) localStorage.setItem("tnl-locale", "en");
    });
});

for (const [path, ready] of [["", "home-page"], ["member", "member-page"], ["news", "news-page"], ["contact", "contact-page"]]) {
    test(`public ${path || "home"}: WCAG A/AA`, async ({ page }) => {
        await page.goto(path);
        await expect(page.getByTestId(ready)).toBeVisible();
        if (path === "member") await expect(page.locator(".member-profile-action").first()).toBeVisible();
        if (path === "news") await expect(page.getByTestId("news-card-fixture-news")).toBeVisible();
        await expect(page.getByRole("main")).toHaveCount(1);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await audit(page);
    });
}

test("admin sign-in: labels, keyboard submission and rejection feedback", async ({ page }) => {
    await page.goto("admin/login");
    const email = page.getByLabel("Email address", { exact: true });
    await expect(email).toBeVisible();
    await email.focus();
    await page.keyboard.type("fixture@example.test");
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
    await page.keyboard.type("fixture-invalid-password");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("login-error")).toContainText("Fixture sign-in rejected");
    await audit(page);
});

test("member dialog: keyboard entry, focus containment, Escape and focus return", async ({ page }) => {
    await page.goto("member");
    const trigger = page.locator(".member-profile-action").first();
    await expect(trigger).toBeVisible();
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Accessibility Test Member" });
    await expect(dialog).toBeVisible();
    const close = page.getByTestId("member-modal-close-button");
    await expect(close).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    await audit(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
});

test("mobile navigation: keyboard dialog and focus restoration", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("mobile"), "Mobile navigation is hidden on desktop");
    await page.goto("");
    const trigger = page.getByTestId("mobile-menu-button");
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Navigation" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();
    await audit(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
});

for (const locale of ["en", "id"] as const) {
    test(`event popup follows latest publication (${locale})`, async ({ page }, testInfo) => {
        await page.addInitScript((value) => localStorage.setItem("tnl-locale", value), locale);
        const style = locale === "en" ? "modal" : "card";
        const event = {
            id: "latest", slug: "latest-workshop", title: "Latest workshop", title_id: "Workshop terbaru",
            description: "Details for the latest event.", description_id: "Informasi acara terbaru.",
            status: "published", created_at: "2026-12-01T03:00:00", reg_status: "upcoming",
            is_full: false, closed_reason: "", registration_closed: false, waitlist_open: false,
        };
        let events = [
            { ...event, id: "old", slug: "open-house-tnl", title: "Old event", created_at: "2026-11-01T03:00:00" },
            event,
            { ...event, id: "draft", status: "draft", created_at: "2027-01-01T00:00:00" },
        ];
        await page.route("**/api/public/settings", async (route) => {
            const response = await route.fetch();
            const settings = await response.json();
            await route.fulfill({ response, json: { ...settings, announcement: { enabled: true, version: 7, style, title: "Stale notice", url: "/news" } } });
        });
        await page.route("**/api/public/events", (route) => route.fulfill({ json: events }));
        await page.goto("");
        const popup = page.getByTestId("announcement-popup");
        await expect(popup).toBeVisible();
        await expect(popup).toHaveAttribute("data-announcement-style", style);
        await expect(popup.getByRole("heading")).toHaveText(locale === "en" ? "Latest workshop" : "Workshop terbaru");
        const cta = page.getByTestId("announcement-cta-button");
        await expect(cta).toHaveAttribute("href", "/activity/events/latest-workshop");
        await expect(cta).toHaveText(locale === "en" ? "Read more" : "Selengkapnya");
        const violations = await new AxeBuilder({ page }).include('[data-testid="announcement-popup"]').withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(violations.violations).toEqual([]);
        const panel = await popup.locator(".animate-pop").boundingBox();
        const viewport = page.viewportSize()!;
        expect(panel).not.toBeNull();
        expect(panel!.x).toBeGreaterThanOrEqual(0);
        expect(panel!.x + panel!.width).toBeLessThanOrEqual(viewport.width + 1);
        expect(panel!.y + panel!.height).toBeLessThanOrEqual(viewport.height + 1);
        await page.screenshot({ path: testInfo.outputPath("latest-event-popup.png") });
        if (style === "modal") await page.keyboard.press("Escape");
        else await page.getByTestId("announcement-dismiss-button").click();
        await expect(popup).toBeHidden();
        expect(await page.evaluate(() => localStorage.getItem("tnl-announcement-7-event-latest"))).toBe("dismissed");
        events = [{ ...event, id: "next", slug: "next-workshop", title: "Next workshop", title_id: "Workshop berikutnya", created_at: "2026-12-02T03:00:00", reg_status: "full", is_full: true, closed_reason: "full", registration_closed: true, waitlist_open: true }];
        await page.reload();
        await expect(popup.getByRole("heading")).toHaveText(locale === "en" ? "Next workshop" : "Workshop berikutnya");
        await expect(cta).toHaveAttribute("href", "/activity/events/next-workshop");
        await expect(popup.getByRole("link", { name: locale === "en" ? "Join Waitlist" : "Daftar Tunggu", exact: true })).toBeVisible();
        await page.screenshot({ path: testInfo.outputPath("latest-event-waitlist.png") });
        await cta.click();
        await expect(page).toHaveURL(/\/activity\/events\/next-workshop$/);
        await expect(popup).toBeHidden();
        expect(await page.evaluate(() => localStorage.getItem("tnl-announcement-7-event-next"))).toBe("dismissed");
    });
}
