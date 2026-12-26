import { expect, test } from "@playwright/test";

/**
 * Layout gates. Every assertion is measured in a real layout engine — the
 * crushed media picker (Image 4) was invisible to jsdom because jsdom reports
 * zero-size boxes for everything.
 *
 * Sizes are read from offsetWidth/offsetHeight (layout truth, immune to any
 * ancestor transform), and containment compares a child's rect against the
 * modal's rect — both scale together, so the comparison holds either way.
 */

async function settle(page: import("@playwright/test").Page) {
    // Let the enter animation finish so we measure the final box, not a frame.
    await page
        .waitForFunction(() => {
            const modal = document.querySelector('[data-testid="media-picker-modal"]');
            if (!modal) return true;
            const t = getComputedStyle(modal).transform;
            return t === "none" || t.startsWith("matrix(1,") || t.startsWith("matrix3d(1,");
        }, null, { timeout: 4000 })
        .catch(() => undefined);
    await page.waitForTimeout(150);
}

test.beforeEach(async ({ page }) => {
    // Pin the locale so the CMS copy assertions are deterministic.
    await page.addInitScript(() => {
        try {
            localStorage.setItem("tnl-locale", "en");
        } catch {
            /* ignore */
        }
    });
});

test.describe("Brand header geometry", () => {
    for (const [locale, theme] of [["en", "light"], ["en", "dark"], ["id", "light"], ["id", "dark"]] as const) {
        test(`${locale}, ${theme}: keeps the brand aligned and unwrapped across resize and scroll`, async ({ page }, testInfo) => {
            const pageErrors: string[] = [];
            page.on("pageerror", (error) => pageErrors.push(error.message));
            await page.addInitScript((mode) => localStorage.setItem("tnl-theme", mode), theme);
            await page.goto("/geom.html?only=header");
            const header = page.getByTestId("site-header");
            await expect(header).toBeVisible();
            if (locale === "id") await page.getByTestId("language-toggle-button").click();
            if (theme === "dark") await expect(page.locator("html")).toHaveClass(/dark/);
            else await expect(page.locator("html")).not.toHaveClass(/dark/);
            await page.evaluate(() => document.fonts.ready);

            for (const width of [1440, 1280, 1279, 1024, 768, 767, 640, 400, 375]) {
                await page.setViewportSize({ width, height: 900 });
                for (const scrollY of [0, 64, 0]) {
                    await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), scrollY);
                    if (scrollY) await expect(header).toHaveAttribute("data-scrolled", "true");
                    else await expect(header).not.toHaveAttribute("data-scrolled");
                    const layout = await header.evaluate((element) => {
                        const row = element.querySelector<HTMLElement>(".signal-header-row")!;
                        const brand = element.querySelector<HTMLElement>(".signal-brand")!;
                        const copy = element.querySelector<HTMLElement>(".signal-brand-copy")!;
                        const title = element.querySelector<HTMLElement>(".signal-brand-title")!;
                        const meta = element.querySelector<HTMLElement>(".signal-brand-meta")!;
                        const mark = element.querySelector<HTMLElement>(".signal-brand-mark")!;
                        const controls = element.querySelector<HTMLElement>(".signal-header-controls")!;
                        const nav = element.querySelector<HTMLElement>(".signal-main-nav")!;
                        const rb = row.getBoundingClientRect();
                        const bb = brand.getBoundingClientRect();
                        const cb = copy.getBoundingClientRect();
                        const mb = mark.getBoundingClientRect();
                        const next = getComputedStyle(nav).display === "none" ? controls : nav;
                        return {
                            rowHeight: rb.height,
                            brandPaddingTop: bb.top - rb.top,
                            brandPaddingBottom: rb.bottom - bb.bottom,
                            titleLines: title.getBoundingClientRect().height / parseFloat(getComputedStyle(title).lineHeight),
                            titleOverflow: title.scrollWidth - title.clientWidth,
                            metaOverflow: meta.scrollWidth - meta.clientWidth,
                            copyHeight: cb.height,
                            markHeight: mark.offsetHeight,
                            centerDifference: Math.abs(cb.top + cb.height / 2 - mb.top - mb.height / 2),
                            nextGap: next.getBoundingClientRect().left - bb.right,
                            dividerHeight: getComputedStyle(nav, "::before").height,
                            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                        };
                    });
                    const context = `${locale}, ${width}px, scroll ${scrollY}: ${JSON.stringify(layout)}`;
                    expect(layout.titleLines, context).toBeLessThanOrEqual(1.05);
                    expect(layout.titleOverflow, context).toBeLessThanOrEqual(1);
                    expect(layout.metaOverflow, context).toBeLessThanOrEqual(1);
                    expect(layout.copyHeight, context).toBeLessThanOrEqual(38);
                    expect(layout.rowHeight, context).toBe(72);
                    expect(layout.markHeight, context).toBe(36);
                    expect(layout.brandPaddingTop, context).toBeGreaterThanOrEqual(12);
                    expect(Math.abs(layout.brandPaddingTop - layout.brandPaddingBottom), context).toBeLessThanOrEqual(1);
                    expect(layout.centerDifference, context).toBeLessThanOrEqual(1);
                    expect(layout.nextGap, context).toBeGreaterThanOrEqual(8);
                    if (width >= 1280) {
                        expect(layout.nextGap, context).toBeLessThanOrEqual(16);
                        expect(layout.dividerHeight, context).toBe("24px");
                    }
                    expect(layout.overflow, context).toBeLessThanOrEqual(1);
                    await expect(header.locator(width >= 768 ? ".signal-brand-title-full" : ".signal-brand-title-compact")).toBeVisible();
                }
                if (testInfo.project.name === "desktop" && [375, 1280, 1440].includes(width)) {
                    const name = `header-${locale}-${theme}-${width}`;
                    const path = testInfo.outputPath(`${name}.png`);
                    await header.screenshot({ path });
                    await testInfo.attach(name, { path, contentType: "image/png" });
                }
            }
            expect(pageErrors).toEqual([]);
        });
    }
});

test.describe("Signal hero motion", () => {
    test("stays within the viewport and honors reduced-motion preference", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await page.goto("/geom.html?only=hero");
        await expect(page.locator('[data-testid="hero-network-illustration"]')).toBeVisible();
        const caption = page.locator(".signal-hero-figure figcaption");
        await expect(caption).toBeVisible();
        await expect(caption).toContainText("not live telemetry");
        await expect(page.getByTestId("hero-title")).toHaveText("Connected research");

        const overflowByWidth = [];
        for (const width of [390, 1024, 1440]) {
            await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
            overflowByWidth.push(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth));
        }
        expect(overflowByWidth).toEqual([0, 0, 0]);

        const defaultMotion = await page.evaluate(() => ({
            nodeCount: document.querySelectorAll(".signal-network-node").length,
            links: getComputedStyle(document.querySelector(".signal-network-links")!).animationName,
            wave: getComputedStyle(document.querySelector(".signal-network-wave")!).animationName,
            word: getComputedStyle(document.querySelector(".signal-word > span")!).animationName,
            firstNode: getComputedStyle(document.querySelector(".signal-network-node")!).animationName,
        }));
        expect(defaultMotion.nodeCount).toBe(8);
        expect(defaultMotion.links).toBe("signal-trace");
        expect(defaultMotion.wave).toBe("signal-trace");
        expect(defaultMotion.word).toBe("signal-word-rise");
        expect(defaultMotion.firstNode).toBe("signal-network-node-in");

        await page.emulateMedia({ reducedMotion: "reduce" });
        const reducedMotion = await page.evaluate(() => ({
            links: getComputedStyle(document.querySelector(".signal-network-links")!).animationName,
            wave: getComputedStyle(document.querySelector(".signal-network-wave")!).animationName,
            word: getComputedStyle(document.querySelector(".signal-word > span")!).animationName,
            wordTransform: getComputedStyle(document.querySelector(".signal-word > span")!).transform,
            node: getComputedStyle(document.querySelector(".signal-network-node")!).animationName,
            nodeOpacity: getComputedStyle(document.querySelector(".signal-network-node")!).opacity,
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }));
        expect(reducedMotion.links).toBe("none");
        expect(reducedMotion.wave).toBe("none");
        expect(reducedMotion.word).toBe("none");
        expect(reducedMotion.wordTransform).toBe("none");
        expect(reducedMotion.node).toBe("none");
        expect(reducedMotion.nodeOpacity).toBe("1");
        expect(reducedMotion.overflow).toBeLessThanOrEqual(1);
    });
});

test.describe("Editorial motion visibility", () => {
    test("signal-pop-scroll: preserves resting content, pops out on exit, reverses on scroll back, and honors reduced motion", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await page.goto("/geom.html?only=member-modal");
        const section = page.getByTestId("head-of-lab-banner");
        await expect(section).toBeVisible();
        await section.evaluate((el) => {
            delete el.dataset.revealState;
            el.classList.remove("tnl-scroll-reveal");
            el.classList.add("signal-pop-scroll");
        });
        await page.evaluate(() => {
            const spacer = document.createElement("div");
            spacer.style.height = "300vh";
            document.body.appendChild(spacer);
            window.scrollTo({ top: 0, behavior: "instant" });
        });
        await expect.poll(() => section.evaluate(el => Number(getComputedStyle(el).opacity))).toBe(1);
        const supportsExit = await page.evaluate(() => CSS.supports("animation-timeline", "view()") && CSS.supports("animation-range", "entry"));
        await section.evaluate(el => {
            const box = el.getBoundingClientRect();
            window.scrollTo({ top: window.scrollY + box.top + box.height * .9, behavior: "instant" });
        });
        if (supportsExit) {
            await expect.poll(() => section.evaluate(el => Number(getComputedStyle(el).opacity))).toBeLessThan(0.9);
        } else {
            expect(await section.evaluate(el => Number(getComputedStyle(el).opacity))).toBe(1);
        }
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await expect.poll(() => section.evaluate(el => Number(getComputedStyle(el).opacity))).toBe(1);
        await section.evaluate(el => {
            const box = el.getBoundingClientRect();
            window.scrollTo({ top: window.scrollY + box.top + box.height * .9, behavior: "instant" });
        });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await expect.poll(() => section.evaluate(el => ({
            opacity: getComputedStyle(el).opacity,
            animation: getComputedStyle(el).animationName,
            translate: getComputedStyle(el).translate,
        }))).toEqual({ opacity: "1", animation: "none", translate: "none" });
    });

    test("clips media hover without moving layout and honors touch and reduced motion", async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "no-preference" });
        await page.goto("/geom.html?only=member-modal");
        const frame = page.getByTestId("head-of-lab-banner").locator(".signal-media-hover");
        const image = frame.locator("img");
        await expect(image).toBeVisible();
        const before = await frame.boundingBox();
        const fineHover = await page.evaluate(() => matchMedia("(hover: hover) and (pointer: fine)").matches);
        await frame.hover();
        const imageScale = () => image.evaluate(el => {
            const scale = getComputedStyle(el).scale;
            return scale === "none" ? 1 : Number(scale);
        });
        await expect.poll(imageScale).toBeCloseTo(fineHover ? 1.03 : 1, 2);
        expect(await frame.evaluate(el => getComputedStyle(el).overflow)).toBe("clip");
        const after = await frame.boundingBox();
        expect(after?.width).toBeCloseTo(before!.width, 1);
        expect(after?.height).toBeCloseTo(before!.height, 1);
        await page.mouse.move(0, 0);
        await expect.poll(imageScale).toBeCloseTo(1, 2);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await frame.hover();
        await expect.poll(() => image.evaluate(el => ({
            scale: getComputedStyle(el).scale,
            duration: getComputedStyle(el).transitionDuration,
        }))).toEqual({ scale: "1", duration: "0s" });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    });
});

test.describe("Media picker geometry", () => {
    test("desktop: widescreen modal, thumbnail cards stay >= 120px, nothing is clipped", async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== "desktop", "desktop project only");
        await page.goto("/geom.html?only=media");
        const modal = page.locator('[data-testid="media-picker-modal"]');
        await expect(modal).toBeVisible();
        await expect(page.locator('[data-testid^="media-item-"]').first()).toBeVisible();
        await settle(page);

        // The picker must be a widescreen browser, not the 384px squashed dialog.
        const layout = await modal.evaluate((el) => ({
            w: (el as HTMLElement).offsetWidth,
            h: (el as HTMLElement).offsetHeight,
            dataSize: el.getAttribute("data-dialog-size"),
            scrollW: el.scrollWidth,
            clientW: el.clientWidth,
        }));
        expect(layout.dataSize).toBe("media");
        expect(layout.w).toBeGreaterThanOrEqual(960);
        expect(layout.h).toBeGreaterThanOrEqual(560);
        expect(layout.scrollW).toBeLessThanOrEqual(layout.clientW + 1);

        // Header must stay on one row (it used to fold into two and collide with the close button).
        const header = page.locator('[data-testid="media-picker-modal"] > div').first();
        const headerBox = await header.boundingBox();
        expect(headerBox!.height).toBeLessThanOrEqual(72);

        // Thumbnails keep a real minimum size at every viewport.
        const cards = await page.locator('[data-testid^="media-item-"]').evaluateAll((els) =>
            els.filter((el) => el.getBoundingClientRect().width > 0).map((el) => ({
                w: (el as HTMLElement).offsetWidth,
                h: (el as HTMLElement).offsetHeight,
            }))
        );
        expect(cards.length).toBeGreaterThan(0);
        for (const card of cards) {
            expect(card.w).toBeGreaterThanOrEqual(120);
            expect(card.h).toBeGreaterThanOrEqual(120);
        }

        // Nothing may be pushed outside the modal: inspector + both footers.
        await page.locator('[data-testid="media-item-media-1"]').click();
        await settle(page);

        const containment = await page.evaluate(() => {
            const modalEl = document.querySelector('[data-testid="media-picker-modal"]') as HTMLElement;
            const mb = modalEl.getBoundingClientRect();
            const probe = (selector: string) => {
                const el = document.querySelector(selector) as HTMLElement | null;
                if (!el) return { selector, found: false, inside: false, w: 0 };
                const r = el.getBoundingClientRect();
                return {
                    selector,
                    found: true,
                    w: Math.round(r.width),
                    inside: r.right <= mb.right + 2 && r.bottom <= mb.bottom + 2 && r.width > 0,
                };
            };
            return [
                probe('[data-testid="media-picker-alt-input"]'),
                probe('[data-testid="media-picker-save-alt"]'),
                probe('[data-testid="media-picker-insert-button"]'),
                probe('[data-testid="media-picker-summary"]'),
            ];
        });
        for (const item of containment) {
            expect(item.found, `${item.selector} must exist`).toBe(true);
            expect(item.w, `${item.selector} must have a real width`).toBeGreaterThan(0);
            expect(item.inside, `${item.selector} must sit inside the modal bounds`).toBe(true);
        }

        // The primary action must be reachable and enabled once an asset is picked.
        const insert = page.locator('[data-testid="media-picker-insert-button"]');
        await expect(insert).toBeEnabled();
        await expect(insert).toContainText("Use Selected Image");
        await expect(page.locator('[data-testid="media-picker-summary"]')).toContainText("HFiuWsxaYAAP1.jpg");
    });

    test("desktop: upload tab exposes dropzone, folder, alt and auto-webp switch", async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== "desktop", "desktop project only");
        await page.goto("/geom.html?only=media");
        await page.locator('[data-testid="media-picker-tab-upload"]').click();
        await expect(page.locator('[data-testid="media-picker-dropzone"]')).toBeVisible();
        await expect(page.locator('[data-testid="media-picker-upload-folder"]')).toBeVisible();
        await expect(page.locator('[data-testid="media-picker-upload-alt"]')).toBeVisible();
        await expect(page.locator('[data-testid="media-picker-optimize-check"]')).toBeVisible();
        await expect(page.locator('[data-testid="media-picker-upload-submit"]')).toBeVisible();
    });

    test("mobile: the picker still fits the screen with no horizontal overflow", async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== "mobile", "mobile project only");
        await page.goto("/geom.html?only=media");
        const modal = page.locator('[data-testid="media-picker-modal"]');
        await expect(modal).toBeVisible();
        await expect(page.locator('[data-testid^="media-item-"]').first()).toBeVisible();
        await settle(page);

        const result = await page.evaluate(() => {
            const el = document.querySelector('[data-testid="media-picker-modal"]') as HTMLElement;
            const grid = document.querySelector('[data-testid="media-picker-grid"]') as HTMLElement;
            const cards = [...document.querySelectorAll('[data-testid^="media-item-"]')] as HTMLElement[];
            const r = el.getBoundingClientRect();
            const insert = document.querySelector('[data-testid="media-picker-insert-button"]') as HTMLElement;
            const ib = insert.getBoundingClientRect();
            return {
                viewport: { w: innerWidth, h: innerHeight },
                left: Math.round(r.left),
                right: Math.round(r.right),
                bottom: Math.round(r.bottom),
                gridOverflowsX: grid.scrollWidth > grid.clientWidth + 1,
                modalOverflowsX: el.scrollWidth > el.clientWidth + 1,
                minCardW: cards.length ? Math.min(...cards.map((c) => c.offsetWidth)) : 0,
                insertInside:
                    ib.right <= r.right + 2 && ib.bottom <= r.bottom + 2 && ib.width > 0 && ib.left >= r.left - 2,
            };
        });

        expect(result.left).toBeGreaterThanOrEqual(-1);
        expect(result.right).toBeLessThanOrEqual(result.viewport.w + 1);
        expect(result.bottom).toBeLessThanOrEqual(result.viewport.h + 1);
        expect(result.modalOverflowsX).toBe(false);
        expect(result.gridOverflowsX).toBe(false);
        expect(result.minCardW).toBeGreaterThanOrEqual(120);
        expect(result.insertInside).toBe(true);
    });
});

test.describe("Announcement popup", () => {
    test("modal style: three exit paths, honest CTA label, fits the viewport", async ({ page }) => {
        await page.goto("/geom.html?only=announcement");
        const popup = page.locator('[data-testid="announcement-popup"]');
        await expect(popup).toBeVisible({ timeout: 8000 });
        await expect(popup).toHaveAttribute("data-announcement-style", "modal");
        await expect(popup).toHaveAttribute("role", "dialog");
        await settle(page);

        // The label must come from the CMS, never a hardcoded "Register now".
        const cta = page.locator('[data-testid="announcement-cta-button"]');
        await expect(cta).toContainText("Latest news");
        await expect(cta).not.toContainText("Register now");
        await expect(cta).toHaveAttribute("href", "/news");

        // Exit path 1: the explicit close button.
        const close = page.locator('[data-testid="announcement-close-button"]');
        await expect(close).toBeVisible();
        const closeBox = await close.boundingBox();
        expect(closeBox!.width).toBeGreaterThanOrEqual(32);
        expect(closeBox!.height).toBeGreaterThanOrEqual(32);

        // Panel geometry.
        const panel = await page.evaluate(() => {
            const el = document.querySelector('[data-testid="announcement-popup"]') as HTMLElement;
            const surface = el.querySelector('div[class*="rounded-2xl"]') as HTMLElement;
            const r = surface.getBoundingClientRect();
            return {
                w: surface.offsetWidth,
                left: Math.round(r.left),
                right: Math.round(r.right),
                bottom: Math.round(r.bottom),
                viewport: { w: innerWidth, h: innerHeight },
            };
        });
        // Full-width on small screens, capped and comfortable on desktop.
        expect(panel.w).toBeGreaterThanOrEqual(Math.min(360, panel.viewport.w - 34));
        expect(panel.w).toBeLessThanOrEqual(560);
        expect(panel.left).toBeGreaterThanOrEqual(-1);
        expect(panel.right).toBeLessThanOrEqual(panel.viewport.w + 1);
        expect(panel.bottom).toBeLessThanOrEqual(panel.viewport.h + 1);

        // Exit path 2: Escape.
        await page.keyboard.press("Escape");
        await expect(popup).toBeHidden();
    });

    test("modal style: backdrop click dismisses", async ({ page }) => {
        await page.goto("/geom.html?only=announcement");
        const popup = page.locator('[data-testid="announcement-popup"]');
        await expect(popup).toBeVisible({ timeout: 8000 });
        await page.mouse.click(6, 6);
        await expect(popup).toBeHidden();
    });

    test("card style never blocks the page behind it", async ({ page }) => {
        await page.goto("/geom.html?only=announcement&style=card");
        const popup = page.locator('[data-testid="announcement-popup"]');
        await expect(popup).toBeVisible({ timeout: 8000 });
        await expect(popup).toHaveAttribute("data-announcement-style", "card");
        await settle(page);

        const probe = await page.evaluate(() => {
            const el = document.querySelector('[data-testid="announcement-popup"]') as HTMLElement;
            const surface = el.querySelector('div[class*="rounded-2xl"]') as HTMLElement;
            const r = surface.getBoundingClientRect();
            return {
                overlayPresent: !!document.querySelector('[role="dialog"][aria-modal="true"]'),
                blocksNothingTopLeft: document.elementFromPoint(8, 8) !== el,
                wrapperPointerEvents: getComputedStyle(el).pointerEvents,
                cardPointerEvents: getComputedStyle(el.firstElementChild as Element).pointerEvents,
                withinViewport:
                    r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.width > 0,
                ctaLabel: (document.querySelector('[data-testid="announcement-cta-button"]') as HTMLElement)?.textContent?.trim(),
            };
        });

        expect(probe.overlayPresent).toBe(false);
        expect(probe.wrapperPointerEvents).toBe("none");
        expect(probe.cardPointerEvents).toBe("auto");
        expect(probe.blocksNothingTopLeft).toBe(true);
        expect(probe.withinViewport).toBe(true);
        expect(probe.ctaLabel).toContain("Latest news");
    });
});

test.describe("CMS list vs editor geometry", () => {
    /**
     * Screenshots 093128/093140 showed the edit form rendered *above* the table,
     * with "Search members..." and the whole roster still hanging underneath.
     * These gates measure the real admin shell: if the two views ever share a
     * route again, the table count below stops being zero.
     */
    const openAdminRoute = async (page: import("@playwright/test").Page, url: string) => {
        await page.goto(url);
        // Gate on shell furniture that exists in BOTH viewports. The account footer
        // (`admin-current-user`) lives in the desktop sidebar only — on mobile it sits
        // inside the closed drawer, so gating on it made the mobile gate fail.
        await expect(page.locator('[data-testid="admin-root-shell"]')).toBeVisible({ timeout: 15000 });
        await expect(page.locator('[data-testid="admin-topbar"]')).toBeVisible({ timeout: 15000 });
    };

    test("desktop: the editor route renders no collection table, and Save needs no scrolling", async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== "desktop", "desktop project only");
        await openAdminRoute(page, "/geom.html?only=editor&route=/admin/content/members/m-1");

        const bar = page.locator('[data-testid="content-editor-bar"]');
        await expect(bar).toBeVisible({ timeout: 15000 });
        await expect(page.locator('[data-testid="content-editor-title"]')).toContainText("Achmad Affandi");

        // The regression: list furniture must not exist on the editor route.
        await expect(page.locator('[data-testid="content-table"]')).toHaveCount(0);
        await expect(page.locator("table")).toHaveCount(0);
        await expect(page.locator('[data-testid="content-search-input"]')).toHaveCount(0);
        await expect(page.locator('[data-testid="content-add-button"]')).toHaveCount(0);

        // Save/Publish lives in the sticky bar, reachable without scrolling to the bottom.
        const viewport = page.viewportSize()!;
        const save = await page.locator('[data-testid="content-save-button"]').boundingBox();
        expect(save!.y).toBeLessThan(140);
        expect(save!.y + save!.height).toBeLessThanOrEqual(viewport.height);

        // Two columns: 320px inspector to the right of the canvas, both on screen.
        const columns = await page.evaluate(() => {
            const inspector = document.querySelector('[data-testid="content-inspector"]') as HTMLElement;
            const canvas = inspector.previousElementSibling as HTMLElement;
            const i = inspector.getBoundingClientRect();
            const c = canvas.getBoundingClientRect();
            return {
                inspectorW: inspector.offsetWidth,
                inspectorLeft: Math.round(i.left),
                canvasRight: Math.round(c.right),
                canvasW: canvas.offsetWidth,
                viewportW: innerWidth,
            };
        });
        expect(columns.inspectorW).toBeGreaterThanOrEqual(280);
        expect(columns.inspectorW).toBeLessThanOrEqual(340);
        expect(columns.inspectorLeft).toBeGreaterThanOrEqual(columns.canvasRight);
        expect(columns.canvasW).toBeGreaterThan(columns.inspectorW);
        expect(columns.canvasRight).toBeLessThanOrEqual(columns.viewportW);

        // Sticky truth: scrolling the admin main region must not carry the bar away.
        const before = (await bar.boundingBox())!;
        await page.locator("main").evaluate((el) => {
            el.scrollTop = 700;
        });
        await page.waitForTimeout(120);
        const after = (await bar.boundingBox())!;
        expect(after.y).toBeGreaterThanOrEqual(-1);
        expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(4);

        // No dead band above the bar: it must sit flush under the topbar, not
        // leave a strip of scrolled form exposed in the main padding.
        const shellTops = await page.evaluate(() => {
            const main = document.querySelector('[data-testid="admin-main-scroll"]') as HTMLElement;
            const topbar = document.querySelector('[data-testid="admin-topbar"]') as HTMLElement;
            return {
                main: Math.round(main.getBoundingClientRect().top),
                topbar: Math.round(topbar.getBoundingClientRect().bottom),
            };
        });
        expect(Math.round(after.y)).toBe(shellTops.main);
        expect(Math.round(after.y)).toBe(shellTops.topbar);

        // Editorial text must not be monospace source-code.
        const bioFont = await page
            .locator("textarea")
            .first()
            .evaluate((el) => getComputedStyle(el).fontFamily.toLowerCase());
        expect(bioFont).not.toContain("mono");
    });

    test("desktop: the list route keeps the table and shows no editor form", async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== "desktop", "desktop project only");
        await openAdminRoute(page, "/geom.html?only=editor&route=/admin/content/members");

        await expect(page.locator('[data-testid="content-table"]')).toBeVisible({ timeout: 15000 });
        await expect(page.locator('[data-testid="content-search-input"]')).toBeVisible();
        await expect(page.locator('[data-testid="content-add-button"]')).toBeVisible();
        // Nothing below the table: no form, no save bar, no textareas at all.
        await expect(page.locator('[data-testid="content-editor-bar"]')).toHaveCount(0);
        await expect(page.locator('[data-testid="content-save-button"]')).toHaveCount(0);
        await expect(page.locator("textarea")).toHaveCount(0);
        await expect(page.locator('[data-testid="content-table"]')).toContainText("Achmad Affandi");
    });

    test("mobile: the editor stacks to one column with no horizontal overflow", async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== "mobile", "mobile project only");
        await openAdminRoute(page, "/geom.html?only=editor&route=/admin/content/members/m-1");
        await expect(page.locator('[data-testid="content-editor-bar"]')).toBeVisible({ timeout: 15000 });

        const stacked = await page.evaluate(() => {
            const inspector = document.querySelector('[data-testid="content-inspector"]') as HTMLElement;
            const canvas = inspector.previousElementSibling as HTMLElement;
            const i = inspector.getBoundingClientRect();
            const c = canvas.getBoundingClientRect();
            return {
                sameColumn: Math.abs(Math.round(i.left) - Math.round(c.left)) <= 2,
                belowCanvas: i.top >= c.bottom - 1,
                overflow: document.documentElement.scrollWidth - innerWidth,
            };
        });
        expect(stacked.sameColumn).toBe(true);
        expect(stacked.belowCanvas).toBe(true);
        expect(stacked.overflow).toBeLessThanOrEqual(1);

        await expect(page.locator('[data-testid="content-table"]')).toHaveCount(0);
    });
});

test.describe("InlineMediaField 320px pane", () => {
    /**
     * Screenshot showed the media field's thumbnail and action strip pushing
     * ~60px past a 320px CMS side pane (the "max-w-sm" 384px thumbnail had no
     * container to clamp to). The harness mounts the real field inside a hard
     * 320px box; the gate proves nothing escapes it and the cropper exists.
     */
    const probePane = (page: import("@playwright/test").Page) =>
        page.evaluate(() => {
            const pane = document.querySelector('[data-testid="geom-inline-pane"]') as HTMLElement;
            const pr = pane.getBoundingClientRect();
            const filled = document.querySelector('[data-testid="geom-inline-media"]') as HTMLElement;
            const thumb = filled.querySelector("img") as HTMLImageElement | null;
            const buttons = [...filled.querySelectorAll("button")] as HTMLElement[];
            const farRight = Math.max(pr.right, ...buttons.map((b) => b.getBoundingClientRect().right));
            return {
                paneW: pane.offsetWidth,
                paneScrollOverflow: pane.scrollWidth > pane.clientWidth + 1,
                thumbW: thumb?.getBoundingClientRect().width ?? 0,
                thumbnailInside: thumb ? thumb.getBoundingClientRect().right <= pr.right + 1 : true,
                farRightInside: farRight <= pr.right + 1,
                pageOverflow: document.documentElement.scrollWidth - innerWidth,
            };
        });

    test("desktop: filled + empty field stay inside the pane, cropper available", async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== "desktop", "desktop project only");
        await page.goto("/geom.html?only=inlinemedia");
        await expect(page.locator('[data-testid="geom-inline-media-preview"]')).toBeVisible();
        await expect(page.locator('[data-testid="geom-inline-media-empty-dropzone"]')).toBeVisible();

        const probe = await probePane(page);
        expect(probe.paneW).toBe(320);
        expect(probe.paneScrollOverflow).toBe(false);
        expect(probe.thumbnailInside).toBe(true);
        // The old bug: a 384px thumbnail inside a 320px pane.
        expect(probe.thumbW).toBeGreaterThan(0);
        expect(probe.thumbW).toBeLessThanOrEqual(242);
        expect(probe.farRightInside).toBe(true);
        expect(probe.pageOverflow).toBeLessThanOrEqual(1);

        // The crop dialog opens with the current asset as its source.
        await page.getByTestId("geom-inline-media-actions").click();
        await expect(page.getByTestId("geom-inline-media-crop-btn")).toBeVisible();
        await page.locator('[data-testid="geom-inline-media-crop-btn"]').click();
        await expect(page.locator('[data-testid="image-crop-dialog"]')).toBeVisible();
        await expect(page.locator('[data-testid="image-crop-canvas"]')).toBeVisible();
        await page.locator('[data-testid="image-crop-close"]').click();
        await expect(page.locator('[data-testid="image-crop-dialog"]')).toHaveCount(0);
    });

    test("mobile: no horizontal overflow at 390px viewport either", async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== "mobile", "mobile project only");
        await page.goto("/geom.html?only=inlinemedia");
        await expect(page.locator('[data-testid="geom-inline-media-preview"]')).toBeVisible();

        const probe = await probePane(page);
        expect(probe.paneScrollOverflow).toBe(false);
        expect(probe.thumbnailInside).toBe(true);
        expect(probe.farRightInside).toBe(true);
        expect(probe.pageOverflow).toBeLessThanOrEqual(1);
    });
});

test.describe("Signal footer geometry & wordmark", () => {
    for (const locale of ["en", "id"] as const) {
        test(`${locale}: preserves proportional height, responsive grid, Back-to-top alignment, and whole TNL wordmark`, async ({ page }, testInfo) => {
            const pageErrors: string[] = [];
            page.on("pageerror", (error) => pageErrors.push(error.message));
            await page.emulateMedia({ reducedMotion: "no-preference" });
            await page.addInitScript((value) => localStorage.setItem("tnl-locale", value), locale);
            await page.goto("/geom.html?only=footer");
            const footer = page.getByTestId("site-footer");
            await expect(footer).toBeVisible();
            await page.evaluate(() => document.fonts.ready);

            const cases: Array<{ width: number; scale: 100 | 200 }> = testInfo.project.name === "desktop"
                ? [
                    { width: 1440, scale: 100 },
                    { width: 1280, scale: 100 },
                    { width: 1280, scale: 200 },
                    { width: 768, scale: 100 },
                    { width: 640, scale: 200 },
                    { width: 375, scale: 100 },
                    { width: 320, scale: 100 },
                    { width: 320, scale: 200 },
                ]
                : [
                    { width: 375, scale: 100 },
                    { width: 375, scale: 200 },
                    { width: 320, scale: 100 },
                    { width: 320, scale: 200 },
                ];

            for (const { width, scale } of cases) {
                await page.setViewportSize({ width, height: 900 });
                await page.evaluate(async (pct) => {
                    document.documentElement.style.setProperty("font-size", `${pct}%`, "important");
                    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
                }, scale);
                await expect.poll(() => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))).toBe((16 * scale) / 100);
                await page.evaluate(() => document.fonts.ready);

                await expect(footer).toHaveAttribute("data-wordmark-settled", "true");

                const metrics = await footer.evaluate((root) => {
                    const footerRect = root.getBoundingClientRect();
                    const container = root.querySelector<HTMLElement>(":scope > .tnl-container")!;
                    const row = root.querySelector<HTMLElement>(".signal-footer-top-row")!;
                    const rowRect = row.getBoundingClientRect();
                    const lead = row.querySelector<HTMLElement>(".signal-footer-lead")!;
                    const navs = Array.from(row.querySelectorAll<HTMLElement>(":scope > nav"));
                    const utility = root.querySelector<HTMLElement>(".signal-footer-utility")!;
                    const topBtn = root.querySelector<HTMLElement>('[data-testid="footer-back-to-top-button"]')!;
                    const wordmark = root.querySelector<HTMLElement>('[data-testid="footer-wordmark"]')!;
                    const letters = Array.from(wordmark.querySelectorAll<HTMLElement>(".signal-footer-letter"));

                    const rectObj = (el: Element) => {
                        const r = el.getBoundingClientRect();
                        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
                    };
                    const overlaps = (a: ReturnType<typeof rectObj>, b: ReturnType<typeof rectObj>) =>
                        a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;

                    const topItems = [lead, ...navs].map(rectObj);
                    let topOverlap = false;
                    for (let i = 0; i < topItems.length; i++) {
                        for (let j = i + 1; j < topItems.length; j++) {
                            if (overlaps(topItems[i], topItems[j])) topOverlap = true;
                        }
                    }

                    const utilChildren = Array.from(utility.children).map(rectObj);
                    let utilOverlap = false;
                    for (let i = 0; i < utilChildren.length; i++) {
                        for (let j = i + 1; j < utilChildren.length; j++) {
                            if (overlaps(utilChildren[i], utilChildren[j])) utilOverlap = true;
                        }
                    }

                    const splitWords: string[] = [];
                    for (const textHost of root.querySelectorAll(".signal-footer-statement, .signal-footer-group-label, .signal-footer-group a")) {
                        const walker = document.createTreeWalker(textHost, NodeFilter.SHOW_TEXT);
                        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                            for (const match of node.textContent!.matchAll(/[^\s-]+/g)) {
                                const range = document.createRange();
                                range.setStart(node, match.index!);
                                range.setEnd(node, match.index! + match[0].length);
                                if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) {
                                    splitWords.push(match[0]);
                                }
                            }
                        }
                    }

                    const wordmarkStyle = getComputedStyle(wordmark);
                    const parseTransformScale = (transform: string) => {
                        if (!transform || transform === "none") return { scaleX: 1, scaleY: 1 };
                        const m = transform.match(/^matrix\(([^)]+)\)$/);
                        if (!m) return { scaleX: NaN, scaleY: NaN };
                        const parts = m[1].split(",").map((v) => Number.parseFloat(v.trim()));
                        return { scaleX: parts[0], scaleY: parts[3] };
                    };

                    const letterBoxes = letters.map((el) => {
                        const r = el.getBoundingClientRect();
                        const st = getComputedStyle(el);
                        return {
                            text: el.textContent,
                            opacity: Number.parseFloat(st.opacity),
                            transform: parseTransformScale(st.transform),
                            left: r.left,
                            right: r.right,
                            top: r.top,
                            bottom: r.bottom,
                            width: r.width,
                            height: r.height,
                        };
                    });

                    const interactive = Array.from(
                        root.querySelectorAll<HTMLElement>(".signal-footer-home, .signal-footer-mail, .signal-footer-link, .signal-footer-icon-link, .signal-footer-top"),
                    );
                    const minTargetHeight = Math.min(...interactive.map((el) => el.offsetHeight));
                    const utilityRect = rectObj(utility);
                    const containerRect = rectObj(container);
                    const overflowingChildren = Array.from(root.querySelectorAll<HTMLElement>("*"))
                        .filter((el) => !el.closest('[data-testid="footer-wordmark"]'))
                        .map((el) => {
                            const r = el.getBoundingClientRect();
                            return { tag: el.tagName, cls: el.className, rightOverflow: Math.round(r.right - containerRect.right) };
                        })
                        .filter((item) => item.rightOverflow > 1)
                        .slice(0, 5);

                    return {
                        docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                        containerOverflow: container.scrollWidth - container.clientWidth,
                        overflowingChildren,
                        footerHeight: root.offsetHeight,
                        topGap: rowRect.top - footerRect.top,
                        bottomGap: footerRect.bottom - utilityRect.bottom,
                        footerRect: rectObj(root),
                        columns: getComputedStyle(row).gridTemplateColumns.split(" ").length,
                        leadTop: lead.offsetTop,
                        navTops: navs.map((n) => n.offsetTop),
                        navRects: navs.map(rectObj),
                        utilityRect,
                        topBtnRect: rectObj(topBtn),
                        topBtnMarginStart: getComputedStyle(topBtn).marginInlineStart,
                        topOverlap,
                        utilOverlap,
                        splitWords,
                        minTargetHeight,
                        wordmarkRect: rectObj(wordmark),
                        wordmarkTransform: parseTransformScale(wordmarkStyle.transform),
                        wordmarkMask: wordmarkStyle.maskImage,
                        wordmarkWebkitMask: wordmarkStyle.webkitMaskImage,
                        letters: letterBoxes,
                    };
                });

                const ctx = `${locale} ${width}px @ ${scale}% (overflowing=${JSON.stringify(metrics.overflowingChildren)})`;
                expect(metrics.docOverflow, ctx).toBeLessThanOrEqual(1);
                expect(metrics.containerOverflow, ctx).toBeLessThanOrEqual(1);
                if (scale === 100) {
                    expect(metrics.topGap, `${ctx}: proportional top padding without auto-margin void`).toBeLessThanOrEqual(80);
                    expect(metrics.bottomGap, `${ctx}: proportional bottom padding without auto-margin void`).toBeLessThanOrEqual(48);
                }
                expect(metrics.topOverlap, ctx).toBe(false);
                expect(metrics.utilOverlap, ctx).toBe(false);
                expect(metrics.splitWords, ctx).toEqual([]);
                expect(metrics.minTargetHeight, ctx).toBeGreaterThanOrEqual(width >= 1024 ? 35.9 : 43.9);

                const remWidth = width / ((16 * scale) / 100);
                if (width >= 768 && remWidth >= 44) {
                    expect(metrics.columns, ctx).toBe(3);
                    expect(Math.max(metrics.leadTop, ...metrics.navTops) - Math.min(metrics.leadTop, ...metrics.navTops), ctx).toBeLessThanOrEqual(2);
                    expect(Math.abs(metrics.topBtnRect.right - metrics.utilityRect.right), `${ctx}: desktop Back-to-top right-aligned`).toBeLessThanOrEqual(2);
                } else if (remWidth < 22.5) {
                    expect(metrics.columns, ctx).toBe(1);
                    expect(metrics.navRects[1].top, ctx).toBeGreaterThanOrEqual(metrics.navRects[0].bottom - 1);
                    expect(metrics.topBtnMarginStart, ctx).toBe("0px");
                } else {
                    expect(metrics.columns, ctx).toBe(2);
                    expect(Math.min(...metrics.navTops), ctx).toBeGreaterThan(metrics.leadTop);
                    expect(metrics.topBtnMarginStart, ctx).toBe("0px");
                }

                expect(metrics.wordmarkMask, ctx).toBe("none");
                expect(metrics.wordmarkWebkitMask === "none" || metrics.wordmarkWebkitMask === "", ctx).toBe(true);
                expect(metrics.wordmarkTransform.scaleX, ctx).toBeCloseTo(1, 2);
                expect(metrics.wordmarkTransform.scaleY, ctx).toBeCloseTo(1, 2);
                expect(metrics.letters.map((l) => l.text), ctx).toEqual(["T", "N", "L"]);
                for (const letter of metrics.letters) {
                    expect(letter.opacity, `${ctx} ${letter.text}`).toBe(1);
                    expect(letter.transform.scaleX, `${ctx} ${letter.text}`).toBeCloseTo(1, 2);
                    expect(letter.transform.scaleY, `${ctx} ${letter.text}`).toBeCloseTo(1, 2);
                    expect(letter.width, `${ctx} ${letter.text}`).toBeGreaterThan(10);
                    expect(letter.height, `${ctx} ${letter.text}`).toBeGreaterThan(10);
                    expect(letter.left, `${ctx} ${letter.text}`).toBeGreaterThanOrEqual(metrics.wordmarkRect.left - 1);
                    expect(letter.right, `${ctx} ${letter.text}`).toBeLessThanOrEqual(metrics.wordmarkRect.right + 1);
                    expect(letter.top, `${ctx} ${letter.text}`).toBeGreaterThanOrEqual(metrics.footerRect.top - 1);
                    expect(letter.bottom, `${ctx} ${letter.text}`).toBeLessThanOrEqual(metrics.footerRect.bottom + 1);
                }
                expect(metrics.letters[0].left, ctx).toBeLessThan(metrics.letters[1].left);
                expect(metrics.letters[1].left, ctx).toBeLessThan(metrics.letters[2].left);
            }

            await page.emulateMedia({ forcedColors: "active" });
            await expect(page.getByTestId("footer-wordmark")).toBeHidden();
            await page.emulateMedia({ forcedColors: "none", reducedMotion: "reduce" });
            await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
            const checkWidth = testInfo.project.name === "desktop" ? 1440 : 375;
            await page.setViewportSize({ width: checkWidth, height: 700 });
            await expect.poll(() => page.evaluate(() => [window.innerWidth, window.innerHeight, parseFloat(getComputedStyle(document.documentElement).fontSize)])).toEqual([checkWidth, 700, 16]);
            await page.evaluate(() => document.fonts.ready);
            await page.waitForTimeout(150);
            const h700 = await footer.evaluate((el) => (el as HTMLElement).offsetHeight);
            await page.setViewportSize({ width: checkWidth, height: 1400 });
            await expect.poll(() => page.evaluate(() => [window.innerWidth, window.innerHeight])).toEqual([checkWidth, 1400]);
            await page.waitForTimeout(150);
            const h1400 = await footer.evaluate((el) => (el as HTMLElement).offsetHeight);
            expect(Math.abs(h1400 - h700), `footer height must be content-driven, not 62dvh (h700=${h700} h1400=${h1400})`).toBeLessThanOrEqual(2);
            const reduced = await page.getByTestId("footer-wordmark").evaluate((el) =>
                Array.from(el.querySelectorAll<HTMLElement>(".signal-footer-letter")).map((l) => ({
                    opacity: getComputedStyle(l).opacity,
                    animation: getComputedStyle(l).animationName,
                }))
            );
            expect(reduced).toEqual([
                { opacity: "1", animation: "none" },
                { opacity: "1", animation: "none" },
                { opacity: "1", animation: "none" },
            ]);
            expect(pageErrors).toEqual([]);
        });
    }

    test("wraps worst-case long CMS instagram_handle cleanly at 320px without horizontal overflow", async ({ page }) => {
        await page.addInitScript(() => {
            let realFetch = window.fetch;
            Object.defineProperty(window, "fetch", {
                configurable: true,
                get: () => async (input: RequestInfo | URL, init?: RequestInit) => {
                    const res = await realFetch(input, init);
                    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
                    if (url.includes("/public/settings")) {
                        const json = await res.json();
                        return new Response(
                            JSON.stringify({
                                ...json,
                                instagram_handle: "@telecommunication_network_laboratory_its_surabaya",
                                social: { ...(json?.social ?? {}), instagram: "telecommunication_network_laboratory_its_surabaya" },
                            }),
                            { status: res.status, headers: res.headers },
                        );
                    }
                    return res;
                },
                set: (fn) => { realFetch = fn; },
            });
        });

        await page.goto("/geom.html?only=footer");
        const igLink = page.getByTestId("footer-instagram-link");
        await expect(igLink).toContainText("@telecommunication_network_laboratory_its_surabaya");
        await page.evaluate(() => document.fonts.ready);

        for (const scale of [100, 200] as const) {
            await page.setViewportSize({ width: 320, height: 900 });
            await page.evaluate(async (pct) => {
                document.documentElement.style.setProperty("font-size", `${pct}%`, "important");
                await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
            }, scale);
            const metrics = await page.getByTestId("site-footer").evaluate((root) => {
                const container = root.querySelector<HTMLElement>(":scope > .tnl-container")!;
                const ig = root.querySelector<HTMLElement>('[data-testid="footer-instagram-link"]')!;
                const cr = container.getBoundingClientRect();
                const ir = ig.getBoundingClientRect();
                return {
                    docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                    containerOverflow: container.scrollWidth - container.clientWidth,
                    igContained: ir.left >= cr.left - 1 && ir.right <= cr.right + 1,
                    igHeight: ig.offsetHeight,
                };
            });
            expect(metrics.docOverflow, `320px @ ${scale}%`).toBeLessThanOrEqual(1);
            expect(metrics.containerOverflow, `320px @ ${scale}%`).toBeLessThanOrEqual(1);
            expect(metrics.igContained, `320px @ ${scale}%`).toBe(true);
            expect(metrics.igHeight, `320px @ ${scale}%`).toBeGreaterThanOrEqual(44);
        }
    });
});
