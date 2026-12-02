import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const locale of ["en", "id"] as const) {
    test(`long registration dialog keeps controls reachable and focuses errors (${locale})`, async ({ context, page, baseURL }, info) => {
        await context.route(/^https?:\/\//, route => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        const event = {
            id: "ux-followup", slug: "ux-followup", title: "Accessible programme registration",
            title_id: "Pendaftaran program yang aksesibel", status: "published", type: "workshop",
            description: "An isolated browser fixture.", registration_state: "open", event_status: "upcoming",
            start_date: "2099-01-01", registration_open: true, capacity: 40,
            modules: [], contacts: [], documentation: [], poster_urls: [],
            form_fields: [
                { label: "Full name", type: "text", required: true, options: [] },
                { label: "Email", type: "email", required: true, options: [] },
                ...Array.from({ length: 12 }, (_, i) => ({ label: `Programme question ${i + 1}`, type: "textarea", required: false, options: [] })),
            ],
        };
        await page.route("**/api/public/events", route => route.fulfill({ json: [event] }));
        await page.route("**/api/public/pages/activity", route => route.fulfill({ json: { slug: "activity", status: "published", blocks: [] } }));
        for (const resource of ["activities", "projects", "practicum", "equipment"]) {
            await page.route(`**/api/public/${resource}*`, route => route.fulfill({ json: [] }));
        }
        let submissions = 0;
        await page.route("**/api/registrations/ux-followup", route => {
            submissions++;
            return route.fulfill({ status: 422, json: { detail: { missing: ["Full name"] } } });
        });
        await page.goto("activity?tab=events");
        const trigger = page.getByTestId("event-register-button-ux-followup");
        await expect(trigger).toBeVisible();
        await trigger.focus();
        await page.keyboard.press("Enter");
        const dialog = page.getByTestId("registration-dialog");
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole("heading", { level: 1 })).toBeFocused();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        const scroll = page.getByTestId("registration-dialog-scroll");
        expect(await scroll.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true);
        const viewport = page.viewportSize()!;
        for (const width of [320, 768, 1024, viewport.width]) {
            await page.setViewportSize({ width, height: viewport.height });
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
            await expect(page.getByTestId("registration-close-button")).toBeInViewport();
        }
        await page.keyboard.press("Tab");
        await expect(page.getByTestId("registration-close-button")).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(page.getByLabel("Full name", { exact: false })).toBeFocused();
        await page.getByLabel("Email", { exact: false }).fill("browser-fixture@example.test");
        await page.getByTestId("registration-consent-checkbox").check();
        const submit = page.getByTestId("registration-submit-button");
        await submit.focus();
        await expect(submit).toBeInViewport();
        await page.keyboard.press("Enter");
        const errors = page.getByTestId("registration-errors");
        await expect(errors).toContainText("Full name");
        const name = page.getByLabel("Full name", { exact: false });
        await expect(name).toHaveAttribute("aria-invalid", "true");
        await expect(name).toBeFocused();
        await expect(name).toBeInViewport();
        expect(submissions).toBe(1);
        const axe = await new AxeBuilder({ page }).include('[data-testid="registration-dialog"]').withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(axe.violations, JSON.stringify(axe.violations, null, 2)).toEqual([]);
        await page.screenshot({ path: info.outputPath("long-registration-error.png") });
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(trigger).toBeFocused();
    });
}
