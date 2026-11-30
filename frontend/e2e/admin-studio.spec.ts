import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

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
        for (const width of [390, 1024]) {
            await page.setViewportSize({ width, height: 900 });
            await expectNoOverflow(page);
        }
        await page.setViewportSize(originalViewport);
        await page.screenshot({ path: testInfo.outputPath("dashboard-compact.png") });
        const toolbarAccessibility = await new AxeBuilder({ page }).include('[data-testid="dashboard-quick-actions"]').withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(toolbarAccessibility.violations, JSON.stringify(toolbarAccessibility.violations, null, 2)).toEqual([]);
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
        await page.getByRole("heading", { name: "Dashboard", exact: true }).click();
        await expect(page.getByRole("menu")).toHaveCount(0);
        await quick.focus();
        await page.keyboard.press("ArrowDown");
        await expect(menu.getByRole("menuitem").first()).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(page.getByRole("menu")).toHaveCount(0);
        await expect(page.getByTestId("dashboard-collections")).toBeFocused();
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
        for (const key of keys) await expect(page.getByTestId(`theme-color-value-${key}`)).toHaveClass(/rounded-full/);
        const code = page.getByTestId("theme-color-value-color_border");
        const swatch = page.getByTestId("theme-color-swatch-color_border");
        await expect(code).toHaveValue(themeTokens.color_border);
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
        await page.getByTestId("theme-color-color_border").evaluate((input: HTMLInputElement) => {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "#123456");
            input.dispatchEvent(new Event("change", { bubbles: true }));
        });
        await expect(code).toHaveValue("rgba(18, 52, 86, 0.24)");
        expect(writes).toHaveLength(0);
        await page.getByTestId("theme-save-draft-button").click();
        await expect.poll(() => writes.length).toBe(1);
        expect(writes[0].path).toBe("/api/admin/theme/draft");
        expect(writes[0].tokens.color_border).toBe("rgba(18, 52, 86, 0.24)");
        await page.getByTestId("theme-publish-button").click();
        await expect.poll(() => writes.length).toBe(2);
        expect(writes[1].path).toBe("/api/admin/theme/publish");
        expect(writes[1].tokens.color_border).toBe("rgba(18, 52, 86, 0.24)");
        expect(errors).toEqual([]);
    });
}
