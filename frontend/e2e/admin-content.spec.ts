import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const locale of ["en", "id"] as const) {
    test(`CMS new event automatically has its own portal (${locale})`, async ({ context, page, baseURL }, testInfo) => {
        await context.route(/^https?:\/\//, route => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        await page.route("**/api/auth/me", route => route.fulfill({ json: { id: "creator", role: "editor", divisions: [], active: true } }));
        let created: Record<string, unknown> | undefined;
        let createCount = 0;
        let duplicateCount = 0;
        await page.route("**/api/admin/content/events**", route => {
            const request = route.request();
            const pathname = new URL(request.url()).pathname;
            if (pathname.endsWith("/duplicate")) { duplicateCount++; return route.fulfill({ status: 500 }); }
            if (request.method() === "POST" && pathname.endsWith("/events")) {
                createCount++;
                created = { ...request.postDataJSON(), id: "new-pkm", slug: "tnl-pkm-2027", live_status: "published", has_draft: false, registration_state: "open", event_status: "upcoming" };
                return route.fulfill({ status: 201, json: created });
            }
            if (pathname.endsWith("/new-pkm") && created) return route.fulfill({ json: created });
            return route.fulfill({ json: { items: created ? [created] : [], total: created ? 1 : 0 } });
        });
        await page.route("**/api/public/events", route => route.fulfill({ json: created?.status === "published" ? [created] : [] }));
        await page.route("**/api/public/events/tnl-pkm-2027", route => route.fulfill({ status: created?.status === "published" ? 200 : 404, json: created || {} }));
        await page.goto("admin/content/events/new");
        await expect(page.getByTestId("content-event-portal")).toBeVisible();
        await expect(page.getByTestId("content-event-portal-link")).toHaveCount(0);
        await page.getByTestId("content-field-title").fill("TNL PKM PROJECT 2027");
        await page.getByTestId("content-field-hero_position").selectOption("top");
        await page.getByTestId("content-field-portal_accent").selectOption("sage");
        await page.getByTestId("content-field-status").selectOption("published");
        await page.getByTestId("content-save-button").click();
        await expect(page).toHaveURL(/\/admin\/content\/events\/new-pkm$/);
        const portalLink = page.getByTestId("content-event-portal-link");
        await expect(portalLink).toHaveAttribute("href", "/activity/events/tnl-pkm-2027");
        await portalLink.click();
        await expect(page.getByTestId("event-portal")).toBeVisible();
        await expect(page.getByTestId("event-portal")).toHaveAttribute("data-hero-position", "top");
        await expect(page.getByTestId("event-portal")).toHaveAttribute("data-portal-accent", "sage");
        await expect(page.getByRole("heading", { level: 1, name: "TNL PKM PROJECT 2027" })).toBeVisible();
        await expect(page.getByTestId("registration-form-unavailable")).toBeVisible();
        await page.goto("activity?tab=events");
        const publicPortal = page.getByTestId("event-portal-link-tnl-pkm-2027");
        await expect(publicPortal).toHaveAttribute("href", "/activity/events/tnl-pkm-2027");
        await publicPortal.click();
        await expect(page.getByTestId("event-portal")).toBeVisible();
        expect(createCount).toBe(1);
        expect(duplicateCount).toBe(0);
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await page.screenshot({ path: testInfo.outputPath("new-event-automatic-portal.png"), fullPage: true });
    });
}

for (const locale of ["en", "id"] as const) {
    test(`CMS event duplicate becomes an independent published page (${locale})`, async ({ context, page, baseURL }, testInfo) => {
        await context.route(/^https?:\/\//, route =>
            new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort(),
        );
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        await page.route("**/api/auth/me", route => route.fulfill({ json: {
            id: "cms-fixture-editor", name: "CMS browser fixture", email: "cms@example.test", role: "editor", divisions: [],
        } }));
        const source = {
            id: "source-event", slug: "unpublished-source-slug", has_draft: true, title: "CMS Workshop", status: "published", live_status: "published",
            type: "training", description: "A CMS-managed workshop.", capacity: 10,
            start_date: "2026-12-02", end_date: "2026-12-05", registration_deadline: "2026-12-06",
            registration_state: "open", event_status: "ongoing", server_today: "2026-12-02", reg_status: "open",
            form_fields: [{ label: "Full name", type: "text", required: true, options: [] }],
        };
        let duplicate: Record<string, unknown> | undefined;
        let duplicateRequests = 0;
        const saves: Record<string, unknown>[] = [];
        await page.route("**/api/admin/content/events**", async route => {
            const request = route.request();
            const pathname = new URL(request.url()).pathname;
            if (request.method() === "POST" && pathname.endsWith("/source-event/duplicate")) {
                duplicateRequests++;
                duplicate = { ...source, id: "copy-event", slug: "cms-workshop-copy", title: "CMS Workshop (copy)", status: "draft", live_status: "draft", has_draft: false };
                return route.fulfill({ json: duplicate });
            }
            if (pathname.endsWith("/copy-event") && duplicate) {
                if (request.method() === "PATCH") {
                    const payload = request.postDataJSON();
                    saves.push(payload);
                    Object.assign(duplicate, payload, { status: payload.save_as_draft ? "draft" : payload.status, has_draft: false });
                    duplicate.live_status = duplicate.status;
                    delete duplicate.save_as_draft;
                }
                return route.fulfill({ json: duplicate });
            }
            return route.fulfill({ json: { items: duplicate ? [source, duplicate] : [source], total: duplicate ? 2 : 1 } });
        });
        await page.route("**/api/public/events", route => route.fulfill({ json: duplicate?.status === "published" ? [source, duplicate] : [source] }));
        await page.route("**/api/public/events/cms-workshop-copy", route => route.fulfill({
            status: duplicate?.status === "published" ? 200 : 404,
            json: duplicate?.status === "published" ? duplicate : { detail: "Event not found." },
        }));

        await page.goto("admin/content/events");
        await page.getByTestId("content-actions-source-event").click();
        await expect(page.getByTestId("content-public-event-source-event")).toHaveAttribute("href", "/activity/events/source-event");
        const action = page.getByTestId("content-duplicate-source-event");
        await action.focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/\/admin\/content\/events\/copy-event$/);
        await expect(page.getByTestId("content-editor-status")).toHaveText(locale === "id" ? "Draf" : "Draft");
        await expect(page.getByTestId("content-field-title")).toHaveValue("CMS Workshop (copy)");
        await page.getByTestId("content-field-title").fill("Independent CMS Workshop");
        await page.getByTestId("content-save-button").click();
        await expect(page.getByTestId("content-save-status")).toHaveText(locale === "id" ? "Konten saat ini tersimpan di server." : "Current content is saved on the server.");
        await page.getByTestId("content-field-status").selectOption("published");
        await page.getByTestId("content-save-button").click();
        await expect(page.getByTestId("content-editor-status")).toHaveText(locale === "id" ? "Diterbitkan" : "Published");
        expect(duplicateRequests).toBe(1);
        expect(saves[0]).toMatchObject({ title: "Independent CMS Workshop", status: "draft" });
        expect(saves[1]).toMatchObject({ title: "Independent CMS Workshop", status: "published" });
        await expect(page.getByTestId("content-event-portal-link")).toHaveAttribute("href", "/activity/events/cms-workshop-copy");
        await page.getByTestId("content-editor-more-actions").click();
        await expect(page.getByTestId("content-editor-public-event")).toHaveCount(0);
        await expect(page.getByTestId("content-cancel-button")).toHaveCount(0);
        await page.keyboard.press("Escape");
        expect(source.title).toBe("CMS Workshop");
        await page.goto("activity/events/cms-workshop-copy");
        await expect(page.getByRole("heading", { level: 1, name: "Independent CMS Workshop" })).toBeVisible();
        await expect(page.getByTestId("event-portal")).toBeVisible();
        await expect(page.locator(".utility-masthead .utility-title")).toBeVisible();
        await expect(page.locator(".open-house-registration .open-house-form")).toBeVisible();
        await expect(page.getByTestId("registration-form")).toBeVisible();
        await expect(page.getByLabel(/Full name/)).toBeVisible();
        await expect(page.getByRole("dialog")).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: testInfo.outputPath("cms-duplicated-event-page.png"), fullPage: true });
    });
}

for (const locale of ["en", "id"] as const) {
    test(`CMS content filters, saved drafts and pagination (${locale})`, async ({ context, page, baseURL, colorScheme }, testInfo) => {
        const copy = locale === "en"
            ? { all: "All", draft: "Draft", published: "Published", saved: "Draft saved", of: "of" }
            : { all: "Semua", draft: "Draf", published: "Diterbitkan", saved: "Draf tersimpan", of: "dari" };
        const pageErrors: string[] = [];
        page.on("pageerror", (error) => pageErrors.push(error.message));
        await context.route(/^https?:\/\//, (route) =>
            new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort(),
        );
        await page.addInitScript((value) => localStorage.setItem("tnl-locale", value), locale);
        await page.route("**/api/auth/me", (route) => route.fulfill({ json: {
            id: "cms-fixture-editor", name: "CMS browser fixture", email: "cms@example.test", role: "editor", divisions: [],
        } }));
        const rows = [
            ...Array.from({ length: 50 }, (_, index) => ({
                id: `live-${index}`, title: `Published fixture ${index}`, status: "published", live_status: "published", has_draft: false,
            })),
            { id: "staged", title: "Saved draft fixture", status: "draft", live_status: "published", has_draft: true },
            { id: "unpublished", title: "Unpublished fixture", status: "draft", live_status: "draft", has_draft: false },
        ];
        let failNextPage = true;
        await page.route("**/api/admin/content/posts**", async (route) => {
            const request = route.request();
            const url = new URL(request.url());
            if (request.method() === "POST" && url.pathname.endsWith("/bulk")) {
                const payload: { ids: string[]; action: string } = request.postDataJSON();
                expect(payload.action).toBe("delete");
                expect(payload.ids).toEqual(["live-0", "live-1"]);
                for (let index = rows.length - 1; index >= 0; index--) {
                    if (payload.ids.includes(rows[index].id)) rows.splice(index, 1);
                }
                return route.fulfill({ json: { updated: payload.ids.length, skipped: [] } });
            }
            if (request.method() === "DELETE") {
                const index = rows.findIndex((row) => url.pathname.endsWith(`/${row.id}`));
                if (index < 0) return route.fulfill({ status: 404, json: { detail: "Missing fixture" } });
                rows.splice(index, 1);
                return route.fulfill({ json: { ok: true } });
            }
            if (request.method() === "PUT") {
                const row = rows.find((item) => url.pathname.endsWith(`/${item.id}`));
                if (!row) return route.fulfill({ status: 404, json: { detail: "Missing fixture" } });
                row.status = request.postDataJSON().status;
                row.live_status = row.status;
                row.has_draft = false;
                return route.fulfill({ json: row });
            }
            const status = url.searchParams.get("status");
            const query = url.searchParams.get("q")?.toLowerCase() ?? "";
            const matching = rows.filter((row) =>
                (!status || (status === "draft" ? row.live_status === "draft" || row.has_draft : row.live_status === status))
                && row.title.toLowerCase().includes(query),
            );
            const offset = Number(url.searchParams.get("offset"));
            if (!status && offset === 50 && failNextPage) {
                failNextPage = false;
                return route.fulfill({ status: 503, json: { detail: "Intentional next-page fixture failure" } });
            }
            return route.fulfill({ json: { items: matching.slice(offset, offset + 50), total: matching.length } });
        });

        await page.goto("admin/content/posts");
        await expect(page.getByTestId("content-row-live-49")).toBeAttached();
        const viewport = page.viewportSize()!;
        const canvas = page.getByTestId("admin-content-canvas");
        const canvasPadding = await canvas.evaluate((element) => {
            const style = getComputedStyle(element);
            return { top: Number.parseFloat(style.paddingTop), right: Number.parseFloat(style.paddingRight), bottom: Number.parseFloat(style.paddingBottom), left: Number.parseFloat(style.paddingLeft) };
        });
        const expectedCanvasPadding = viewport.width < 1024 ? 16 : 24;
        expect(canvasPadding, "admin content canvas padding").toEqual({ top: expectedCanvasPadding, right: expectedCanvasPadding, bottom: expectedCanvasPadding, left: expectedCanvasPadding });

        const contentCard = page.locator("[data-admin-card]").filter({ has: page.getByTestId("content-table") });
        const card = contentCard.first();
        const cardPadding = await card.evaluate((element) => {
            const style = getComputedStyle(element);
            return { top: Number.parseFloat(style.paddingTop), right: Number.parseFloat(style.paddingRight), bottom: Number.parseFloat(style.paddingBottom), left: Number.parseFloat(style.paddingLeft) };
        });
        expect(cardPadding, "content card padding").toEqual({ top: 16, right: 16, bottom: 16, left: 16 });

        const singleLineRow = await page.getByTestId("content-row-live-49").boundingBox();
        expect(singleLineRow, "single-line content row").not.toBeNull();
        expect(singleLineRow!.height, "single-line content row height").toBeLessThanOrEqual(60);
        const rowActions = page.getByTestId("content-actions-live-49");
        const rowActionsBox = await rowActions.boundingBox();
        expect(rowActionsBox, "content row overflow action").not.toBeNull();
        expect(rowActionsBox!.width, "content row overflow action width").toBeLessThanOrEqual(48);
        expect((await rowActions.getAttribute("aria-label"))?.trim(), "content row overflow action accessible name").toBeTruthy();

        await expect(page.getByTestId("content-tab-all")).toHaveText(`${copy.all} (52)`);
        await expect(page.getByTestId("content-tab-published")).toHaveText(copy.published);
        await expect(page.getByTestId("content-count")).toHaveText(`50 ${copy.of} 52`);
        await expect(page.getByTestId("content-row-staged")).toHaveCount(0);
        await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(colorScheme === "dark");

        const draftFilter = page.getByTestId("content-tab-draft");
        await draftFilter.focus();
        await page.keyboard.press("Enter");
        await expect(draftFilter).toHaveText(`${copy.draft} (2)`);
        await expect(draftFilter).toBeFocused();
        await expect(page.getByTestId("content-status-staged")).toHaveText(copy.published);
        await expect(page.getByTestId("content-draft-staged")).toHaveText(copy.saved);
        await expect(page.getByTestId("content-count")).toHaveAttribute("role", "status");
        await expect(page.getByTestId("content-export-button")).toHaveAttribute("href", "/api/admin/content/posts/export/csv");
        const compactTable = await page.locator(".cms-content-table-region").evaluate((element) =>
            element.clientWidth <= 42 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
        );
        const optionalTargets = ["content-edit-staged", "content-thumb-staged"];
        for (const id of optionalTargets) {
            if (compactTable) await expect(page.getByTestId(id)).toBeHidden();
            else await expect(page.getByTestId(id)).toBeVisible();
        }
        // The title and action menu remain available when redundant controls hide.
        await expect(page.getByTestId("content-open-staged")).toHaveAttribute("href", "/admin/content/posts/staged");
        for (const id of ["content-tab-draft", "content-open-staged", "content-actions-staged", ...(compactTable ? [] : optionalTargets)]) {
            const box = await page.getByTestId(id).boundingBox();
            expect(box, id).not.toBeNull();
            expect(box!.height, id).toBeGreaterThanOrEqual(44);
            expect(box!.width, id).toBeGreaterThanOrEqual(44);
        }
        const selectionTarget = await page.getByTestId("content-select-staged").locator("..").boundingBox();
        expect(selectionTarget!.height).toBeGreaterThanOrEqual(44);
        expect(selectionTarget!.width).toBeGreaterThanOrEqual(44);

        const result = await new AxeBuilder({ page })
            .include('[data-testid="content-manager-posts"]')
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
            .analyze();
        expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        const inputBox = await page.getByTestId("content-search-input").boundingBox();
        const iconBox = await page.getByTestId("content-filter-bar").locator("svg").first().boundingBox();
        expect(inputBox).not.toBeNull();
        expect(iconBox).not.toBeNull();
        expect(iconBox!.y).toBeGreaterThanOrEqual(inputBox!.y);
        expect(iconBox!.y + iconBox!.height).toBeLessThanOrEqual(inputBox!.y + inputBox!.height);
        await page.screenshot({ path: testInfo.outputPath("cms-drafts.png") });

        await page.getByTestId("content-actions-staged").click();
        await page.getByTestId("content-toggle-publish-staged").click();
        await expect(page.getByTestId("content-status-staged")).toHaveText(copy.draft);
        await page.getByTestId("content-actions-staged").click();
        await expect(page.getByTestId("content-toggle-publish-staged")).toBeEnabled();
        await page.keyboard.press("Escape");
        await expect(page.getByTestId("content-draft-staged")).toHaveCount(0);
        await expect(page.getByTestId("content-tab-draft")).toHaveText(`${copy.draft} (2)`);

        await page.getByTestId("content-tab-all").click();
        await expect(page.getByTestId("content-count")).toHaveText(`50 ${copy.of} 52`);
        await page.getByTestId("load-more-content").click();
        await expect(page.getByTestId("content-list-error")).toBeVisible();
        await expect(page.getByTestId("content-row-live-0")).toBeAttached();
        await page.getByTestId("content-list-error").getByRole("button").click();
        await expect(page.getByTestId("content-count")).toHaveText(`52 ${copy.of} 52`);
        await expect(page.getByTestId("content-row-staged")).toHaveCount(1);
        await expect(page.getByTestId("load-more-content")).toHaveCount(0);

        await page.getByTestId("content-select-live-0").check();
        await page.getByTestId("content-select-live-1").check();
        await page.getByTestId("bulk-actions-menu").click();
        await page.getByTestId("bulk-delete-button").click();
        await page.getByTestId("bulk-delete-button-slide-thumb").focus();
        await page.keyboard.press("End");
        await expect(page.getByTestId("content-count")).toHaveText(`50 ${copy.of} 50`);
        await expect(page.getByTestId("content-row-live-0")).toHaveCount(0);
        await expect(page.getByTestId("content-row-live-1")).toHaveCount(0);
        await expect(page.getByTestId("content-row-staged")).toHaveCount(1);
        await expect(page.getByTestId("content-bulk-bar")).toHaveCount(0);

        await page.getByTestId("content-actions-unpublished").click();
        await page.getByTestId("content-delete-unpublished").click();
        await page.getByTestId("content-delete-unpublished-slide-thumb").focus();
        await page.keyboard.press("End");
        await expect(page.getByTestId("content-count")).toHaveText(`49 ${copy.of} 49`);
        await expect(page.getByTestId("content-row-unpublished")).toHaveCount(0);
        await expect(page.getByTestId("content-row-staged")).toHaveCount(1);

        await page.getByTestId("content-tab-published").click();
        await expect(page.getByTestId("content-count")).toHaveText(`48 ${copy.of} 48`);
        await page.getByTestId("content-select-live-2").check();
        await page.getByTestId("content-actions-live-2").click();
        await page.getByTestId("content-toggle-publish-live-2").click();
        await expect(page.getByTestId("content-count")).toHaveText(`47 ${copy.of} 47`);
        await expect(page.getByTestId("content-row-live-2")).toHaveCount(0);
        await expect(page.getByTestId("content-bulk-bar")).toHaveCount(0);
        expect(pageErrors).toEqual([]);
    });
}

test("CMS boolean publication status keeps a saved member draft separate from the live version", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("tnl-locale", "en"));
    await page.route("**/api/auth/me", (route) => route.fulfill({ json: {
        id: "cms-fixture-editor", name: "CMS browser fixture", email: "cms@example.test", role: "editor", divisions: [],
    } }));
    const member = { id: "member", name: "Member draft fixture", role: "lecturer", status: "active", published: false, live_status: "published", has_draft: true };
    const payloads: unknown[] = [];
    await page.route("**/api/admin/content/members**", async (route) => {
        if (route.request().method() === "PUT") {
            const payload: { published: boolean } = route.request().postDataJSON();
            payloads.push(payload);
            member.published = payload.published;
            member.live_status = payload.published ? "published" : "draft";
            member.has_draft = false;
            return route.fulfill({ json: member });
        }
        return route.fulfill({ json: { items: [member], total: 1 } });
    });
    await page.goto("admin/content/members");
    await expect(page.getByTestId("content-status-member")).toHaveText("Published");
    await expect(page.getByTestId("content-draft-member")).toHaveText("Draft saved");
    await page.getByTestId("content-actions-member").click();
    await page.getByTestId("content-toggle-publish-member").click();
    await expect(page.getByTestId("content-status-member")).toHaveText("Draft");
    await page.getByTestId("content-actions-member").click();
    await expect(page.getByTestId("content-toggle-publish-member")).toBeEnabled();
    await page.getByTestId("content-toggle-publish-member").click();
    await expect(page.getByTestId("content-status-member")).toHaveText("Published");
    await page.getByTestId("content-actions-member").click();
    await expect(page.getByTestId("content-toggle-publish-member")).toBeEnabled();
    await page.keyboard.press("Escape");
    expect(payloads).toEqual([{ published: false }, { published: true }]);
    expect(member.status).toBe("active");
    await expect(page.getByTestId("content-draft-member")).toHaveCount(0);
});

for (const locale of ["en", "id"] as const) {
    test(`CMS editor distinguishes browser recovery, server drafts and live publication (${locale})`, async ({ context, page, baseURL }, testInfo) => {
        const copy = locale === "en" ? {
            published: "Published", draft: "Draft", unsaved: "Changes are not saved to the server.",
            saved: "Current content is saved on the server.", staged: "A draft is saved on the server. The live version has not changed.",
            browser: "Recovery copy saved in this browser. These changes are not saved to the server.",
            live: "The published version is live.",
        } : {
            published: "Diterbitkan", draft: "Draf", unsaved: "Perubahan belum tersimpan ke server.",
            saved: "Konten saat ini tersimpan di server.", staged: "Draf tersimpan di server. Versi publik belum berubah.",
            browser: "Salinan pemulihan tersimpan di browser ini. Perubahan ini belum tersimpan ke server.",
            live: "Versi yang diterbitkan sedang tampil di situs publik.",
        };
        const errors: string[] = [];
        const originalViewport = page.viewportSize()!;
        page.on("pageerror", (error) => errors.push(error.message));
        await context.route(/^https?:\/\//, (route) =>
            new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort(),
        );
        await page.addInitScript((value) => localStorage.setItem("tnl-locale", value), locale);
        await page.route("**/api/auth/me", (route) => route.fulfill({ json: {
            id: "cms-fixture-editor", name: "CMS browser fixture", email: "cms@example.test", role: "editor", divisions: [],
        } }));
        const item = {
            id: "editor-fixture", title: "Saved event draft for the laboratory programme with a long descriptive title ".repeat(4).trim(), title_id: "Draf acara tersimpan",
            status: "draft", live_status: "published", has_draft: true, type: "training", modules: [],
        };
        const payloads: Record<string, unknown>[] = [];
        let releaseSave!: () => void;
        const saveGate = new Promise<void>((resolve) => { releaseSave = resolve; });
        await page.route("**/api/admin/content/events/editor-fixture", async (route) => {
            if (route.request().method() !== "PATCH") return route.fulfill({ json: item });
            const payload: Record<string, unknown> = route.request().postDataJSON();
            payloads.push(payload);
            if (payloads.length === 1) return route.fulfill({ status: 503, json: { detail: "Intentional save fixture failure" } });
            if (payloads.length === 2) await saveGate;
            if (payload.save_as_draft) {
                Object.assign(item, payload, { status: "draft", has_draft: true });
                delete (item as Record<string, unknown>).save_as_draft;
            } else {
                Object.assign(item, payload, { live_status: payload.status, has_draft: false });
            }
            return route.fulfill({ json: item });
        });
        await page.goto("admin/content/events/editor-fixture");
        const title = page.getByTestId("content-field-title");
        await expect(title).toHaveValue(item.title);
        for (const width of [320, 768, 1200]) {
            await page.setViewportSize({ width, height: 700 });
            const toolbar = await page.getByTestId("content-editor-bar").boundingBox();
            expect(toolbar!.height, "long-title editor toolbar height").toBeLessThanOrEqual(240);
            expect(await page.getByTestId("admin-main-scroll").evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
        }
        await page.setViewportSize(originalViewport);
        const state = page.getByTestId("content-save-status");
        const publication = page.getByTestId("content-publication-summary");
        await expect(page.getByTestId("content-editor-status")).toHaveText(copy.published);
        await expect(state).toHaveText(copy.saved);
        await expect(publication).toHaveText(copy.staged);
        await page.clock.install();
        await title.fill("First local edit");
        await expect(state).toHaveText(copy.unsaved);
        await page.getByTestId("content-editor-more-actions").click();
        await expect(page.getByTestId("content-publish-saved-button")).toBeDisabled();
        await page.keyboard.press("Escape");
        await page.clock.fastForward(5100);
        await expect(page.getByTestId("content-autosave-indicator")).toHaveText(copy.browser);
        await expect(page.getByTestId("content-autosave-indicator")).toBeVisible();
        expect(await page.getByTestId("content-autosave-indicator").getAttribute("role")).toBeNull();
        await title.fill("Submitted draft");
        await expect(page.getByTestId("content-autosave-indicator")).toHaveCount(0);
        await page.clock.fastForward(5100);
        await expect(page.getByTestId("content-autosave-indicator")).toBeVisible();
        await page.getByTestId("content-save-button").focus();
        await page.keyboard.press("Enter");
        await expect(page.getByTestId("content-save-error")).toContainText("Intentional save fixture failure");
        await expect(page.getByTestId("content-editor-status")).toHaveText(copy.published);
        const errorLink = page.getByTestId("content-save-error-link");
        await expect(errorLink).toBeVisible();
        await errorLink.click();
        await expect(errorLink).toBeFocused();
        const errorBox = await page.getByTestId("content-save-error").boundingBox();
        const barBox = await page.getByTestId("content-editor-bar").boundingBox();
        expect(errorBox!.y).toBeGreaterThanOrEqual(barBox!.y + barBox!.height);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
        const errorAccessibility = await new AxeBuilder({ page })
            .include('[data-testid="content-editor-bar"]')
            .include('[data-testid="content-save-error"]')
            .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
            .analyze();
        expect(errorAccessibility.violations, JSON.stringify(errorAccessibility.violations, null, 2)).toEqual([]);
        for (const width of [390, 1024]) {
            await page.setViewportSize({ width, height: 900 });
            expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
        }
        await page.setViewportSize(originalViewport);
        await errorLink.click();
        await page.screenshot({ path: testInfo.outputPath("cms-editor-save-error.png") });
        await page.getByTestId("content-save-retry").click();
        await expect(state).toHaveAttribute("aria-busy", "true");
        await title.fill("Typed while saving");
        await expect(page.getByTestId("content-editor-status")).toHaveText(copy.published);
        releaseSave();
        await expect(state).toHaveAttribute("aria-busy", "false");
        await expect(title).toHaveValue("Typed while saving");
        await expect(title).toBeFocused();
        await expect(state).toHaveText(copy.unsaved);
        await expect(publication).toHaveText(copy.staged);
        await page.getByTestId("content-editor-more-actions").click();
        await expect(page.getByTestId("content-publish-saved-button")).toBeDisabled();
        await page.keyboard.press("Escape");
        await page.getByTestId("content-save-button").click();
        await expect(state).toHaveText(copy.saved);
        await expect(page.getByTestId("content-save-error")).toHaveCount(0);
        await expect(page.getByTestId("content-autosave-indicator")).toHaveCount(0);
        expect(payloads[1]).toMatchObject({ title: "Submitted draft", save_as_draft: true });
        expect(payloads[2]).toMatchObject({ title: "Typed while saving", save_as_draft: true });
        await page.getByTestId("content-editor-more-actions").click();
        await page.getByTestId("content-publish-saved-button").click();
        await expect(publication).toHaveText(copy.live);
        expect(payloads[3]).toEqual({ status: "published" });
        await page.getByTestId("content-editor-more-actions").click();
        await page.getByTestId("content-unpublish-button").click();
        await expect(page.getByTestId("content-editor-status")).toHaveText(copy.draft);
        expect(payloads[4]).toEqual({ status: "draft" });
        const result = await new AxeBuilder({ page })
            .include('[data-testid="content-editor-bar"]')
            .include('[data-testid="content-save-status"]')
            .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
            .analyze();
        expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
        for (const width of [390, 1024]) {
            await page.setViewportSize({ width, height: 900 });
            expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
        }
        await page.setViewportSize(originalViewport);
        await page.getByTestId("content-save-status").evaluate((element) => element.scrollIntoView({ block: "center" }));
        await page.screenshot({ path: testInfo.outputPath("cms-editor-saved.png") });
        expect(errors).toEqual([]);
    });
}
