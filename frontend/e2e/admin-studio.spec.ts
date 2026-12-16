import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

const themeTokens = {
    primary_color: "#5D3B1F", emerald_color: "#5D8A6B", obsidian_color: "#0C100E",
    accent_color: "#A8977B", accent_hover_color: "#C2B091", gsm_edition_label: "TNL visual fixture",
    color_black: "#0C100E", color_green: "#5D3B1F", color_green_hover: "#402919",
    color_tan: "#A8977B", color_tan_text: "#6E604B", color_surface: "#FAF7F2",
    color_border: "rgba(93, 59, 31, 0.12)", color_body: "#141A16",
};

async function installFixture(page: Page, locale: "en" | "id") {
    const writes: { path: string; tokens: typeof themeTokens }[] = [];
    let draft = { ...themeTokens };
    let published = { ...themeTokens };
    await page.addInitScript((language) => localStorage.setItem("tnl-locale", language), locale);
    await page.route("**/api/auth/me", (route) => route.fulfill({ json: {
        id: "studio-fixture", name: "Studio fixture", role: "editor", email: "studio@example.test", divisions: [],
    } }));
    await page.route("**/api/admin/dashboard", (route) => route.fulfill({ json: {
        published_posts: 12, posts: 15, members: 8, open_events: 2, events: 4,
        registrations: 19, pending_registrations: 1, new_messages: 3, needs_review: 2,
    } }));
    await page.route("**/api/admin/audit?*", (route) => route.fulfill({ json: { items: [], total: 0 } }));
    await page.route("**/api/admin/theme**", (route) => {
        const path = new URL(route.request().url()).pathname;
        if (route.request().method() === "GET") return route.fulfill({ json: { draft, published, contrast: [] } });
        const tokens = route.request().postDataJSON() as typeof themeTokens;
        if (path.endsWith("/contrast")) return route.fulfill({ json: { contrast: [] } });
        writes.push({ path, tokens });
        if (path.endsWith("/draft")) {
            draft = { ...tokens };
            return route.fulfill({ json: { draft } });
        }
        if (path.endsWith("/publish")) {
            published = { ...tokens };
            draft = { ...tokens };
            return route.fulfill({ json: { published } });
        }
        return route.fulfill({ status: 404, json: { detail: "Unknown fixture endpoint" } });
    });
    return writes;
}

async function expectNoOverflow(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    const main = page.locator("main").first();
    const geometry = await main.evaluate((element) => {
        const right = element.getBoundingClientRect().right;
        return { overflow: element.scrollWidth - element.clientWidth, offenders: Array.from(element.querySelectorAll<HTMLElement>("*")).filter((node) => node.getBoundingClientRect().right > right + 0.5).slice(0, 8).map((node) => ({ tag: node.tagName, testId: node.dataset.testid, class: node.getAttribute("class")?.slice(0, 120), text: node.textContent?.slice(0, 32), width: node.getBoundingClientRect().width })) };
    });
    expect(geometry.overflow, JSON.stringify(geometry)).toBe(0);
}

async function expectPadding(locator: Locator, expected: number, label: string) {
    await expect.poll(() => locator.evaluate((element) => {
        const style = getComputedStyle(element);
        return { top: Number.parseFloat(style.paddingTop), right: Number.parseFloat(style.paddingRight), bottom: Number.parseFloat(style.paddingBottom), left: Number.parseFloat(style.paddingLeft) };
    }), { message: label }).toEqual({ top: expected, right: expected, bottom: expected, left: expected });
}

async function expectRootSpacing(locator: Locator, label: string) {
    const gaps = await locator.evaluate((element) => {
        const boxes = Array.from(element.children)
            .map((child) => child.getBoundingClientRect())
            .filter((box) => box.height > 0)
            .sort((a, b) => a.top - b.top);
        return boxes.slice(1).map((box, index) => box.top - boxes[index].bottom);
    });
    expect(Math.max(0, ...gaps), label).toBeLessThanOrEqual(16);
}

async function expectDashboardDensity(page: Page) {
    const width = page.viewportSize()!.width;
    const canvas = page.getByTestId("admin-content-canvas");
    await expectPadding(canvas, width < 1024 ? 16 : 24, "admin main canvas padding");
    const card = page.getByTestId("dashboard-recent-activity").locator("..");
    await expectPadding(card, 16, "dashboard admin card padding");
    await expectRootSpacing(page.getByTestId("admin-dashboard"), "dashboard root spacing");
    if (width >= 640) {
        const heights = await page.getByTestId("dashboard-metrics-grid").getByRole("link").evaluateAll((links) => links.map((link) => link.getBoundingClientRect().height));
        expect(Math.max(...heights) - Math.min(...heights), "dashboard metric card alignment").toBeLessThanOrEqual(1);
        expect(Math.max(...heights), "dashboard metric card density").toBeLessThanOrEqual(120);
    }
}

for (const locale of ["en", "id"] as const) {
    test(`Dashboard has three compact actions and accessible menus (${locale})`, async ({ context, page, baseURL }, testInfo) => {
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await context.route(/^https?:\/\//, (route) => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
        await installFixture(page, locale);
        await page.goto("admin");
        const bar = page.getByTestId("dashboard-quick-actions");
        await expect(bar.getByRole("button")).toHaveCount(2);
        await expect(bar.getByRole("link")).toHaveCount(1);
        await expect(page.getByTestId("dashboard-metrics-grid").getByRole("link")).toHaveCount(6);
        await expect(page.getByTestId("dashboard-card-posts")).toContainText("12 / 15");
        await expect(page.getByTestId("admin-view-site-link")).toHaveAttribute("target", "_blank");
        const originalViewport = page.viewportSize()!;
        await expectDashboardDensity(page);
        for (const width of [390, 768, 1024]) {
            await page.setViewportSize({ width, height: 900 });
            await expectNoOverflow(page);
            await expectDashboardDensity(page);
        }
        await page.setViewportSize({ width: 1200, height: 900 });
        await expectNoOverflow(page);
        await expectDashboardDensity(page);
        const titleBox = await page.getByTestId("dashboard-header").getByRole("heading", { name: locale === "en" ? "Dashboard" : "Dasbor", exact: true }).boundingBox();
        const actionsBox = await page.getByTestId("dashboard-quick-actions").boundingBox();
        expect(titleBox, "dashboard title").not.toBeNull();
        expect(actionsBox, "dashboard actions").not.toBeNull();
        expect(Math.abs(titleBox!.y - actionsBox!.y), "dashboard title/actions top alignment at 1200px").toBeLessThanOrEqual(12);
        await page.setViewportSize(originalViewport);
        await page.screenshot({ path: testInfo.outputPath("dashboard-compact.png") });
        const headerAccessibility = await new AxeBuilder({ page }).include('[data-testid="dashboard-header"]').withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(headerAccessibility.violations, JSON.stringify(headerAccessibility.violations, null, 2)).toEqual([]);
        const create = page.getByTestId("dashboard-create");
        await create.focus();
        await page.keyboard.press("ArrowDown");
        const newNews = locale === "en" ? "New News" : "Berita baru";
        const newEvent = locale === "en" ? "New Event" : "Acara baru";
        await expect(page.getByRole("menuitem", { name: newNews })).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await expect(page.getByRole("menuitem", { name: newEvent })).toBeFocused();
        await expect(page.getByRole("menuitem", { name: newEvent })).toHaveAttribute("href", "/admin/content/events/new");
        await page.keyboard.press("Escape");
        await expect(page.getByRole("menu")).toHaveCount(0);
        await expect(create).toBeFocused();
        await create.click();
        const quick = page.getByTestId("dashboard-more-actions");
        await quick.click();
        await expect(page.getByRole("menu")).toHaveCount(1);
        const menu = page.getByTestId("dashboard-more-actions-menu");
        await expect(menu.getByRole("menuitem")).toHaveCount(4);
        await expect(menu.getByRole("menuitem", { name: locale === "en" ? "Site colours" : "Warna situs" })).toHaveAttribute("href", "/admin/theme");
        const bounds = await menu.boundingBox();
        expect(bounds!.x).toBeGreaterThanOrEqual(0);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(originalViewport.width);
        expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(originalViewport.height);
        // Audit the open popup separately; keyboard assertions cover the library's portalled focus guards.
        const results = await new AxeBuilder({ page }).include('[data-testid="dashboard-more-actions-menu"]').withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
        await page.screenshot({ path: testInfo.outputPath("dashboard-menu.png") });
        await page.getByRole("heading", { name: locale === "en" ? "Dashboard" : "Dasbor", exact: true }).click();
        await expect(page.getByRole("menu")).toHaveCount(0);
        await quick.focus();
        await page.keyboard.press("ArrowDown");
        await expect(menu.getByRole("menuitem").first()).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(page.getByRole("menu")).toHaveCount(0);
        await expect(page.getByTestId("dashboard-collections")).toBeFocused();
        await expectNoOverflow(page);
        await page.route("**/api/admin/content/posts**", (route) => route.fulfill({ json: { items: [], total: 0 } }));
        const mobileNavigation = originalViewport.width < 1024;
        if (mobileNavigation) await page.getByTestId("admin-mobile-menu-toggle").click();
        const navigation = mobileNavigation ? page.getByTestId("admin-mobile-drawer") : page;
        const news = navigation.getByTestId("admin-nav-news");
        const inactiveIcon = await news.locator("svg").boundingBox();
        await news.click();
        if (mobileNavigation) await page.getByTestId("admin-mobile-menu-toggle").click();
        await expect(news).toHaveAttribute("aria-current", "page");
        const activeIcon = await news.locator("svg").boundingBox();
        expect(Math.abs(activeIcon!.x - inactiveIcon!.x), "sidebar icon alignment when activating a route").toBeLessThanOrEqual(0.5);
        if (mobileNavigation) await page.keyboard.press("Escape");
        await expectNoOverflow(page);
        expect(errors).toEqual([]);
    });

    test(`Supporting colours use consistent alpha-safe swatches and value capsules (${locale})`, async ({ context, page, baseURL }, testInfo) => {
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await context.route(/^https?:\/\//, (route) => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
        const writes = await installFixture(page, locale);
        await page.goto("admin/theme");
        const group = page.getByTestId("theme-supporting-colours");
        await expect(group.locator('input[type="color"]')).toHaveCount(5);
        await expect(group.locator('input[type="text"]')).toHaveCount(5);
        const keys = ["color_tan_text", "color_green_hover", "color_surface", "color_border", "color_body"];
        const sizes = await group.locator('input[type="color"]').evaluateAll((inputs) => inputs.map((input) => {
            const rect = input.getBoundingClientRect();
            return { width: rect.width, height: rect.height };
        }));
        expect(sizes.every((size) => size.width === sizes[0].width && size.height === sizes[0].height)).toBe(true);
        const swatches = await group.locator('[data-testid$="-swatch"]').evaluateAll((elements) => elements.map((element) => {
            const rect = element.getBoundingClientRect();
            return { width: rect.width, height: rect.height };
        }));
        expect(sizes.map((size) => size.height), "theme color input heights").toEqual(swatches.map((swatch) => swatch.height));
        expect(sizes.every((size) => size.height === 44), "theme color input minimum height").toBe(true);
        expect(swatches.every((swatch) => swatch.height === 44), "theme color swatch height").toBe(true);
        const themeCard = page.locator("[data-admin-card]").filter({ has: group });
        const themePanel = themeCard.first();
        const themePanelPadding = await themePanel.evaluate((element) => {
            const style = getComputedStyle(element);
            return [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft].map(Number.parseFloat);
        });
        expect(themePanelPadding.every((padding) => padding <= 16), "theme panel padding").toBe(true);
        for (const key of keys) await expect(page.getByTestId(`theme-color-${key}-value`)).toHaveClass(/rounded-full/);
        const code = page.getByTestId("theme-color-color_border-value");
        const swatch = page.getByTestId("theme-color-color_border-swatch");
        const opacity = page.getByTestId("theme-color-color_border-opacity");
        await expect(code).toHaveValue(themeTokens.color_border);
        await expect(opacity).toHaveValue("12");
        await expect(swatch).toHaveCSS("background-color", themeTokens.color_border);
        const viewport = page.viewportSize()!;
        for (const width of [390, 1024]) {
            await page.setViewportSize({ width, height: 900 });
            await expectNoOverflow(page);
        }
        await page.setViewportSize(viewport);
        await group.scrollIntoViewIfNeeded();
        await page.screenshot({ path: testInfo.outputPath("theme-supporting-colours.png") });
        const accessibility = await new AxeBuilder({ page }).include('[data-testid="theme-supporting-colours"]').withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(accessibility.violations, JSON.stringify(accessibility.violations, null, 2)).toEqual([]);
        await code.fill("rgba(93, 59, 31, 0.24)");
        await expect(swatch).toHaveCSS("background-color", "rgba(93, 59, 31, 0.24)");
        await expect(opacity).toHaveValue("24");
        await opacity.fill("37");
        await expect(code).toHaveValue("rgba(93, 59, 31, 0.37)");
        await page.getByTestId("theme-color-color_border").evaluate((input: HTMLInputElement) => {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "#123456");
            input.dispatchEvent(new Event("change", { bubbles: true }));
        });
        await expect(code).toHaveValue("rgba(18, 52, 86, 0.37)");
        expect(writes).toHaveLength(0);
        await page.getByTestId("theme-save-draft-button").click();
        await expect.poll(() => writes.length).toBe(1);
        expect(writes[0].path).toBe("/api/admin/theme/draft");
        expect(writes[0].tokens.color_border).toBe("rgba(18, 52, 86, 0.37)");
        await page.getByTestId("theme-publish-button").click();
        await expect.poll(() => writes.length).toBe(2);
        expect(writes[1].path).toBe("/api/admin/theme/publish");
        expect(writes[1].tokens.color_border).toBe("rgba(18, 52, 86, 0.37)");
        expect(errors).toEqual([]);
    });

    test(`Inbox keeps long messages contained and reply controls reachable (${locale})`, async ({ context, page, baseURL }, testInfo) => {
        await context.route(/^https?:\/\//, (route) => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
        await installFixture(page, locale);
        const longUrl = `https://example.test/${"long-path-".repeat(24)}`;
        const message = { id: "long-message", name: "Inbox fixture", email: "inbox@example.test", subject: `Layout review ${"unbrokensubject".repeat(8)}`, body: `Please review this reference:\n${longUrl}\nThank you.`, status: "new", created_at: "2026-12-01T12:00:00Z" };
        await page.route("**/api/admin/messages", (route) => route.fulfill({ json: { items: [message], counts: { new: 1 } } }));
        await page.goto("admin/inbox");
        await expect(page.getByTestId("message-subject-long-message")).toHaveText(message.subject);
        const originalViewport = page.viewportSize()!;
        for (const width of [320, 768, 1200]) {
            await page.setViewportSize({ width, height: 900 });
            await expectNoOverflow(page);
            await expect(page.getByTestId("inbox-page")).toContainText(longUrl);
        }
        await page.setViewportSize(originalViewport);
        await page.screenshot({ path: testInfo.outputPath("inbox-polished.png") });
        const reply = page.getByTestId("message-reply-long-message");
        await reply.click();
        await expect(page.getByTestId("message-reply-body-long-message")).toBeVisible();
        await reply.click();
        await expect(page.getByTestId("message-reply-body-long-message")).toHaveCount(0);
        const accessibility = await new AxeBuilder({ page }).include('[data-testid="inbox-page"]').withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(accessibility.violations, JSON.stringify(accessibility.violations, null, 2)).toEqual([]);
    });

    test(`Page builder toolbar follows the compact canvas at tablet widths (${locale})`, async ({ context, page, baseURL }, testInfo) => {
        await context.route(/^https?:\/\//, (route) => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
        await installFixture(page, locale);
        const document = { id: "density-page", slug: "density-fixture", title: "A descriptive page builder fixture title", status: "draft", blocks: [], is_system: true };
        await page.route("**/api/admin/pages**", (route) => route.fulfill({ json: new URL(route.request().url()).pathname.endsWith("/density-page") ? document : { items: [document], total: 1 } }));
        await page.goto("admin/pages?selected=density-page");
        const toolbar = page.getByTestId("page-builder-sticky-bar");
        await expect(page.getByTestId("page-builder-title")).toHaveText(document.title);
        const originalViewport = page.viewportSize()!;
        for (const width of [320, 768, 1024, 1200]) {
            await page.setViewportSize({ width, height: 700 });
            await expectNoOverflow(page);
            const barBox = await toolbar.boundingBox();
            const mainBox = await page.getByTestId("admin-main-scroll").boundingBox();
            expect(Math.abs(barBox!.x - mainBox!.x), "page builder toolbar left alignment").toBeLessThanOrEqual(1);
            expect(Math.abs(barBox!.width - mainBox!.width), "page builder toolbar width").toBeLessThanOrEqual(1);
            expect(barBox!.height, "page builder toolbar height").toBeLessThanOrEqual(240);
        }
        await page.setViewportSize(originalViewport);
        await page.screenshot({ path: testInfo.outputPath("page-builder-compact.png") });
        await page.getByTestId("page-more-actions").focus();
        await page.keyboard.press("Enter");
        await expect(page.getByTestId("page-preview-link")).toHaveAttribute("href", "/p/density-fixture?preview=density-page");
        await page.keyboard.press("Escape");
        await expect(page.getByTestId("page-more-actions")).toBeFocused();
    });

    test(`Registrations keeps exports, full-width KPIs and confirmed row actions (${locale})`, async ({ context, page, baseURL }, testInfo) => {
        const errors: string[] = [];
        const mutations: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await context.route(/^https?:\/\//, (route) => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
        await installFixture(page, locale);
        await page.route("**/api/auth/me", (route) => route.fulfill({ json: {
            id: "registrar-fixture", name: "Browser fixture", role: "super_admin", email: "registrar@example.test", divisions: [],
        } }));
        await page.route("**/api/admin/content/events?*", (route) => route.fulfill({ json: { items: [{ id: "fixture-event", title: "Browser fixture event", status: "published", capacity: 30 }], total: 1 } }));
        await page.route("**/api/admin/privacy-jobs", (route) => route.fulfill({ json: { items: [], pending: 0 } }));
        let rejected = 0;
        await page.route("**/api/admin/registrations**", (route) => {
            if (route.request().method() !== "GET") {
                mutations.push(route.request().url());
                return route.fulfill({ json: { ok: true } });
            }
            return route.fulfill({ json: { items: [{ id: "fixture-reg", email: "participant@example.test", display_name: "Registration fixture", event_title: "Browser fixture event", event_id: "fixture-event", status: "accepted" }], total: 1, counts: { accepted: 1, attended: 0, rejected } } });
        });
        await page.goto("admin/registrations");
        const toolbar = page.getByTestId("registrar-header-actions");
        await expect(toolbar.getByRole("button")).toHaveCount(3);
        await expect(toolbar.getByTestId("registrar-retention-sweep")).toHaveCount(0);
        const heights = await toolbar.getByRole("button").evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().height));
        expect(heights.every((height) => height >= 44 && height === heights[0])).toBe(true);
        const grid = page.getByTestId("checkin-kpi-strip");
        const kpis = grid.getByTestId(/^checkin-kpi-(registered|rejected)$/);
        const expectKpiGeometry = async (count: number) => {
            await expect(kpis).toHaveCount(count);
            const bounds = await grid.boundingBox();
            const columns = await kpis.evaluateAll((cards) => cards.map((card) => {
                const { x, width, right } = card.getBoundingClientRect();
                return { x, width, right };
            }));
            expect(columns.every((column) => column.width > 0 && Math.abs(column.width - columns[0].width) < 1)).toBe(true);
            expect(Math.abs(columns[0].x - bounds!.x)).toBeLessThan(1);
            expect(Math.abs(columns.at(-1)!.right - (bounds!.x + bounds!.width))).toBeLessThan(1);
        };
        await expect(grid.getByTestId("checkin-kpi-registered")).toContainText(/1\s*\/\s*30/);
        await expect(grid.getByTestId("checkin-kpi-rejected")).toHaveCount(0);
        await expect(grid.getByTestId("checkin-kpi-attended")).toHaveCount(0);
        await expect(grid.getByTestId("checkin-kpi-pending")).toHaveCount(0);
        await expectKpiGeometry(1);
        rejected = 3;
        await page.getByTestId("registrations-event-filter").selectOption("fixture-event");
        await expect(grid.getByTestId("checkin-kpi-rejected")).toContainText("3");
        await expect(grid.getByTestId("checkin-kpi-registered")).toContainText(/1\s*\/\s*30/);
        await expectKpiGeometry(2);
        await page.getByTestId("registrations-status-filter").selectOption("accepted");
        await page.getByTestId("registrations-export-menu").click();
        await expect(page.getByTestId("registrations-export-excel-button")).toHaveAttribute("href", locale === "en" ? "/api/admin/registrations/export-excel?event_id=fixture-event&status=accepted" : "/api/admin/registrations/export-excel?event_id=fixture-event&status=accepted&lang=id");
        await expect(page.getByTestId("registrations-export-button")).toHaveAttribute("href", "/api/admin/registrations/export?event_id=fixture-event&status=accepted");
        await page.keyboard.press("Escape");
        const mobile = page.viewportSize()!.width < 768;
        const suffix = `${mobile ? "-mobile" : ""}-fixture-reg`;
        const row = page.getByTestId(mobile ? "registration-mobile-card-fixture-reg" : "registration-row-fixture-reg");
        await expect(row.getByRole("button")).toHaveCount(2);
        await expect(row.getByTestId(`registration-answers${suffix}`)).toBeVisible();
        await expect(page.getByTestId(`registration-qr${suffix}`)).toHaveCount(0);
        await expectNoOverflow(page);
        const a11y = await new AxeBuilder({ page }).include('[data-testid="registrar-page"]').withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(a11y.violations, JSON.stringify(a11y.violations, null, 2)).toEqual([]);
        await page.screenshot({ path: testInfo.outputPath("registrations-compact.png") });
        const trigger = page.getByTestId(`registration-actions${suffix}`);
        await trigger.focus();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("menuitem").first()).toBeFocused();
        await page.screenshot({ path: testInfo.outputPath("registrations-actions.png") });
        const reject = `registration-${mobile ? "reject" : "rejected"}-fixture-reg`;
        await page.getByTestId(reject).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await expect(page.getByRole("dialog")).toHaveAccessibleDescription(locale === "en"
            ? "Reject the registration for participant@example.test and return its seat to the quota?"
            : "Tolak pendaftaran participant@example.test dan kembalikan kursinya ke kuota?");
        await expect(page.getByTestId(`${reject}-cancel`)).toBeFocused();
        expect(mutations).toEqual([]);
        await page.keyboard.press("Escape");
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expect(trigger).toBeFocused();
        await page.getByTestId("registrar-more-menu").click();
        await page.getByTestId("registrar-retention-sweep").click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await page.getByTestId("registrar-retention-sweep-cancel").click();
        expect(mutations).toEqual([]);
        const pause = page.getByTestId("registrations-live-toggle");
        await pause.click();
        await expect(pause).toHaveAttribute("aria-pressed", "false");
        expect(errors).toEqual([]);
    });
}
