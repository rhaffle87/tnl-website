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

        it("keeps above-fold elements visible, reveals below-fold once with max 6 stagger items, and honors reduced-motion", () => {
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
                above.getBoundingClientRect = () => ({ top: 40, height: 100 } as DOMRect);
                host.appendChild(above);

                const belowItems: HTMLElement[] = [];
                for (let i = 0; i < 8; i++) {
                    const el = document.createElement("div");
                    el.className = i === 0 ? "signal-reveal-clip" : "tnl-scroll-reveal";
                    el.getBoundingClientRect = () => ({ top: 1400 + i * 50, height: 120 } as DOMRect);
                    host.appendChild(el);
                    belowItems.push(el);
                }

                const stop = observeSignalReveals(host);
                expect(above.dataset.revealState).toBe("visible");
                expect(observeSpy).toHaveBeenCalledTimes(8);
                belowItems.forEach((el) => expect(el.dataset.revealState).toBe("pending"));

                capturedCb!(
                    belowItems.map((target) => ({ isIntersecting: true, intersectionRatio: 1, target }) as unknown as IntersectionObserverEntry),
                    {} as IntersectionObserver,
                );

                belowItems.forEach((el, idx) => {
                    expect(el.dataset.revealState).toBe("revealed");
                    expect(el.style.getPropertyValue("--reveal-i")).toBe(String(Math.min(idx, 5)));
                    expect(unobserveSpy).toHaveBeenCalledWith(el);
                });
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
                rmEl.getBoundingClientRect = () => ({ top: 2000, height: 120 } as DOMRect);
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
            card.getBoundingClientRect = () => ({ top: 1400, height: 120 } as DOMRect);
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
            card.getBoundingClientRect = () => ({ top: 1400, height: 120 } as DOMRect);
            host.appendChild(card);
            try {
                const stop = observeSignalReveals(host);
                expect(observeSpy).toHaveBeenCalledWith(card);
                callback!([{ isIntersecting: true, intersectionRatio: 1, target: card } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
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

    describe("Stage 6: Scroll-Linked Exit Animation", () => {
        it("defines .signal-scroll-exit inside view()/exit range with gentle opacity and translate and honors reduced-motion", () => {
            const css = readFileSync(path.resolve(process.cwd(), "src/index.css"), "utf8");
            expect(css).toMatch(/@keyframes signal-scroll-exit\s*\{[\s\S]*?from\s*\{[\s\S]*?opacity:\s*1;[\s\S]*?translate:\s*0\s+0;/);
            expect(css).toMatch(/@keyframes signal-scroll-exit\s*\{[\s\S]*?to\s*\{[\s\S]*?opacity:\s*0\.[56]\d*;[\s\S]*?translate:\s*0\s+calc\(var\(--signal-rise\)\s*\*\s*-1\);/);
            expect(css).toMatch(/@supports\s*\(\(animation-timeline:\s*view\(\)\)\s+and\s+\(animation-range:\s*exit\)\)\s*\{[\s\S]*?\.signal-scroll-exit\s*\{[\s\S]*?animation:\s*signal-scroll-exit linear both;[\s\S]*?animation-range:\s*exit 0% exit 70%;/);
            expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.signal-scroll-exit[\s\S]*?opacity:\s*1\s*!important;/);
            expect(css).toMatch(/@keyframes signal-scroll-fade\s*\{[\s\S]*?from\s*\{[\s\S]*?opacity:\s*1;[\s\S]*?translate:\s*0\s+0;/);
            expect(css).toMatch(/@keyframes signal-scroll-fade\s*\{[\s\S]*?to\s*\{[\s\S]*?opacity:\s*0\.1\d*;[\s\S]*?translate:\s*0\s+calc\(var\(--signal-rise\)\s*\*\s*-2\.25\);/);
            expect(css).toMatch(/\.signal-scroll-fade\s*\{[\s\S]*?animation:\s*signal-scroll-fade linear both;[\s\S]*?animation-range:\s*exit 0% exit 85%;/);
            expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.signal-scroll-fade[\s\S]*?opacity:\s*1\s*!important;/);
        });

        it("keeps exit separate from reveal-state nodes so revealed elements in the viewport remain fully visible", () => {
            const OriginalIO = globalThis.IntersectionObserver;
            let callback: IntersectionObserverCallback | undefined;
            class MockIO {
                constructor(cb: IntersectionObserverCallback) { callback = cb; }
                observe = vi.fn();
                unobserve = vi.fn();
                disconnect = vi.fn();
            }
            globalThis.IntersectionObserver = MockIO as unknown as typeof IntersectionObserver;

            const host = document.createElement("div");
            const exitGrid = document.createElement("div");
            exitGrid.className = "signal-scroll-exit";
            const revealedCard = document.createElement("article");
            revealedCard.className = "tnl-scroll-reveal";
            revealedCard.getBoundingClientRect = () => ({ top: 1400, height: 220 } as DOMRect);
            exitGrid.appendChild(revealedCard);
            host.appendChild(exitGrid);

            try {
                const stop = observeSignalReveals(host);
                expect(exitGrid.dataset.revealState).toBeUndefined();
                expect(revealedCard.dataset.revealState).toBe("pending");
                callback!([{ isIntersecting: true, intersectionRatio: 1, target: revealedCard } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
                expect(revealedCard.dataset.revealState).toBe("revealed");
                expect(revealedCard.classList.contains("signal-scroll-exit")).toBe(false);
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
