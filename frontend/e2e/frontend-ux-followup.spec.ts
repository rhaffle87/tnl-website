import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const locale of ["en", "id"] as const) {
    test(`long event portal form keeps controls reachable and focuses errors (${locale})`, async ({ context, page, baseURL }, info) => {
        await context.route(/^https?:\/\//, route => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        const event = {
            id: "ux-followup", slug: "ux-followup", title: "Accessible programme registration",
            title_id: "Pendaftaran program yang aksesibel", status: "published", type: "workshop",
            description: "An isolated browser fixture.", registration_state: "open", event_status: "upcoming",
            start_date: "2099-01-01", registration_open: true, capacity: 40,
            modules: [], contacts: [], documentation: [], poster_urls: [],
            registration_policy: {
                revision: "a".repeat(64),
                notice: {
                    en: { label: "I agree to the event registration policy", detail: "Use my information to manage this isolated programme registration." },
                    id: { label: "Saya menyetujui kebijakan pendaftaran acara", detail: "Gunakan informasi saya untuk mengelola pendaftaran program pengujian ini." },
                },
            },
            form_fields: [
                { label: "Full name", type: "text", required: true, options: [] },
                { label: "Email", type: "email", required: true, options: [] },
                ...Array.from({ length: 12 }, (_, i) => ({ label: `Programme question ${i + 1}`, type: "textarea", required: false, options: [] })),
            ],
        };
        await page.route("**/api/public/events", route => route.fulfill({ json: [event] }));
        await page.route("**/api/public/events/ux-followup", route => route.fulfill({ json: event }));
        await page.route("**/api/public/pages/activity", route => route.fulfill({ json: {
            slug: "activity", status: "published", blocks: [
                { id: "activity-intro", type: "inner_hero", props: { title: "Laboratory activities", title_id: "Kegiatan laboratorium" }, hidden: false },
                { id: "activity-collection", type: "activity_tabs", props: {}, hidden: false },
            ],
        } }));
        for (const resource of ["activities", "projects", "practicum", "equipment"]) {
            await page.route(`**/api/public/${resource}*`, route => route.fulfill({ json: [] }));
        }
        let submissions = 0;
        let submittedBody = "";
        await page.route("**/api/registrations/ux-followup", route => {
            submissions++;
            submittedBody = route.request().postData() ?? "";
            return route.fulfill({ status: 422, json: { detail: { missing: ["Full name"] } } });
        });
        await page.goto("activity?tab=events");
        const portalLink = page.getByTestId("event-portal-link-ux-followup");
        await expect(portalLink).toBeVisible();
        await portalLink.focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/\/activity\/events\/ux-followup$/);
        const trigger = page.getByTestId("event-register-button-ux-followup");
        await expect(trigger).toBeVisible();
        await expect(trigger).toHaveAttribute("href", "#form-section");
        await trigger.focus();
        await page.keyboard.press("Enter");
        const form = page.getByTestId("registration-form");
        await expect(form).toBeVisible();
        await expect(page.locator("#form-section")).toBeFocused();
        await expect(page.getByRole("dialog")).toHaveCount(0);
        const viewport = page.viewportSize()!;
        expect(await form.evaluate(node => node.getBoundingClientRect().height > window.innerHeight)).toBe(true);
        const name = page.getByLabel("Full name", { exact: false });
        const submit = page.getByTestId("registration-submit-button");
        for (const width of [320, 768, 1024, viewport.width]) {
            await page.setViewportSize({ width, height: viewport.height });
            expect(await page.evaluate(expectedWidth => document.documentElement.scrollWidth <= expectedWidth + 1, width)).toBe(true);
            const bounds = await form.boundingBox();
            expect(bounds).not.toBeNull();
            expect(bounds!.x).toBeGreaterThanOrEqual(0);
            expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
            await name.focus();
            await expect(name).toBeInViewport();
            await submit.focus();
            await expect(submit).toBeInViewport();
            const target = await submit.boundingBox();
            expect(target!.width).toBeGreaterThanOrEqual(44);
            expect(target!.height).toBeGreaterThanOrEqual(44);
        }
        await trigger.focus();
        await page.keyboard.press("Enter");
        await expect(page.locator("#form-section")).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(name).toBeFocused();
        await page.getByLabel("Email", { exact: false }).fill("browser-fixture@example.test");
        const consent = page.getByTestId("registration-consent-checkbox");
        await consent.focus();
        await page.keyboard.press("Space");
        await expect(consent).toBeChecked();
        expect(await consent.locator("..").evaluate(node => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
        await submit.focus();
        await expect(submit).toBeInViewport();
        await page.keyboard.press("Enter");
        const errors = page.getByTestId("registration-errors");
        await expect(errors).toContainText("Full name");
        await expect(name).toHaveAttribute("aria-invalid", "true");
        await expect(name).toBeFocused();
        await expect(name).toBeInViewport();
        expect(submissions).toBe(1);
        expect(submittedBody).toContain(`name="consent_policy_revision"\r\n\r\n${event.registration_policy.revision}`);
        expect(submittedBody).toContain(`name="consent_locale"\r\n\r\n${locale}`);
        const axe = await new AxeBuilder({ page }).include('[data-testid="registration-form"]').withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(axe.violations, JSON.stringify(axe.violations, null, 2)).toEqual([]);
        await page.screenshot({ path: info.outputPath("long-registration-error.png") });
        const back = page.getByTestId("event-detail-back");
        await back.focus();
        await page.keyboard.press("Enter");
        await expect(page).toHaveURL(/\/activity\?tab=events$/);
        await expect(portalLink).toBeVisible();
    });
}
