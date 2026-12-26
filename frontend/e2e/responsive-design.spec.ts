import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const event = {
    id: "design", slug: "design", title: "TNL PKM Project 2027: Research, Ideas and Collaboration",
    title_id: "TNL PKM Project 2027: Riset, Ide dan Kolaborasi", type: "recruitment", status: "published", live_status: "published",
    description: "A place for thoughtful research and practical collaboration.", description_id: "Ruang untuk riset dan kolaborasi yang berarti.",
    hero_image: "/assets/events/portal-network.svg", start_date: "2026-12-02", end_date: "2026-12-05", registration_deadline: "2026-12-06",
    location: "B-301 / ITS", capacity: 40, price: 0, registration_open: true, registration_state: "open", event_status: "ongoing",
    modules: [{ title: "Meet the research team", title_id: "Kenali tim riset", detail: "Discover the programme and discuss your ideas." }],
    contacts: [{ name: "Programme team", email: "team@example.test" }], form_fields: [{ label: "Full name", type: "text", required: true, options: [] }],
    gallery_images: [], documentation: [], poster_urls: [], whatsapp_group_url: "PRIVATE_INVITE_NEVER_RENDER",
};

const collaborationCta = {
    id: "collaboration-cta",
    type: "cta_band",
    props: {
        eyebrow: "ROOM B-301 · SURABAYA",
        eyebrow_id: "RUANG B-301 · SURABAYA",
        title: "Interested in collaborating with Laboratory TNL?",
        title_id: "Tertarik berkolaborasi dengan Laboratorium TNL?",
        body: "We welcome joint research, industrial testbed partnerships, certified training, and academic initiatives at Institut Teknologi Sepuluh Nopember.",
        body_id: "Kami terbuka untuk riset bersama, kemitraan testbed industri, pelatihan tersertifikasi, dan inisiatif akademik di Institut Teknologi Sepuluh Nopember.",
        button_label: "Collaborate with us",
        button_label_id: "Kolaborasi Riset",
        button_url: "/contact",
    },
};

async function addCollaborationCta(page: Page, slug: string) {
    await page.route(`**/api/public/pages/${slug}`, async route => {
        const response = await route.fetch();
        const document = await response.json();
        const blocks = Array.isArray(document.blocks) ? document.blocks : [];
        await route.fulfill({
            response,
            json: {
                ...document,
                blocks: [...blocks.filter((block: { type?: string }) => block.type !== "cta_band"), collaborationCta],
            },
        });
    });
}

for (const locale of ["en", "id"] as const) {
    test(`home hero contains enlarged display words (${locale})`, async ({ context, page, baseURL }, info) => {
        await context.route(/^https?:\/\//, route => {
            const request = route.request();
            return request.method() === "GET" && new URL(request.url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort();
        });
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        await page.goto("");
        const hero = page.getByTestId("block-hero");
        await expect(hero.getByTestId("hero-title")).toBeVisible();
        const widths = (page.viewportSize()?.width ?? 0) < 768 ? [320, 390] : [768, 1440];
        for (const width of widths) {
            await page.setViewportSize({ width, height: 900 });
            for (const scale of [100, 200]) {
                await page.addStyleTag({ content: `html { font-size: ${scale}% !important; }` });
                await expect.poll(() => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))).toBe(16 * scale / 100);
                await page.evaluate(() => document.fonts.ready);
                await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
                const geometry = await hero.evaluate(node => {
                    const heroBox = node.getBoundingClientRect();
                    const title = node.querySelector<HTMLElement>("h1")!;
                    const titleBox = title.getBoundingClientRect();
                    const words = [...title.querySelectorAll<HTMLElement>(".signal-word")].map(word => {
                        const box = word.getBoundingClientRect();
                        const range = document.createRange();
                        range.selectNodeContents(word.firstElementChild!);
                        return {
                            text: word.textContent, left: box.left, right: box.right,
                            fits: word.scrollWidth <= word.clientWidth + 1,
                            glyphs: [...range.getClientRects()].map(rect => ({ left: rect.left, right: rect.right })),
                        };
                    });
                    return {
                        hero: { left: heroBox.left, right: heroBox.right },
                        title: { left: titleBox.left, right: titleBox.right, fits: title.scrollWidth <= title.clientWidth + 1 },
                        words, documentWidth: document.documentElement.scrollWidth,
                    };
                });
                await info.attach(`hero-words-${width}-${scale}`, { body: JSON.stringify(geometry), contentType: "application/json" });
                expect(geometry.words.length).toBeGreaterThan(0);
                expect(geometry.title.left).toBeGreaterThanOrEqual(geometry.hero.left - 1);
                expect(geometry.title.right).toBeLessThanOrEqual(geometry.hero.right + 1);
                expect(geometry.title.fits).toBe(true);
                for (const word of geometry.words) {
                    expect(word.fits, word.text ?? "word").toBe(true);
                    expect(word.glyphs.length, word.text ?? "word").toBeGreaterThan(0);
                    for (const glyph of word.glyphs) {
                        expect(glyph.left, word.text ?? "word").toBeGreaterThanOrEqual(Math.max(word.left, geometry.title.left, geometry.hero.left) - 1);
                        expect(glyph.right, word.text ?? "word").toBeLessThanOrEqual(Math.min(word.right, geometry.title.right, geometry.hero.right) + 1);
                    }
                }
                expect(geometry.documentWidth).toBeLessThanOrEqual(width + 1);
                await hero.screenshot({ path: info.outputPath(`hero-words-${width}-${locale}-${scale}.png`) });
            }
        }
    });

    test(`CMS collaboration band keeps whole words and a complete action when text grows (${locale})`, async ({ context, page, baseURL }, info) => {
        test.skip((page.viewportSize()?.width ?? 0) < 768, "Wide projects exercise tablet and desktop collaboration layouts");
        await context.route(/^https?:\/\//, route => {
            const request = route.request();
            return request.method() === "GET" && new URL(request.url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort();
        });
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        await addCollaborationCta(page, "home");
        await page.goto("");
        const collaboration = page.getByTestId("block-cta-band");
        await expect(collaboration).toBeVisible();
        for (const width of [768, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            for (const scale of [100, 200]) {
                await page.addStyleTag({ content: `html { font-size: ${scale}% !important; }` });
                await expect.poll(() => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))).toBe(16 * scale / 100);
                await page.evaluate(() => document.fonts.ready);
                await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
                const geometry = await collaboration.evaluate(node => {
                    const copy = node.querySelector(".signal-cta-copy")!;
                    const action = node.querySelector<HTMLAnchorElement>(".signal-cta-action")!;
                    const copyBox = copy.getBoundingClientRect();
                    const actionBox = action.getBoundingClientRect();
                    const splitWords: string[] = [];
                    const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
                    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
                        for (const match of text.textContent!.matchAll(/\S+/g)) {
                            const range = document.createRange();
                            range.setStart(text, match.index!);
                            range.setEnd(text, match.index! + match[0].length);
                            if (new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size > 1) splitWords.push(match[0]);
                        }
                    }
                    return {
                        copyWidth: copyBox.width, copyBottom: copyBox.bottom,
                        action: { left: actionBox.left, right: actionBox.right, top: actionBox.top, width: actionBox.width, height: actionBox.height, fits: action.scrollWidth <= action.clientWidth + 1 },
                        splitWords, documentWidth: document.documentElement.scrollWidth,
                    };
                });
                await info.attach(`cta-band-copy-${width}-${scale}`, { body: JSON.stringify(geometry), contentType: "application/json" });
                expect(geometry.splitWords).toEqual([]);
                expect(geometry.copyWidth).toBeGreaterThanOrEqual(width * .5);
                expect(geometry.action.left).toBeGreaterThanOrEqual(0);
                expect(geometry.action.right).toBeLessThanOrEqual(width + 1);
                expect(geometry.action.width).toBeGreaterThanOrEqual(44);
                expect(geometry.action.height).toBeGreaterThanOrEqual(44);
                expect(geometry.action.fits).toBe(true);
                expect(geometry.documentWidth).toBeLessThanOrEqual(width + 1);
                if (width === 768 || scale === 200) expect(geometry.action.top).toBeGreaterThan(geometry.copyBottom);
                else expect(geometry.action.top).toBeLessThan(geometry.copyBottom);
                await expect(page.getByTestId("cta-band-link")).toHaveAttribute("href", "/contact");
                await collaboration.screenshot({ path: info.outputPath(`cta-band-copy-${width}-${locale}-${scale}.png`) });
            }
        }
    });

    test(`header identity and controls stay readable when text grows (${locale})`, async ({ context, page, baseURL }, info) => {
        await context.route(/^https?:\/\//, route => {
            const request = route.request();
            return request.method() === "GET" && new URL(request.url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort();
        });
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        await page.goto("contact");
        const header = page.getByTestId("site-header");
        await expect(header).toBeVisible();
        const widths = (page.viewportSize()?.width ?? 0) < 768 ? [320, 390] : [768, 1440];
        for (const width of widths) {
            await page.setViewportSize({ width, height: 900 });
            for (const scale of [100, 200]) {
                await page.addStyleTag({ content: `html { font-size: ${scale}% !important; }` });
                await expect.poll(() => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))).toBe(16 * scale / 100);
                await page.evaluate(() => document.fonts.ready);
                await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
                const geometry = await header.evaluate(node => {
                    const brand = node.querySelector<HTMLElement>(".signal-brand")!;
                    const brandBox = brand.getBoundingClientRect();
                    const title = [...node.querySelectorAll<HTMLElement>(".signal-brand-title > span")].find(label => label.getBoundingClientRect().width > 0)!;
                    const titleBox = title.getBoundingClientRect();
                    const text = document.createRange();
                    text.selectNodeContents(title);
                    const controls = [...node.querySelectorAll<HTMLElement>(".signal-header-controls > *")].filter(control => control.getBoundingClientRect().width > 0);
                    return {
                        title: { text: title.textContent, width: titleBox.width, textWidth: text.getBoundingClientRect().width, left: titleBox.left, right: titleBox.right },
                        brand: { left: brandBox.left, right: brandBox.right, top: brandBox.top, bottom: brandBox.bottom, height: brandBox.height },
                        controls: controls.map(control => {
                            const box = control.getBoundingClientRect();
                            return { id: control.dataset.testid, left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height, fits: control.scrollWidth <= control.clientWidth + 1 };
                        }),
                        documentWidth: document.documentElement.scrollWidth,
                    };
                });
                await info.attach(`header-identity-${width}-${scale}`, { body: JSON.stringify(geometry), contentType: "application/json" });
                expect(geometry.title.text?.trim()).toBeTruthy();
                expect(geometry.title.width).toBeGreaterThanOrEqual(geometry.title.textWidth - 1);
                expect(geometry.brand.left).toBeGreaterThanOrEqual(0);
                expect(geometry.brand.right).toBeLessThanOrEqual(width + 1);
                expect(geometry.brand.height).toBeGreaterThanOrEqual(44);
                for (const control of geometry.controls) {
                    expect(control.width, control.id).toBeGreaterThanOrEqual(43.9);
                    expect(control.height, control.id).toBeGreaterThanOrEqual(43.9);
                    expect(control.left, control.id).toBeGreaterThanOrEqual(0);
                    expect(control.right, control.id).toBeLessThanOrEqual(width + 1);
                    expect(control.fits, control.id).toBe(true);
                    const overlapsBrand = control.left < geometry.brand.right - 1 && control.right > geometry.brand.left + 1 && control.top < geometry.brand.bottom - 1 && control.bottom > geometry.brand.top + 1;
                    expect(overlapsBrand, control.id).toBe(false);
                }
                expect(geometry.documentWidth).toBeLessThanOrEqual(width + 1);
                await expect(page.getByTestId("header-logo-link")).toHaveAccessibleName(/Laborator/i);
                await header.screenshot({ path: info.outputPath(`header-identity-${width}-${locale}-${scale}.png`) });
            }
        }
    });

    test(`contact fields stay usable inside tablet and desktop columns (${locale})`, async ({ context, page, baseURL }, info) => {
        test.skip((page.viewportSize()?.width ?? 0) < 768, "Desktop projects exercise both narrow and wide form columns");
        const writes: string[] = [];
        await context.route(/^https?:\/\//, route => {
            const request = route.request();
            if (request.method() !== "GET") { writes.push(`${request.method()} ${request.url()}`); return route.abort(); }
            return new URL(request.url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort();
        });
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        for (const viewportWidth of [768, 1440]) {
            await page.setViewportSize({ width: viewportWidth, height: 900 });
            await page.goto("contact");
            const form = page.getByTestId("contact-form");
            await expect(form).toBeVisible();
            await page.getByTestId("contact-name-input").fill("Ayu Pratama");
            await page.getByTestId("contact-email-input").fill("researcher@example.test");
            for (const scale of [100, 200]) {
                await page.addStyleTag({ content: `html { font-size: ${scale}% !important; }` });
                // FontFaceSet.ready does not guarantee a newly injected root size
                // has reached the computed layout used by the geometry sample.
                await expect.poll(() => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))).toBe(16 * scale / 100);
                await page.evaluate(() => document.fonts.ready);
                await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
                const geometry = await form.evaluate(node => {
                    const formBox = node.getBoundingClientRect();
                    const fields = [...node.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("#contact-name, #contact-email, #contact-subject, #contact-message")];
                    const targets = [...fields, ...node.closest(".editorial-contact-compose")!.querySelectorAll<HTMLElement>('[data-testid^="topic-pill-"], [data-testid="contact-submit-button"]')];
                    return {
                        fontSize: parseFloat(getComputedStyle(document.documentElement).fontSize),
                        documentWidth: document.documentElement.scrollWidth,
                        columns: getComputedStyle(node.closest(".editorial-contact-layout")!).gridTemplateColumns.split(" ").length,
                        formFits: node.scrollWidth <= node.clientWidth + 1,
                        fields: fields.map(field => {
                            const box = field.getBoundingClientRect();
                            return { id: field.id, width: box.width, left: box.left, right: box.right, contained: box.left >= formBox.left - 1 && box.right <= formBox.right + 1 };
                        }),
                        targets: targets.map(target => {
                            const box = target.getBoundingClientRect();
                            return { width: box.width, height: box.height };
                        }),
                    };
                });
                await info.attach(`contact-columns-geometry-${viewportWidth}-${scale}`, { body: JSON.stringify(geometry), contentType: "application/json" });
                await page.screenshot({ path: info.outputPath(`contact-columns-${viewportWidth}-${locale}-${scale}.png`), fullPage: true });
                expect(geometry.fontSize).toBe(16 * scale / 100);
                expect(geometry.columns).toBe(2);
                expect(geometry.fields).toHaveLength(4);
                for (const field of geometry.fields) {
                    expect(field.width, field.id).toBeGreaterThanOrEqual(Math.min(240, viewportWidth * .3));
                    expect(field.left, field.id).toBeGreaterThanOrEqual(0);
                    expect(field.right, field.id).toBeLessThanOrEqual(viewportWidth + 1);
                    expect(field.contained, field.id).toBe(true);
                }
                expect(geometry.formFits).toBe(true);
                expect(geometry.documentWidth).toBeLessThanOrEqual(viewportWidth + 1);
                expect(geometry.targets).toHaveLength(9);
                expect(geometry.targets.every(target => target.width >= 43.9 && target.height >= 43.9)).toBe(true);
                await expect(page.getByTestId("contact-name-input")).toHaveValue("Ayu Pratama");
                await expect(page.getByTestId("contact-email-input")).toHaveValue("researcher@example.test");
            }
        }
        expect(writes).toEqual([]);
    });

    test(`mobile registration bar keeps the entire footer target clear (${locale})`, async ({ context, page, baseURL }, info) => {
        test.skip((page.viewportSize()?.width ?? 1440) >= 768, "Registration bar is only visible below the mobile breakpoint");
        await context.route(/^https?:\/\//, route => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        await page.route("**/api/public/events", route => route.fulfill({ json: [event] }));
        await page.route("**/api/public/events/design", route => route.fulfill({ json: event }));
        await page.goto("");
        const bar = page.getByTestId("mobile-registration-bar");
        const backToTop = page.getByTestId("footer-back-to-top-button");
        await expect(bar).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        for (const textScale of [100, 200]) {
            await page.evaluate(async scale => {
                document.documentElement.style.setProperty("font-size", `${scale}%`);
                // Let the font reflow and ResizeObserver's measured overlay clearance
                // settle before deriving the final scroll range.
                await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
            }, textScale);
            await expect.poll(() => bar.evaluate(node => Math.ceil(node.getBoundingClientRect().height) ===
                Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--tnl-registration-bar-height")))).toBe(true);
            // Mobile layout overflow can enlarge innerWidth/innerHeight, making an
            // overflowed document appear to fit its own expanded layout viewport.
            await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
            await expect.poll(() => page.evaluate(async () => {
                const scroller = document.scrollingElement!;
                const beforeHeight = scroller.scrollHeight;
                scroller.scrollTo({ top: beforeHeight, behavior: "instant" });
                await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
                const afterHeight = scroller.scrollHeight;
                return {
                    atEnd: afterHeight === beforeHeight && scroller.scrollTop + scroller.clientHeight >= afterHeight - 1,
                    scrollTop: scroller.scrollTop,
                    clientHeight: scroller.clientHeight,
                    scrollHeight: afterHeight,
                };
            }), {
                message: "Start footer keyboard navigation at the final layout's document end",
            }).toMatchObject({ atEnd: true });
            await page.getByTestId("footer-privacy-link").focus();
            await page.keyboard.press("Tab");
            await expect(backToTop).toBeFocused();
            let geometry: Record<string, unknown> | undefined;
            try {
                await expect.poll(async () => {
                    geometry = await backToTop.evaluate(button => {
                        const target = button.getBoundingClientRect();
                        const overlay = document.querySelector('[data-testid="mobile-registration-bar"]')!.getBoundingClientRect();
                        const points = [.25, .5, .75].map(fraction => {
                            const top = document.elementFromPoint(target.left + target.width * fraction, target.bottom - 2);
                            return !!top && (top === button || button.contains(top));
                        });
                        const controls = Array.from(document.querySelectorAll('[data-testid="mobile-registration-bar"] a, [data-testid="mobile-registration-bar"] button')).map(node => {
                            const box = node.getBoundingClientRect();
                            return { width: box.width, height: box.height, left: box.left, right: box.right, top: box.top, bottom: box.bottom };
                        });
                        const barControlsFit = controls.every(box => box.width >= 44 && box.height >= 44 && box.left >= overlay.left - 1 && box.right <= overlay.right + 1 && box.top >= overlay.top - 1 && box.bottom <= overlay.bottom + 1);
                        return { targetHeight: target.height, targetWidth: target.width, targetBottom: target.bottom,
                            overlayTop: overlay.top, overlayHeight: overlay.height, scrollY, scrollHeight: document.documentElement.scrollHeight,
                            lowerEdgeUnoccluded: points.every(Boolean),
                            fullyAboveOverlay: target.bottom <= overlay.top + 1, fitsWidth: document.documentElement.scrollWidth <= innerWidth + 1,
                            controls, barControlsFit };
                    });
                    return { aboveOverlay: geometry.fullyAboveOverlay, lowerEdgeUnoccluded: geometry.lowerEdgeUnoccluded, fitsWidth: geometry.fitsWidth };
                }, { message: "The complete 44px footer control must remain above the mobile registration overlay" }).toEqual({ aboveOverlay: true, lowerEdgeUnoccluded: true, fitsWidth: true });
                expect(geometry!.targetHeight).toBeGreaterThanOrEqual(44);
                expect(geometry!.targetWidth).toBeGreaterThanOrEqual(44);
                expect(geometry!.barControlsFit, "Registration CTA and dismiss controls must retain their full targets inside the bar").toBe(true);
            } finally {
                await info.attach(`footer-overlay-${textScale}`, { body: JSON.stringify(geometry ?? {}), contentType: "application/json" });
            }
            await page.screenshot({ path: info.outputPath(`footer-overlay-${textScale}.png`) });
            await page.keyboard.press("Enter");
            await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThanOrEqual(2);
        }
        const mobileViewport = page.viewportSize()!;
        await page.setViewportSize({ width: 1024, height: 768 });
        await expect(bar).toBeHidden();
        await expect.poll(() => page.locator(".site-surface").evaluate(node => parseFloat(getComputedStyle(node).paddingBottom))).toBe(0);
        await page.setViewportSize(mobileViewport);
        await expect(bar).toBeVisible();
        await page.getByTestId("mobile-reg-close-button").click();
        await expect(bar).toHaveCount(0);
        await expect.poll(() => page.locator(".site-surface").evaluate(node => parseFloat(getComputedStyle(node).paddingBottom))).toBe(0);
        await page.evaluate(() => sessionStorage.removeItem("tnl-dismiss-reg-bar"));
        await page.reload();
        await expect(bar).toBeVisible();
        await page.getByTestId("mobile-reg-cta-button").click();
        await expect(page.getByTestId("event-portal")).toBeVisible();
        await expect(bar).toHaveCount(0);
        await expect.poll(() => page.locator(".site-surface").evaluate(node => parseFloat(getComputedStyle(node).paddingBottom))).toBe(0);
    });

    test(`portal hero fills tall screens and grows with enlarged text (${locale})`, async ({ context, page, baseURL }, info) => {
        await context.route(/^https?:\/\//, route => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        await page.route("**/api/public/events/design", route => route.fulfill({ json: event }));
        await page.setViewportSize({ width: page.viewportSize()!.width, height: 1400 });
        await page.goto("activity/events/design");
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(locale === "id" ? event.title_id : event.title);
        await page.evaluate(() => document.fonts.ready);
        const masthead = page.locator(".portal-masthead");
        const facts = page.getByRole("definition").locator("..").first();
        await expect.poll(async () => masthead.evaluate(node => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(1400);
        const gap = await page.locator(".portal-hero-facts").evaluate(node => node.closest(".portal-masthead")!.getBoundingClientRect().bottom - node.getBoundingClientRect().bottom);
        expect(gap, "Event facts should finish the masthead without an empty lower panel").toBeLessThanOrEqual(2);
        expect(gap).toBeGreaterThanOrEqual(0);
        await expect(facts).toBeVisible();
        await page.screenshot({ path: info.outputPath("portal-tall-hero.png"), fullPage: true });
        await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        if (info.project.name.startsWith("desktop")) {
            const lastLink = page.locator(".signal-main-nav a").last();
            await lastLink.focus();
            await expect(lastLink).toBeFocused();
            const link = await lastLink.boundingBox();
            expect(link!.x).toBeGreaterThanOrEqual(0);
            expect(link!.x + link!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
        }
        // Zoom can trigger font/container-query reflow between protocol calls.
        // Read every rectangle together and wait for the actual containment contract.
        let enlargedGeometry: Record<string, number | boolean> | undefined;
        try {
            await expect.poll(async () => {
                const geometry = await masthead.evaluate(node => {
                    const frame = node.getBoundingClientRect();
                    const title = node.querySelector("h1")!.getBoundingClientRect();
                    const details = node.querySelector(".portal-hero-facts")!.getBoundingClientRect();
                    return { titleBottom: title.bottom, factsTop: details.top, factsBottom: details.bottom,
                        frameBottom: frame.bottom, frameHeight: frame.height,
                        viewportHeight: innerHeight, fitsWidth: document.documentElement.scrollWidth <= innerWidth + 1 };
                });
                enlargedGeometry = geometry;
                return { titleBeforeFacts: geometry.titleBottom <= geometry.factsTop,
                    factsInsideFrame: geometry.factsBottom <= geometry.frameBottom,
                    fillsViewport: geometry.frameHeight >= geometry.viewportHeight,
                    fitsWidth: geometry.fitsWidth };
            }, { message: "Enlarged hero text and facts must fit inside the same masthead frame" }).toEqual({
                titleBeforeFacts: true, factsInsideFrame: true, fillsViewport: true, fitsWidth: true,
            });
        } finally {
            await info.attach("enlarged-hero-geometry", { body: JSON.stringify(enlargedGeometry ?? {}), contentType: "application/json" });
        }
    });

    test(`public editorial layout across form factors (${locale})`, async ({ context, page, baseURL }, info) => {
        await context.route(/^https?:\/\//, route => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        await addCollaborationCta(page, "home");
        await page.route("**/api/public/events/design", route => route.fulfill({ json: event }));
        await page.goto("activity/events/design");
        await expect(page.getByTestId("event-portal")).toBeVisible();
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(locale === "id" ? event.title_id : event.title);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        const columns = await page.locator(".portal-registration .portal-section-grid").evaluate(node => getComputedStyle(node).gridTemplateColumns.split(" ").length);
        expect(columns).toBe(info.project.name.startsWith("desktop") ? 2 : 1);
        const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
        expect(axe.violations, JSON.stringify(axe.violations)).toEqual([]);
        await page.screenshot({ path: info.outputPath("event-portal.png"), fullPage: true });
        await page.goto("");
        await expect(page.getByTestId("home-page")).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await expect(page.getByTestId("block-cta-band")).toBeVisible();
        await expect(page.getByTestId("cta-band-link")).toHaveAttribute("href", "/contact");
        await expect(page.getByTestId("footer-collab-cta-button")).toHaveCount(0);
        const footerGeometry = await page.evaluate(() => {
            const footer = document.querySelector<HTMLElement>(".signal-footer")!;
            const bar = footer.querySelector<HTMLElement>(".signal-footer-bar")!;
            const links = Array.from(footer.querySelectorAll<HTMLElement>(".signal-footer-nav a"));
            const wordmark = footer.querySelector<HTMLElement>(".signal-footer-wordmark")!.getBoundingClientRect();
            const utility = footer.querySelector<HTMLElement>(".signal-footer-utility")!;
            return {
                links: links.length,
                shortestLink: Math.min(...links.map(node => node.offsetHeight)),
                barInsideFooter: bar.offsetTop >= 0,
                wordmarkInside: wordmark.left >= -1 && wordmark.right <= innerWidth + 1,
                wordmarkBelowFinePrint: wordmark.top >= utility.getBoundingClientRect().bottom - 1,
                footerFits: footer.scrollWidth <= innerWidth + 1,
                viewportWidth: innerWidth,
            };
        });
        expect(footerGeometry.links).toBe(6);
        expect(footerGeometry.barInsideFooter).toBe(true);
        expect(footerGeometry.wordmarkInside).toBe(true);
        expect(footerGeometry.wordmarkBelowFinePrint).toBe(true);
        expect(footerGeometry.footerFits).toBe(true);
        // Touch targets stay at 44px; fine-pointer desktops may use the denser 36px rows.
        expect(footerGeometry.shortestLink).toBeGreaterThanOrEqual(footerGeometry.viewportWidth >= 1024 ? 36 : 44);
        await page.emulateMedia({ reducedMotion: "no-preference" });
        expect(await page.locator(".signal-hero").evaluate(node => node.getAnimations({ subtree: true }).every(animation => animation.effect?.getTiming().iterations !== Infinity))).toBe(true);
        await page.screenshot({ path: info.outputPath("home.png"), fullPage: true });
    });

    test(`CMS portal preview uses real viewports without submissions (${locale})`, async ({ context, page, baseURL }, info) => {
        await context.route(/^https?:\/\//, route => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        await page.route("**/api/auth/me", route => route.fulfill({ json: { id: "designer", role: "editor", divisions: [], active: true } }));
        await page.route("**/api/admin/content/events**", route => route.fulfill({ json: new URL(route.request().url()).pathname.endsWith("/design") ? event : { items: [event], total: 1 } }));
        let registrations = 0;
        page.on("request", request => { if (request.method() === "POST" && request.url().includes("/registrations/")) registrations++; });
        await page.goto("admin/content/events/design");
        await expect(page.getByTestId("content-field-title")).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.getByTestId("content-preview-button").click();
        const frame = page.frameLocator('[data-testid="event-portal-preview-frame"]');
        await page.getByTestId(`content-preview-lang-${locale}`).click();
        await expect(frame.getByRole("heading", { level: 1 })).toHaveText(locale === "id" ? event.title_id : event.title);
        for (const [device, width] of [["mobile", 390], ["tablet", 768], ["desktop", 1280]] as const) {
            await page.getByTestId(`content-preview-device-${device}`).click();
            await expect(page.getByTestId("event-portal-preview-frame")).toHaveCSS("width", `${width}px`);
            await expect.poll(() => page.getByTestId("event-portal-preview-frame").evaluate((node: HTMLIFrameElement) => node.contentWindow!.innerWidth)).toBe(width - 2);
            const actual = await page.getByTestId("event-portal-preview-frame").evaluate((node: HTMLIFrameElement) => node.contentWindow!.innerWidth);
            expect(actual).toBeGreaterThanOrEqual(width - 2);
            expect(actual).toBeLessThanOrEqual(width);
            expect(await frame.locator("html").evaluate(node => node.scrollWidth <= node.ownerDocument.defaultView!.innerWidth + 1)).toBe(true);
        }
        await expect(frame.getByLabel(/Full name/)).toBeDisabled();
        await frame.getByTestId("registration-form").evaluate(form => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
        expect(registrations).toBe(0);
        expect(await frame.locator("body").innerHTML()).not.toContain("PRIVATE_INVITE_NEVER_RENDER");
        const initialDevice = info.project.name.startsWith("mobile") ? "mobile" : info.project.name.startsWith("tablet") ? "tablet" : "desktop";
        await page.getByTestId(`content-preview-device-${initialDevice}`).click();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath("cms-portal-preview.png"), fullPage: true });
        await frame.getByTestId("event-detail-back").focus();
        await page.keyboard.press("Escape");
        await expect(page.getByTestId("content-preview-button")).toBeFocused();
        await page.goto("admin/content/events");
        await expect(page.getByTestId("content-row-design")).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.screenshot({ path: info.outputPath("cms-events-list.png"), fullPage: true });
    });

    test(`news article hero fits one viewport height across viewports and scales (${locale})`, async ({ context, page, baseURL }) => {
        const longPost = {
            id: "news-viewport-gate",
            slug: "surrogate-antenna-ami-scada-research-2026",
            title: "Surrogate antenna optimization and smart metering ecosystem studies (2026)",
            title_id: "Optimasi antena berbasis surrogate dan prioritisasi AMI perkotaan (2026)",
            subtitle: "2026 TNL publications connect surrogate-assisted RF design, urban smart-grid prioritization, VHF/UHF propagation, and SCADA security datasets.",
            subtitle_id: "Rangkaian publikasi 2026 memadukan optimasi antena RF berbasis surrogate, prioritisasi AMI perkotaan, model propagasi VHF/UHF, dan dataset keamanan SCADA.",
            excerpt: "Dr. Ir. Achmad Affandi and Prof. Eko Setijadi published surrogate-assisted microstrip antenna optimization alongside Fuzzy AHP smart-metering studies at ISITIA 2026.",
            excerpt_id: "Dr. Ir. Achmad Affandi dan Prof. Eko Setijadi menerbitkan kerangka optimasi antena mikrostrip berbasis surrogate serta studi ekosistem AMI perkotaan pada ISITIA 2026.",
            category: "Research",
            author: "Telecommunication Network Laboratory",
            published_at: "2026-11-22T05:30:56Z",
            featured: true,
            source_url: "https://doi.org/10.48084/etasr.18616",
            source_label: "Read ETASR Paper",
            tags: ["smart grid", "microstrip antenna", "ISITIA", "ETASR"],
            cover_url: "/assets/events/portal-network.svg",
            cover_alt: "Engineering research presentation and laboratory symposium",
            hero_image: "/assets/events/portal-network.svg",
            hero_position: "center",
            portal_accent: "sand",
            gallery_images: [],
            related: [],
            body: "<p>Lead summary covering 2026 research output from Room B-301.</p><h2>Surrogate Antenna Optimization</h2><p>Multi-parameter tuning across simultaneous constraints.</p><blockquote>Bridging RF precision with urban digital infrastructure.</blockquote>",
            body_id: "<p>Ringkasan utama riset laboratorium tahun 2026 dari Ruang B-301.</p><h2>Optimasi Antena Berbasis Surrogate</h2><p>Penalaan multi-parameter secara efisien.</p><blockquote>Mempertemukan ketelitian RF dengan infrastruktur digital perkotaan.</blockquote>",
            status: "published",
        };
        await context.route(/^https?:\/\//, route => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        await page.route("**/api/public/posts/**", route => route.fulfill({ json: longPost }));
        await page.goto("news/surrogate-antenna-ami-scada-research-2026");
        await expect(page.getByTestId("article-title")).toBeVisible();
        await page.evaluate(() => document.fonts.ready);

        const initialViewport = page.viewportSize()!;
        const checkSizes = initialViewport.width >= 768
            ? [initialViewport, { width: 1280, height: 720 }, { width: 768, height: 1024 }]
            : [initialViewport];

        for (const size of checkSizes) {
            await page.setViewportSize(size);
            await expect.poll(async () => {
                return page.evaluate(() => {
                    const masthead = document.querySelector(".article-masthead")?.getBoundingClientRect();
                    const factsBar = document.querySelector(".article-facts-bar")?.getBoundingClientRect();
                    const title = document.querySelector('[data-testid="article-title"]')?.getBoundingClientRect();
                    const heroCopy = document.querySelector(".article-hero-copy")?.getBoundingClientRect();
                    const scroller = document.documentElement;
                    if (!masthead || !factsBar || !title || !heroCopy) return null;
                    return {
                        mastheadHeight: Math.round(masthead.height),
                        factsBottom: Math.round(factsBar.bottom),
                        factsAboveCopy: factsBar.top >= heroCopy.bottom - 1,
                        viewportHeight: window.innerHeight,
                        overflowX: scroller.scrollWidth > window.innerWidth + 1,
                    };
                });
            }).toMatchObject({
                overflowX: false,
                factsAboveCopy: true,
            });
            const metrics = await page.evaluate(() => {
                const masthead = document.querySelector(".article-masthead")!.getBoundingClientRect();
                const factsBar = document.querySelector(".article-facts-bar")!.getBoundingClientRect();
                return {
                    mastheadHeight: masthead.height,
                    factsBottom: factsBar.bottom,
                    viewportHeight: window.innerHeight,
                };
            });
            expect(metrics.mastheadHeight, `Hero masthead exceeds 1dvh at ${size.width}x${size.height}`).toBeLessThanOrEqual(metrics.viewportHeight + 2);
            expect(metrics.factsBottom, `Facts bar extends below fold at ${size.width}x${size.height}`).toBeLessThanOrEqual(metrics.viewportHeight + 2);
        }

        await page.setViewportSize(initialViewport);
        await page.evaluate(async () => {
            document.documentElement.style.setProperty("font-size", "200%");
            await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        });
        await expect.poll(() => page.evaluate(() => {
            const heroCopy = document.querySelector(".article-hero-copy")?.getBoundingClientRect();
            const factsBar = document.querySelector(".article-facts-bar")?.getBoundingClientRect();
            return {
                overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
                nonOverlapping: Boolean(heroCopy && factsBar && factsBar.top >= heroCopy.bottom - 1),
            };
        })).toEqual({ overflowX: false, nonOverlapping: true });
    });

    test(`footer keeps proportional short-page height, settled TNL wordmark, and AA contrast (${locale})`, async ({ context, page, baseURL }, info) => {
        await context.route(/^https?:\/\//, route => new URL(route.request().url()).origin === new URL(baseURL!).origin ? route.continue() : route.abort());
        await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
        await page.emulateMedia({ reducedMotion: "no-preference" });
        const isDesktop = info.project.name.startsWith("desktop");
        await page.setViewportSize(isDesktop ? { width: 1440, height: 1400 } : { width: 375, height: 1400 });

        // Short page (/verify): <main> must not force a 100dvh void pushing the footer off-screen.
        await page.goto("verify");
        const footer = page.getByTestId("site-footer");
        await expect(page.getByTestId("verify-page")).toBeVisible();
        await expect(footer).toBeVisible();
        await page.evaluate(() => document.fonts.ready);

        const preScroll = await page.evaluate(() => {
            const main = document.getElementById("main-content")!;
            const footerEl = document.querySelector<HTMLElement>('[data-testid="site-footer"]')!;
            return {
                overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
                mainHeight: main.getBoundingClientRect().height,
                footerTop: footerEl.getBoundingClientRect().top,
                viewportHeight: window.innerHeight,
            };
        });
        expect(preScroll.overflowX).toBe(false);
        expect(preScroll.mainHeight, "short page <main> should not force 100dvh height").toBeLessThan(preScroll.viewportHeight - 90);
        expect(preScroll.footerTop, "footer should enter the tall viewport on short pages").toBeLessThan(preScroll.viewportHeight);

        await footer.getByTestId("footer-wordmark").scrollIntoViewIfNeeded();
        await expect(footer.getByTestId("footer-wordmark")).toHaveAttribute("data-revealed", "true");
        const shortPage = await page.evaluate(() => {
            const footerEl = document.querySelector<HTMLElement>('[data-testid="site-footer"]')!;
            const wordmark = footerEl.querySelector<HTMLElement>('[data-testid="footer-wordmark"]')!;
            const letters = Array.from(wordmark.querySelectorAll<HTMLElement>(".signal-footer-letter"));
            const wb = wordmark.getBoundingClientRect();
            return {
                wordmarkOverflow: getComputedStyle(wordmark).overflow,
                letters: letters.map((el) => {
                    const r = el.getBoundingClientRect();
                    return {
                        text: el.textContent,
                        opacity: Number.parseFloat(getComputedStyle(el).opacity),
                        insideX: r.left >= wb.left - 1 && r.right <= wb.right + 1,
                    };
                }),
            };
        });
        expect(shortPage.wordmarkOverflow).toBe("clip");
        expect(shortPage.letters.map((l) => l.text)).toEqual(["T", "N", "L"]);
        for (const letter of shortPage.letters) {
            expect(letter.opacity, letter.text ?? "").toBe(1);
            expect(letter.insideX, letter.text ?? "").toBe(true);
        }

        const footerAxe = await new AxeBuilder({ page }).include('[data-testid="site-footer"]').withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
        expect(footerAxe.violations, JSON.stringify(footerAxe.violations)).toEqual([]);

        // Long page (/): scrolling to footer reveals the Cronicle bar and wordmark cleanly.
        await page.setViewportSize(isDesktop ? { width: 1280, height: 800 } : { width: 375, height: 812 });
        await page.goto("");
        await expect(page.getByTestId("home-page")).toBeVisible();
        await footer.scrollIntoViewIfNeeded();
        await expect(footer.getByTestId("footer-wordmark")).toHaveAttribute("data-revealed", "true");
        await expect.poll(async () => footer.evaluate((el) =>
            Array.from(el.querySelectorAll<HTMLElement>(".signal-footer-letter")).map((l) => Number.parseFloat(getComputedStyle(l).opacity))
        )).toEqual([1, 1, 1]);
        const longLayout = await footer.evaluate((el) => {
            const bar = el.querySelector<HTMLElement>(".signal-footer-bar")!;
            const topBtn = el.querySelector<HTMLElement>('[data-testid="footer-back-to-top-button"]')!;
            return {
                overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
                barVisible: bar.getBoundingClientRect().height > 0,
                topBtnMarginStart: getComputedStyle(topBtn).marginInlineStart,
            };
        });
        expect(longLayout.overflowX).toBe(false);
        expect(longLayout.barVisible).toBe(true);
        if (isDesktop) expect(longLayout.topBtnMarginStart).not.toBe("0px");
        else expect(longLayout.topBtnMarginStart).toBe("0px");
    });
}
