import { expect, test, type Page } from "@playwright/test";

async function fixture(page: Page, locale: "en" | "id") {
    let document = { id: "editor-page", slug: "editor-page", title: "CMS safety page", title_id: "Halaman aman CMS", status: "draft", is_system: false,
        meta_description: "Current search description", meta_description_id: "Deskripsi saat ini", created_at: "2026-12-04T00:00:00Z", updated_at: "2026-12-04T00:00:00Z",
        blocks: [{ id: "a", type: "rich_text", hidden: false, props: { heading: "First block", heading_id: "Blok pertama" } }, { id: "b", type: "rich_text", hidden: false, props: { heading: "Second block", heading_id: "Blok kedua" } }] };
    await page.addInitScript((language) => { if (!localStorage.getItem("tnl-locale")) localStorage.setItem("tnl-locale", language); }, locale);
    await page.route("**/api/**", async (route) => {
        const path = new URL(route.request().url()).pathname.slice(4);
        if (path === "/auth/me") return route.fulfill({ json: { id: "cms-editor-fixture", name: "CMS fixture", role: "editor", email: "editor@example.test", divisions: [], active: true } });
        if (path === "/admin/pages") return route.fulfill({ json: { items: [document], total: 1 } });
        if (path === "/admin/pages/editor-page/revisions") return route.fulfill({ json: { items: [{ id: "rev1", saved_at: "2026-12-01T00:00:00Z", saved_by: "Fixture editor", block_count: 2 }], total: 1 } });
        if (path.endsWith("/revisions/rev1/restore")) {
            document = { ...document, title: "Restored page title", title_id: "Judul halaman pulihan", meta_description: "Restored search description", meta_description_id: "Deskripsi pulihan" };
            return route.fulfill({ json: document });
        }
        if (path === "/admin/pages/editor-page") return route.fulfill({ json: document });
        if (path === "/admin/saved-blocks") return route.fulfill({ json: { items: [], total: 0 } });
        if (path === "/public/settings") return route.fulfill({ json: { site_title: "TNL", theme: {}, seo: {}, contact: {}, social: {}, announcement: { enabled: false } } });
        return route.fulfill({ status: 404, json: { detail: "Unknown fixture endpoint" } });
    });
}
async function openBuilder(page: Page) {
    await page.goto("/admin/pages");
    await page.getByTestId("page-card-editor-page").click();
    await expect(page.getByTestId("page-builder-editor-page")).toBeVisible();
}
async function dialog(page: Page, accept: boolean, act: () => Promise<unknown>) {
    const response = page.waitForEvent("dialog").then(async (value) => { expect(value.type()).toBe("confirm"); await (accept ? value.accept() : value.dismiss()); });
    await Promise.all([response, act()]);
}

for (const locale of ["en", "id"] as const) {
    test(`CMS protects dirty block changes, restores metadata, and fits the viewport (${locale})`, async ({ page }, info) => {
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await fixture(page, locale);
        await openBuilder(page);
        await page.getByTestId("block-edit-a").click();
        const raw = page.locator("#props-raw-a");
        await page.getByText(locale === "id" ? "Lanjutan: JSON Mentah" : "Advanced: Raw JSON", { exact: true }).click();
        await raw.fill('{"heading":"Unsaved first block"}');
        await dialog(page, false, () => page.getByTestId("block-edit-b").click());
        await expect(raw).toHaveValue('{"heading":"Unsaved first block"}');
        expect(await page.evaluate(() => { const event = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; })).toBe(true);
        await dialog(page, true, () => page.getByTestId("block-edit-b").click());
        await expect(page.locator("#props-raw-b")).toHaveValue(/Second block/);
        const toggle = page.getByTestId("block-props-b-raw-toggle");
        await expect(toggle).toContainText(locale === "id" ? "JSON mentah" : "Raw JSON");
        await expect(page.getByTestId("block-props-b-add-custom")).toContainText(locale === "id" ? "Tambah properti" : "Add Property");
        await toggle.click();
        await expect(toggle).toContainText(locale === "id" ? "Editor visual" : "Visual Editor");
        await page.getByTestId("block-props-b-raw-textarea").fill("[]");
        await expect(page.getByRole("alert")).toContainText(locale === "id" ? "Properti harus berupa objek JSON" : "Properties must be a JSON object");
        await expect(page.getByTestId("block-props-save-b")).toBeDisabled();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
        await page.getByTestId("page-more-actions").click();
        await page.getByTestId("page-revisions-button").click();
        await page.getByTestId("revision-restore-rev1").click();
        await dialog(page, true, () => page.getByTestId("revision-restore-rev1-confirm").click());
        await expect(page.getByTestId("page-builder-title")).toHaveText("Restored page title");
        await page.locator("summary").filter({ hasText: locale === "id" ? "Detail halaman" : "Page details" }).click();
        await expect(page.locator("#page-title-en")).toHaveValue("Restored page title");
        await expect(page.locator("#page-description-id")).toHaveValue("Deskripsi pulihan");
        await expect(page.getByTestId("block-props-save-b")).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
        await page.screenshot({ path: info.outputPath(`cms-editor-${locale}.png`), fullPage: true });
        expect(errors).toEqual([]);
    });

    test(`CMS recovery survives history navigation and keeps invalid JSON (${locale})`, async ({ page }) => {
        await fixture(page, locale);
        await page.goto("/admin/pages");
        await page.goto("/admin/pages?selected=editor-page");
        await page.getByTestId("block-edit-a").click();
        await page.getByTestId("block-props-a-raw-toggle").click();
        await page.getByTestId("block-props-a-raw-textarea").fill("{unfinished");
        await expect.poll(() => page.evaluate(() => sessionStorage.getItem("tnl-page-recovery:cms-editor-fixture:editor-page"))).toContain("{unfinished");
        const departing = page.waitForEvent("dialog").then(async (value) => { expect(value.type()).toBe("beforeunload"); await value.accept(); });
        await Promise.all([departing, page.goBack()]);
        await expect(page.getByTestId("pages-list-page")).toBeVisible();
        await page.getByTestId("page-card-editor-page").click();
        await page.getByTestId("page-recovery-restore").click();
        await expect(page.getByTestId("block-props-a-raw-textarea")).toHaveValue("{unfinished");
        await expect(page.getByTestId("block-props-save-a")).toBeDisabled();
    });
}
