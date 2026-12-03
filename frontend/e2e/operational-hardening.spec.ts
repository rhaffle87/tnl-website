import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const fallback = JSON.parse(readFileSync(new URL("../../backend/policies/registration-fallback.json", import.meta.url), "utf8"));
const revision = "a".repeat(64);
const notice = {
    en: { label: "Archived consent in English", detail: "Archived scope in English" },
    id: { label: "Persetujuan yang diarsipkan", detail: "Cakupan yang diarsipkan" },
};

test.beforeEach(async ({ page, context, baseURL }) => {
    await context.route(/^https?:\/\//, route => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
    await page.addInitScript(() => {
        (window as typeof window & { cspViolations: string[] }).cspViolations = [];
        document.addEventListener("securitypolicyviolation", e => {
            (window as typeof window & { cspViolations: string[] }).cspViolations.push(e.violatedDirective);
        });
    });
    await page.route("**/*", async route => {
        if (route.request().resourceType() !== "document") return route.fallback();
        const response = await route.fetch();
        await route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": "default-src 'self'; script-src 'self'; script-src-attr 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'" } });
    });
});

for (const locale of ["en", "id"] as const) {
    for (const slug of ["privacy", "terms"] as const) {
        test(`pinned ${slug} policy matches rendered fallback (${locale})`, async ({ page }) => {
            await page.addInitScript(l => localStorage.setItem("tnl-locale", l), locale);
            await page.goto(slug);
            const root = page.getByTestId(`${slug}-page`);
            await expect(root).toBeVisible();
            const actual = await root.locator("section[id]").evaluateAll(sections => sections.map(s => ({ id: s.id, text: (s as HTMLElement).innerText.replace(/\r/g, "").trim() })));
            expect(actual).toEqual(fallback.documents[slug][locale].sections);
            expect(await page.evaluate(() => (window as typeof window & { cspViolations: string[] }).cspViolations)).toEqual([]);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        });
    }
    test(`archived notice and original policy remain readable (${locale})`, async ({ page }) => {
        await page.addInitScript(l => localStorage.setItem("tnl-locale", l), locale);
        await page.route(`**/api/public/consent-policies/${revision}`, route => route.fulfill({ json: {
            revision, payload: { fallback, notice, cms_supplements: { privacy: { title: "CMS page title", title_id: "Judul laman CMS", blocks: [
                { id: "hero", type: "inner_hero", props: { title: "Archived CMS hero", title_id: "Hero CMS yang diarsipkan", description: "Original CMS scope", description_id: "Cakupan CMS asli" } },
            ] } } },
        } }));
        await page.goto(`privacy?revision=${revision}`);
        const archive = page.getByTestId("archived-consent-policy");
        await expect(archive.getByText(notice[locale].label, { exact: true })).toBeVisible();
        await expect(archive.getByRole("heading", { name: locale === "id" ? "Hero CMS yang diarsipkan" : "Archived CMS hero", exact: true })).toBeVisible();
        await expect(archive.getByText(locale === "id" ? "Cakupan CMS asli" : "Original CMS scope", { exact: true })).toBeVisible();
        await expect(archive.getByRole("heading", { name: fallback.documents.terms[locale].title, exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        expect(await page.evaluate(() => (window as typeof window & { cspViolations: string[] }).cspViolations)).toEqual([]);
    });
}

test("external theme bootstrap runs with strict script CSP", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("tnl-theme", "dark"));
    await page.route("**/theme-bootstrap.js", async route => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()) + "\nwindow.__themeBootstrapDark = document.documentElement.classList.contains('dark');" });
    });
    await page.goto("admin/login");
    await expect(page.getByTestId("login-email-input")).toBeVisible();
    await expect(page.locator('script[src$="theme-bootstrap.js"]')).toHaveCount(1);
    expect(await page.evaluate(() => (window as typeof window & { __themeBootstrapDark: boolean }).__themeBootstrapDark)).toBe(true);
    expect(await page.evaluate(() => (window as typeof window & { cspViolations: string[] }).cspViolations)).toEqual([]);
});
