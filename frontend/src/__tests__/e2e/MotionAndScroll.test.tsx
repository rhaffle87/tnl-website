import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LazyMotion, domAnimation } from "motion/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { observeSignalReveals } from "@/lib/motion/reveal";
import { ReadingProgressBar } from "@/components/site/ReadingProgressBar";
import { SmoothScrollProvider, useSmoothScroll } from "@/components/site/SmoothScrollProvider";
import { SpotlightCard, handleSpotlightPointerMove } from "@/components/site/SpotlightCard";

describe("Precision Engineering Motion Suite", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        // Default: desktop with fine pointer, no reduced motion
        window.matchMedia = vi.fn().mockImplementation((query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }));
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe("ReadingProgressBar Component", () => {
        it("keeps legal pages free from an extra progress overlay", () => {
            const { unmount } = render(
                <MemoryRouter initialEntries={["/privacy"]}>
                    <ReadingProgressBar />
                </MemoryRouter>,
            );

            expect(screen.queryByTestId("reading-progress-bar")).not.toBeInTheDocument();
            unmount();
        });

        it("renders on article detail routes (/news/:slug)", () => {
            render(
                <MemoryRouter initialEntries={["/news/advanced-5g-research"]}>
                    <ReadingProgressBar />
                </MemoryRouter>,
            );

            expect(screen.getByTestId("reading-progress-bar")).toBeInTheDocument();
        });

        it("does NOT render on non-reading pages like home (/) or news index (/news)", () => {
            const { unmount } = render(
                <MemoryRouter initialEntries={["/"]}>
                    <ReadingProgressBar />
                </MemoryRouter>,
            );

            expect(screen.queryByTestId("reading-progress-bar")).not.toBeInTheDocument();
            unmount();

            render(
                <MemoryRouter initialEntries={["/news"]}>
                    <ReadingProgressBar />
                </MemoryRouter>,
            );

            expect(screen.queryByTestId("reading-progress-bar")).not.toBeInTheDocument();
        });
    });

    describe("SmoothScrollProvider Component", () => {
        it.each(["/", "/admin/dashboard", "/privacy"])("uses native scrolling on %s without an animation engine", (route) => {
            function Consumer() {
                const { scrollTo } = useSmoothScroll();
                return <button onClick={() => scrollTo(250, { immediate: true })}>native</button>;
            }
            const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
            render(<MemoryRouter initialEntries={[route]}><SmoothScrollProvider><Consumer /></SmoothScrollProvider></MemoryRouter>);
            fireEvent.click(screen.getByRole("button", { name: "native" }));
            expect(scroll).toHaveBeenLastCalledWith({ top: 250, behavior: "instant" });
        });
        it("honors reduced motion for requested anchor scrolling", () => {
            window.matchMedia = vi.fn().mockReturnValue({ matches: true });
            const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
            function Consumer() {
                const { scrollTo } = useSmoothScroll();
                return <><h2 id="section">Section</h2><button onClick={() => scrollTo("#section")}>Go</button></>;
            }
            render(<MemoryRouter><SmoothScrollProvider><Consumer /></SmoothScrollProvider></MemoryRouter>);
            fireEvent.click(screen.getByRole("button", { name: "Go" }));
            expect(scroll).toHaveBeenLastCalledWith({ top: -96, behavior: "instant" });
        });
    });

    describe("Cursor Spotlight & Micro-Interactions", () => {
        it("handleSpotlightPointerMove sets --spot-x and --spot-y on element style directly", () => {
            const el = document.createElement("div");
            el.getBoundingClientRect = () => ({
                left: 100,
                top: 50,
                width: 200,
                height: 100,
                right: 300,
                bottom: 150,
                x: 100,
                y: 50,
                toJSON: () => {},
            });

            const fakeEvent = {
                clientX: 150,
                clientY: 90,
                currentTarget: el,
            } as unknown as React.PointerEvent<HTMLElement>;

            handleSpotlightPointerMove(fakeEvent);

            expect(el.style.getPropertyValue("--spot-x")).toBe("50px");
            expect(el.style.getPropertyValue("--spot-y")).toBe("40px");
        });

        it("SpotlightCard renders with hairline spotlight classes and updates CSS vars on pointer move", () => {
            render(
                <LazyMotion features={domAnimation} strict>
                    <SpotlightCard data-testid="test-spotlight-card">
                        <span>Card Content</span>
                    </SpotlightCard>
                </LazyMotion>,
            );

            const card = screen.getByTestId("test-spotlight-card");
            expect(card).toHaveClass("tnl-card-spotlight");
            expect(card).toHaveClass("tnl-scroll-reveal");

            card.getBoundingClientRect = () => ({
                left: 0,
                top: 0,
                width: 300,
                height: 200,
                right: 300,
                bottom: 200,
                x: 0,
                y: 0,
                toJSON: () => {},
            });

            fireEvent.pointerMove(card, { clientX: 75, clientY: 45 });

            expect(card.style.getPropertyValue("--spot-x")).toBe("75px");
            expect(card.style.getPropertyValue("--spot-y")).toBe("45px");
        });
    });

    describe("Stage 1: Signal Motion Tokens & Once-Only Reveal", () => {
        it("declares --signal-ease, --signal-dur-enter, --signal-dur-leave, and --signal-rise in :root", () => {
            const css = readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
            const rootBlock = css.slice(css.indexOf(":root {"), css.indexOf("\n.dark {"));
            expect(rootBlock).toContain("--signal-ease:");
            expect(rootBlock).toContain("--signal-dur-enter:");
            expect(rootBlock).toContain("--signal-dur-leave:");
            expect(rootBlock).toContain("--signal-rise:");
        });

        it("keeps above-fold elements visible, pops below-fold elements in/out bidirectionally, and honors reduced-motion", () => {
            const OriginalIO = globalThis.IntersectionObserver;
            let capturedCb: IntersectionObserverCallback | null = null;
            const observeSpy = vi.fn();
            const unobserveSpy = vi.fn();
            const disconnectSpy = vi.fn();

            class MockIO {
                constructor(cb: IntersectionObserverCallback) { capturedCb = cb; }
                observe = observeSpy;
                unobserve = unobserveSpy;
                disconnect = disconnectSpy;
                takeRecords = () => [];
                root = null;
                rootMargin = "";
                thresholds = [];
            }
            globalThis.IntersectionObserver = MockIO as unknown as typeof IntersectionObserver;

            const host = document.createElement("div");
            try {
                const above = document.createElement("div");
                above.className = "tnl-scroll-reveal";
                above.getBoundingClientRect = () => ({ top: 40, bottom: 140, height: 100 } as DOMRect);
                host.appendChild(above);

                const belowItems: HTMLElement[] = [];
                for (let i = 0; i < 8; i++) {
                    const el = document.createElement("div");
                    el.className = i === 0 ? "signal-reveal-clip" : "tnl-scroll-reveal";
                    el.getBoundingClientRect = () => ({ top: 1400 + i * 50, bottom: 1520 + i * 50, height: 120 } as DOMRect);
                    host.appendChild(el);
                    belowItems.push(el);
                }

                const stop = observeSignalReveals(host);
                expect(above.dataset.revealState).toBe("visible");
                // Compact visible elements + below-fold elements are observed for bidirectional scroll-out/in
                expect(observeSpy).toHaveBeenCalledTimes(9);
                belowItems.forEach((el) => expect(el.dataset.revealState).toBe("pending"));

                capturedCb!(
                    belowItems.map((target) => ({ isIntersecting: true, intersectionRatio: 1, target, boundingClientRect: { top: 200, bottom: 320, height: 120 } }) as unknown as IntersectionObserverEntry),
                    {} as IntersectionObserver,
                );

                belowItems.forEach((el, idx) => {
                    expect(el.dataset.revealState).toBe("revealed");
                    expect(el.style.getPropertyValue("--reveal-i")).toBe(String(Math.min(idx, 5)));
                    expect(unobserveSpy).not.toHaveBeenCalledWith(el);
                });

                // Scrolling past the top edge pops compact elements cleanly upward
                capturedCb!(
                    [{ isIntersecting: false, intersectionRatio: 0, target: belowItems[0], boundingClientRect: { top: -150, bottom: -30, height: 120 } } as unknown as IntersectionObserverEntry],
                    {} as IntersectionObserver,
                );
                expect(belowItems[0].dataset.revealState).toBe("exited-top");

                // Scrolling back up pops them downward into view
                capturedCb!(
                    [{ isIntersecting: true, intersectionRatio: 1, target: belowItems[0], boundingClientRect: { top: 10, bottom: 130, height: 120 } } as unknown as IntersectionObserverEntry],
                    {} as IntersectionObserver,
                );
                expect(belowItems[0].dataset.revealState).toBe("entered-down");

                stop();
                expect(disconnectSpy).toHaveBeenCalled();

                // Reduced motion marks elements visible immediately without observing
                window.matchMedia = vi.fn().mockImplementation((query: string) => ({
                    matches: query === "(prefers-reduced-motion: reduce)",
                    media: query,
                    onchange: null,
                    addListener: vi.fn(),
                    removeListener: vi.fn(),
                    addEventListener: vi.fn(),
                    removeEventListener: vi.fn(),
                    dispatchEvent: vi.fn(),
                }));
                const rmEl = document.createElement("div");
                rmEl.className = "tnl-scroll-reveal";
                rmEl.getBoundingClientRect = () => ({ top: 2000, bottom: 2120, height: 120 } as DOMRect);
                host.appendChild(rmEl);
                observeSpy.mockClear();
                const stopRm = observeSignalReveals(host);
                expect(rmEl.dataset.revealState).toBe("visible");
                expect(observeSpy).not.toHaveBeenCalled();
                stopRm();
            } finally {
                globalThis.IntersectionObserver = OriginalIO;
            }
        });

        it("keeps pending content visible when its observer is replaced on the same route DOM", () => {
            const OriginalIO = globalThis.IntersectionObserver;
            const observeSpy = vi.fn();
            const disconnectSpy = vi.fn();
            class MockIO {
                observe = observeSpy;
                unobserve = vi.fn();
                disconnect = disconnectSpy;
            }
            globalThis.IntersectionObserver = MockIO as unknown as typeof IntersectionObserver;
            const host = document.createElement("div");
            const card = document.createElement("article");
            card.className = "tnl-scroll-reveal";
            card.getBoundingClientRect = () => ({ top: 1400, bottom: 1520, height: 120 } as DOMRect);
            host.appendChild(card);
            try {
                const stopFirst = observeSignalReveals(host);
                expect(card.dataset.revealState).toBe("pending");
                stopFirst();
                expect(disconnectSpy).toHaveBeenCalledOnce();
                expect(card.dataset.revealState).toBe("visible");
                const stopSecond = observeSignalReveals(host);
                // Query navigation and StrictMode replay retain this DOM node.
                expect(card.dataset.revealState).toBe("visible");
                stopSecond();
            } finally {
                globalThis.IntersectionObserver = OriginalIO;
            }
        });

        it("reattaches stale pending nodes and reveals them on intersection", () => {
            const OriginalIO = globalThis.IntersectionObserver;
            let callback: IntersectionObserverCallback | undefined;
            const observeSpy = vi.fn();
            class MockIO {
                constructor(cb: IntersectionObserverCallback) { callback = cb; }
                observe = observeSpy;
                unobserve = vi.fn();
                disconnect = vi.fn();
            }
            globalThis.IntersectionObserver = MockIO as unknown as typeof IntersectionObserver;
            const host = document.createElement("div");
            const card = document.createElement("article");
            card.className = "tnl-scroll-reveal";
            card.dataset.revealState = "pending";
            card.getBoundingClientRect = () => ({ top: 1400, bottom: 1520, height: 120 } as DOMRect);
            host.appendChild(card);
            try {
                const stop = observeSignalReveals(host);
                expect(observeSpy).toHaveBeenCalledWith(card);
                callback!([{ isIntersecting: true, intersectionRatio: 1, target: card, boundingClientRect: { top: 200, bottom: 320, height: 120 } } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
                expect(card.dataset.revealState).toBe("revealed");
                stop();
                // Cleanup never hides content that has already appeared.
                expect(card.dataset.revealState).toBe("revealed");
                window.matchMedia = vi.fn().mockReturnValue({ matches: true });
                card.dataset.revealState = "pending";
                observeSignalReveals(host)();
                expect(card.dataset.revealState).toBe("visible");
            } finally {
                globalThis.IntersectionObserver = OriginalIO;
            }
        });
    });

    describe("Stage 6: Scroll-Driven Pop-Slide-In & Pop-Slide-Out Animation", () => {
        it("defines .signal-pop-scroll inside view() with backwards entry and forwards exit and honors reduced-motion", () => {
            const css = readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
            expect(css).toContain("@keyframes signal-pop-in-scroll");
            expect(css).toContain("@keyframes signal-pop-out-scroll");
            expect(css).toContain("@keyframes signal-pop-out-up");
            expect(css).toContain("@keyframes signal-pop-out-down");
            expect(css).toMatch(/@supports\s*\(\(animation-timeline:\s*view\(\)\)\s+and\s+\(animation-range:\s*entry\)\)\s*\{[\s\S]*?\.signal-pop-scroll:not\(\[data-reveal-state\]\)\s*\{[\s\S]*?signal-pop-in-scroll auto linear backwards,[\s\S]*?signal-pop-out-scroll auto linear forwards;/);
            expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.signal-pop-scroll[\s\S]*?opacity:\s*1\s*!important;/);
            expect(css).not.toContain("signal-scroll-fade");
            expect(css).not.toContain("signal-scroll-exit");
        });

        it("auto-discovers public headings and cards inside #main-content while preserving revealed state", () => {
            const OriginalIO = globalThis.IntersectionObserver;
            let callback: IntersectionObserverCallback | undefined;
            class MockIO {
                constructor(cb: IntersectionObserverCallback) { callback = cb; }
                observe = vi.fn();
                unobserve = vi.fn();
                disconnect = vi.fn();
            }
            globalThis.IntersectionObserver = MockIO as unknown as typeof IntersectionObserver;

            const host = document.createElement("main");
            host.id = "main-content";
            host.dataset.publicMotion = "true";
            const section = document.createElement("section");
            const container = document.createElement("div");
            container.className = "tnl-container";
            const header = document.createElement("header");
            header.getBoundingClientRect = () => ({ top: 1400, bottom: 1500, height: 100 } as DOMRect);
            const revealedCard = document.createElement("article");
            revealedCard.className = "tnl-scroll-reveal";
            revealedCard.getBoundingClientRect = () => ({ top: 1600, bottom: 1820, height: 220 } as DOMRect);
            container.appendChild(header);
            container.appendChild(revealedCard);
            section.appendChild(container);
            host.appendChild(section);

            try {
                const stop = observeSignalReveals(host);
                expect(header.classList.contains("signal-pop")).toBe(true);
                expect(header.dataset.revealState).toBe("pending");
                expect(revealedCard.dataset.revealState).toBe("pending");
                callback!(
                    [
                        { isIntersecting: true, intersectionRatio: 1, target: header, boundingClientRect: { top: 200, bottom: 300, height: 100 } } as unknown as IntersectionObserverEntry,
                        { isIntersecting: true, intersectionRatio: 1, target: revealedCard, boundingClientRect: { top: 320, bottom: 540, height: 220 } } as unknown as IntersectionObserverEntry,
                    ],
                    {} as IntersectionObserver,
                );
                expect(header.dataset.revealState).toBe("revealed");
                expect(revealedCard.dataset.revealState).toBe("revealed");
                stop();
                expect(revealedCard.dataset.revealState).toBe("revealed");
            } finally {
                globalThis.IntersectionObserver = OriginalIO;
            }
        });
    });

    describe("Stage 7: Smooth Pointer-Scoped Media Hover", () => {
        it("defines shared .signal-media-hover with 500-700ms base transition, scale 1.02-1.04 inside overflow: clip, and no translateY or shadow", () => {
            const hoverCss = readFileSync(path.resolve(process.cwd(), "src/components/site/signal-media-hover.css"), "utf8");
            expect(hoverCss).toContain("overflow: clip;");
            expect(hoverCss).toContain("@media (hover: hover) and (pointer: fine)");
            expect(hoverCss).toMatch(/scale\s+580ms\s+var\(--signal-ease/);
            expect(hoverCss).toMatch(/scale:\s*1\.03;/);
            expect(hoverCss).not.toContain("translateY");
            expect(hoverCss).not.toContain("box-shadow");
            expect(hoverCss).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*transition:\s*none\s*!important/);

            const memberTsx = readFileSync(path.resolve(process.cwd(), "src/components/site/MemberSections.tsx"), "utf8");
            expect(memberTsx).not.toContain("hover:scale-105");
        });
    });
});
