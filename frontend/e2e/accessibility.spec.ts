import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function audit(page: Page) {
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

for (const locale of ["en", "id"] as const) {
    test(`privacy tables remain keyboard accessible (${locale})`, async ({ page }) => {
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        await page.goto("privacy");
        await expect(page.getByTestId("privacy-page")).toBeVisible();
        const regions = [
            page.getByRole("region", { name: locale === "id" ? "Kategori data pribadi" : "Personal data categories", exact: true }),
            page.getByRole("region", { name: locale === "id" ? "Penyimpanan browser dan cookie" : "Browser storage and cookies", exact: true }),
        ];
        for (const region of regions) {
            await region.focus();
            await expect(region).toBeFocused();
            await expect(region).toHaveAttribute("tabindex", "0");
            await expect(region.getByRole("table")).toBeVisible();
        }
        await audit(page);
    });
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
    const email = page.getByLabel("Email or username", { exact: true });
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
    test(`event portal editorial layout adapts to CMS content (${locale})`, async ({ page }, testInfo) => {
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        const poster = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#223027"/><text x="50" y="150" fill="#f2ece1" font-size="48">TNL / 2027</text></svg>');
        const event = {
            id: "editorial", slug: "editorial", title: "TNL PKM Project 2027: Ideas, Research and Collaboration",
            title_id: "TNL PKM Project 2027: Ide, Riset dan Kolaborasi", status: "published", type: "recruitment",
            description: "A programme for ideas and collaboration.\nEvery detail is managed in the CMS.", description_id: "Program untuk ide dan kolaborasi.\nSemua informasi dikelola melalui CMS.",
            cover_image: poster, poster_urls: [poster], start_date: "2026-12-02", end_date: "2026-12-05", registration_deadline: "2026-12-06",
            registration_state: "open", event_status: "ongoing", capacity: 50, seats_left: 20, location: "B-301, ITS",
            modules: [{ title: "Meet the programme", title_id: "Kenali programnya", detail: "Discuss your research ideas." }],
            contacts: [{ name: "Programme team", email: "programme-team@example.test", phone: "08123456789" }],
            documentation: [], form_fields: [
                { type: "text", label: "Full name", required: true },
                { type: "textarea", label: "Optional proposal", show_if_field: "Full name", show_if_value: "Show" },
                { type: "file", label: "Portfolio", required: false },
            ],
        };
        await page.route("**/api/public/settings", async route => {
            const response = await route.fetch();
            await route.fulfill({ response, json: { ...await response.json(), announcement: { enabled: false } } });
        });
        await page.route("**/api/public/events/editorial", route => route.fulfill({ json: event }));
        await page.goto("activity/events/editorial");
        const hero = page.locator(".portal-hero");
        await expect(hero).toBeVisible();
        const header = page.getByTestId("site-header");
        await expect(header).toHaveAttribute("data-event-portal", "true");
        await expect(header).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
        const heroInk = await page.locator(".portal-title").evaluate(el => getComputedStyle(el).color);
        await expect(page.getByTestId("language-toggle-button")).toHaveCSS("color", heroInk);
        if (testInfo.project.name.startsWith("desktop")) await expect(page.getByTestId("nav-home-link")).toHaveCSS("color", heroInk);
        await expect(page.getByTestId("event-hero-backdrop")).toHaveAttribute("aria-hidden", "true");
        await expect(page.locator(".portal-backdrop img")).toHaveCSS("object-fit", "cover");
        expect(await page.locator(".portal-backdrop").evaluate(el => getComputedStyle(el, "::after").backgroundImage)).toContain("linear-gradient");
        await expect(page.locator(".portal-title")).toHaveCSS("animation-name", "none");
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await expect(page.locator(".portal-title")).toHaveCSS("animation-name", "signal-reveal-rise");
        await expect(page.locator(".portal-title")).toHaveCSS("opacity", "1");
        const animationsAreFinite = await page.locator(".portal-masthead").evaluate(el => el.getAnimations({ subtree: true }).every(animation => animation.effect?.getTiming().iterations === 1));
        expect(animationsAreFinite).toBe(true);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await expect(page.locator(".portal-title")).toHaveCSS("animation-name", "none");
        await expect(page.locator(".portal-title")).toHaveCSS("opacity", "1");
        await expect(page.locator(".portal-title")).toHaveCSS("font-family", /Lora/);
        await expect(page.locator(".portal-poster img")).toHaveCount(1);
        await expect(page.locator(".portal-poster img")).toHaveCSS("object-fit", "contain");
        await expect(page.locator(".portal-form-heading")).toHaveCSS("display", "block");
        await expect(page.locator(".portal-description")).toContainText(locale === "id" ? "Semua informasi" : "Every detail");
        const nav = page.getByRole("navigation", { name: locale === "id" ? "Navigasi acara" : "Event navigation" });
        for (const anchor of await nav.locator("a").all()) {
            const target = await anchor.getAttribute("href");
            await expect(page.locator(target!)).toHaveCount(1);
        }
        await audit(page);
        await page.screenshot({ path: testInfo.outputPath("event-portal-editorial.png"), fullPage: true });
        await page.setViewportSize({ width: 320, height: 800 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.setViewportSize({ width: 1024, height: 768 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        const action = page.getByTestId("event-register-button-editorial");
        await action.focus();
        await page.keyboard.press("Enter");
        await expect(page.locator("#form-section")).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(page.getByLabel(/Full name/)).toBeFocused();
        await page.getByLabel("Portfolio").setInputFiles({ name: "portfolio.txt", mimeType: "text/plain", buffer: Buffer.from("Isolated test file") });
        await page.getByLabel(/Full name/).fill("Show");
        await expect(page.getByLabel("Optional proposal")).toBeVisible();
        expect(await page.getByLabel("Portfolio").evaluate((input: HTMLInputElement) => input.files?.[0]?.name)).toBe("portfolio.txt");
        await expect(header).toHaveAttribute("data-scrolled", "true");
        expect(await header.evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
        await audit(page);
        await page.setViewportSize({ width: 768, height: 1024 });
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(header).not.toHaveAttribute("data-scrolled", "true");
        await page.getByTestId("mobile-menu-button").click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await audit(page);
        await page.keyboard.press("Escape");
        await expect(page.getByTestId("mobile-menu-button")).toBeFocused();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    });

    test(`event registration follows business states (${locale})`, async ({ page }, testInfo) => {
        await page.addInitScript((value) => localStorage.setItem("tnl-locale", value), locale);
        const baseEvent = {
            id: "business-clock", slug: "business-clock", title: "WIB registration workshop", title_id: "Workshop pendaftaran WIB",
            description: "Registration uses the published business calendar.", description_id: "Pendaftaran mengikuti kalender bisnis yang dipublikasikan.",
            status: "published", type: "recruitment", start_date: "2026-12-02", end_date: "2026-12-05",
            reg_open_date: "2026-12-02", registration_deadline: "2026-12-06", registration_open: true,
            capacity: 1, spots_left: 1, seats_left: 1, registered_count: 0,
            registration_state: "open", event_status: "ongoing", server_today: "2026-12-02",
            reg_status: "open", closed_reason: null, registration_closed: false, is_full: false, waitlist_open: true,
            form_fields: [{ type: "text", label: "Full name", required: true }],
        };
        let event: Record<string, unknown> = baseEvent;
        await page.route("**/api/public/settings", async route => {
            const response = await route.fetch();
            const settings = await response.json();
            await route.fulfill({ response, json: { ...settings, server_today: event.server_today, announcement: { enabled: false } } });
        });
        await page.route("**/api/public/events", route => route.fulfill({ json: [event] }));
        await page.route("**/api/public/events/business-clock", route => route.fulfill({ json: event }));
        const cases = [
            { name: "open", fields: {}, en: /register now/i, id: /daftar sekarang/i, disabled: false },
            { name: "not-yet-open", fields: { registration_state: "not_yet_open", event_status: "upcoming", server_today: "2026-12-01", reg_status: "upcoming", closed_reason: "upcoming", registration_closed: true, waitlist_open: false }, en: /registration not yet open|registration opens soon/i, id: /pendaftaran belum dibuka/i, disabled: true },
            { name: "full", fields: { registration_state: "full", reg_status: "full", closed_reason: "full", registration_closed: true, is_full: true, waitlist_open: false, spots_left: 0, seats_left: 0 }, en: /capacity full|fully booked/i, id: /kuota penuh/i, disabled: true },
            { name: "waitlist", fields: { registration_state: "full", reg_status: "full", closed_reason: "full", registration_closed: true, is_full: true, waitlist_open: true, spots_left: 0, seats_left: 0 }, en: /join waitlist/i, id: /daftar tunggu/i, disabled: false },
            { name: "closed-manual", fields: { registration_state: "closed_manual", registration_open: false, reg_status: "closed", closed_reason: "closed", registration_closed: true, waitlist_open: false }, en: /registration closed/i, id: /pendaftaran ditutup/i, disabled: true },
            { name: "closed-deadline", fields: { registration_state: "closed_deadline", event_status: "past", server_today: "2026-12-07", reg_status: "closed", closed_reason: "deadline", registration_closed: true, is_deadline_passed: true, waitlist_open: false }, en: /registration closed/i, id: /pendaftaran ditutup/i, disabled: true },
            { name: "open-after-event", fields: { event_status: "past", server_today: "2026-12-06", reg_status: "past", closed_reason: "past", registration_closed: true }, en: /register now/i, id: /daftar sekarang/i, disabled: false },
        ];
        const errors: string[] = [];
        page.on("pageerror", error => errors.push(error.message));
        for (const scenario of cases) {
            event = { ...baseEvent, ...scenario.fields };
            await page.goto("activity/events/business-clock");
            await expect(page.getByTestId("event-detail-page")).toBeVisible();
            await expect(page.getByTestId("mobile-registration-bar")).toHaveCount(0);
            const action = page.getByTestId("event-register-button-business-clock");
            await expect(action).toBeVisible();
            await expect(action).toHaveAccessibleName(scenario[locale]);
            if (scenario.disabled) await expect(action).toBeDisabled();
            else {
                await expect(action).toHaveAttribute("href", "#form-section");
                await action.focus();
                await page.keyboard.press("Enter");
                await expect(page.getByTestId("registration-form")).toBeVisible();
                await expect(page.locator("#form-section")).toBeFocused();
                await expect(page.getByRole("dialog")).toBeHidden();
                await page.keyboard.press("Tab");
                await expect(page.getByLabel(/Full name/)).toBeFocused();
                if (scenario.name === "open") {
                    await audit(page);
                    await page.screenshot({ path: testInfo.outputPath("event-inline-registration.png"), fullPage: true });
                }
            }
            if (scenario.disabled) await expect(page.getByTestId("registration-form")).toHaveCount(0);
            if (scenario.name === "not-yet-open") {
                await expect(page.getByText(locale === "id" ? /pendaftaran dibuka pada/i : /registration opens on/i).first()).toBeVisible();
                await page.screenshot({ path: testInfo.outputPath("registration-not-yet-open.png") });
            }
        }
        expect(errors).toEqual([]);
    });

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
        const announcementPanel = popup.locator(".tnl-announcement-panel");
        await expect(announcementPanel).toHaveCount(1);
        await expect(announcementPanel).toHaveCSS("opacity", "1");
        await expect(announcementPanel).toHaveCSS("transform", "none");
        const panel = await announcementPanel.boundingBox();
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
