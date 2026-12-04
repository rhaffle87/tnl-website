import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LazyMotion, domAnimation } from "motion/react";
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
});
