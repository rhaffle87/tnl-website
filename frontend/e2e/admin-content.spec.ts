import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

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

        await page.getByTestId("content-toggle-publish-staged").click();
        await expect(page.getByTestId("content-status-staged")).toHaveText(copy.draft);
        await expect(page.getByTestId("content-toggle-publish-staged")).toBeEnabled();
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
        await page.getByTestId("bulk-delete-button").click();
        await page.getByTestId("bulk-delete-button-confirm").click();
        await expect(page.getByTestId("content-count")).toHaveText(`50 ${copy.of} 50`);
        await expect(page.getByTestId("content-row-live-0")).toHaveCount(0);
        await expect(page.getByTestId("content-row-live-1")).toHaveCount(0);
        await expect(page.getByTestId("content-row-staged")).toHaveCount(1);
        await expect(page.getByTestId("content-bulk-bar")).toHaveCount(0);

        await page.getByTestId("content-delete-unpublished").click();
        await page.getByTestId("content-delete-unpublished-confirm").click();
        await expect(page.getByTestId("content-count")).toHaveText(`49 ${copy.of} 49`);
        await expect(page.getByTestId("content-row-unpublished")).toHaveCount(0);
        await expect(page.getByTestId("content-row-staged")).toHaveCount(1);

        await page.getByTestId("content-tab-published").click();
        await expect(page.getByTestId("content-count")).toHaveText(`48 ${copy.of} 48`);
        await page.getByTestId("content-select-live-2").check();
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
    await page.getByTestId("content-toggle-publish-member").click();
    await expect(page.getByTestId("content-status-member")).toHaveText("Draft");
    await expect(page.getByTestId("content-toggle-publish-member")).toBeEnabled();
    await page.getByTestId("content-toggle-publish-member").click();
    await expect(page.getByTestId("content-status-member")).toHaveText("Published");
    await expect(page.getByTestId("content-toggle-publish-member")).toBeEnabled();
    expect(payloads).toEqual([{ published: false }, { published: true }]);
    expect(member.status).toBe("active");
    await expect(page.getByTestId("content-draft-member")).toHaveCount(0);
});
