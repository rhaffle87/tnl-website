import { Profiler, StrictMode, type PropsWithChildren } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { domAnimation, frame, LazyMotion, type MotionValue } from "motion/react";
import { CountUp } from "@/components/site/CountUp";

const animateMock = vi.hoisted(() => vi.fn());
vi.mock("motion/react", async (importOriginal) => ({
    ...await importOriginal<typeof import("motion/react")>(),
    animate: animateMock,
}));

const originalMatchMedia = window.matchMedia;
const observers: MockIntersectionObserver[] = [];
const animations: {
    progress: MotionValue<number>;
    from: number;
    stop: ReturnType<typeof vi.fn>;
    onComplete: () => void;
}[] = [];

class MockIntersectionObserver implements IntersectionObserver {
    readonly root = null;
    readonly rootMargin = "0px";
    readonly scrollMargin = "0px";
    readonly thresholds = [0.4];
    readonly observe = vi.fn();
    readonly disconnect = vi.fn();
    readonly unobserve = vi.fn();
    private callback: IntersectionObserverCallback;

    constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
        observers.push(this);
    }

    takeRecords() { return []; }

    emit(isIntersecting = true) {
        // Allow queued notifications even after disconnect, to exercise stale callbacks.
        this.callback([{ isIntersecting } as IntersectionObserverEntry], this);
    }
}

function MotionProvider({ children }: PropsWithChildren) {
    return <LazyMotion features={domAnimation}>{children}</LazyMotion>;
}

function renderCountUp(value: string) {
    return render(<CountUp value={value} />, { wrapper: MotionProvider });
}

async function advanceProgress(index: number, value: number) {
    await act(async () => {
        animations[index].progress.set(value);
        await new Promise<void>((resolve) => frame.postRender(() => resolve()));
    });
}

function mockMatchMedia(reduce: boolean) {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: reduce && query.includes("reduce"),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
    }));
}

beforeEach(() => {
    observers.length = 0;
    animations.length = 0;
    mockMatchMedia(false);
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
    animateMock.mockReset().mockImplementation((progress: MotionValue<number>, _target: number, options: { onComplete: () => void }) => {
        const animation = { progress, from: progress.get(), stop: vi.fn(), onComplete: options.onComplete };
        animations.push(animation);
        return { stop: animation.stop };
    });
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.matchMedia = originalMatchMedia;
});

describe("CountUp", () => {
    it("keeps the final value visible until an intersection triggers the animation", () => {
        const { container } = renderCountUp("25");
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent("25");
        expect(container.querySelector(".sr-only")).toHaveTextContent("25");
        expect(observers[0].observe).toHaveBeenCalledWith(container.querySelector("[aria-hidden='true']"));
        act(() => observers[0].emit(false));
        expect(animateMock).not.toHaveBeenCalled();
    });

    it("updates ticking digits without React commits and settles on the authored value once", async () => {
        const onRender = vi.fn();
        const { container } = render(
            <Profiler id="counter" onRender={onRender}><CountUp value="0040" /></Profiler>,
            { wrapper: MotionProvider },
        );
        act(() => observers[0].emit());
        expect(animations[0].from).toBe(0);
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent(/^0$/);
        const commits = onRender.mock.calls.length;
        await advanceProgress(0, 0.5);
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent(/^20$/);
        await advanceProgress(0, 0.75);
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent(/^30$/);
        expect(onRender).toHaveBeenCalledTimes(commits);
        expect(container.querySelector(".sr-only")).toHaveTextContent("0040");
        await advanceProgress(0, 1);
        act(() => animations[0].onComplete());
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent("0040");
        act(() => observers[0].emit());
        expect(animateMock).toHaveBeenCalledTimes(1);
    });

    it("skips the animation for reduced-motion users", () => {
        mockMatchMedia(true);
        const { container } = renderCountUp("25");
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent("25");
        expect(container.querySelector(".sr-only")).toHaveTextContent("25");
        expect(observers).toHaveLength(0);
        expect(animateMock).not.toHaveBeenCalled();
    });

    it.each(["0", "00", "B-301"])("shows %s without animating", (value) => {
        const { container } = renderCountUp(value);
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent(value);
        expect(container.querySelector(".sr-only")).toHaveTextContent(value);
        expect(observers).toHaveLength(0);
        expect(animateMock).not.toHaveBeenCalled();
    });

    it("shows the final value when IntersectionObserver is unavailable", () => {
        vi.stubGlobal("IntersectionObserver", undefined);
        const { container } = renderCountUp("25");
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent("25");
        expect(container.querySelector(".sr-only")).toHaveTextContent("25");
        expect(animateMock).not.toHaveBeenCalled();
    });

    it("stops a replaced animation and restarts from zero on the current observed node", async () => {
        const { rerender, container } = renderCountUp("40");
        act(() => observers[0].emit());
        await advanceProgress(0, 0.5);
        rerender(<CountUp value="80" />);
        expect(animations[0].stop).toHaveBeenCalledTimes(1);
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent(/^80$/);
        expect(container.querySelector(".sr-only")).toHaveTextContent("80");
        expect(observers[1].observe).toHaveBeenCalledWith(container.querySelector("[aria-hidden='true']"));
        act(() => observers[0].emit());
        expect(animateMock).toHaveBeenCalledTimes(1);
        act(() => observers[1].emit());
        expect(animations[1].from).toBe(0);
        await advanceProgress(1, 0.25);
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent(/^20$/);
        act(() => animations[0].onComplete());
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent(/^20$/);
        act(() => animations[1].onComplete());
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent(/^80$/);
    });

    it("resets progress when the value changes after completion", async () => {
        const { rerender, container } = renderCountUp("40");
        act(() => observers[0].emit());
        await advanceProgress(0, 1);
        act(() => animations[0].onComplete());
        rerender(<CountUp value="60" />);
        act(() => observers[1].emit());
        expect(animations[1].from).toBe(0);
        await advanceProgress(1, 0.5);
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent(/^30$/);
        expect(container.querySelector(".sr-only")).toHaveTextContent("60");
    });

    it.each(["0", "B-301"])("stops ticking when the value is replaced with %s", async (value) => {
        const { rerender, container } = renderCountUp("40");
        act(() => observers[0].emit());
        await advanceProgress(0, 0.5);
        rerender(<CountUp value={value} />);
        expect(animations[0].stop).toHaveBeenCalledTimes(1);
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent(value);
        expect(container.querySelector(".sr-only")).toHaveTextContent(value);
        act(() => {
            observers[0].emit();
            animations[0].onComplete();
        });
        expect(animateMock).toHaveBeenCalledTimes(1);
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent(value);
    });

    it("stops an active animation when a replacement cannot use IntersectionObserver", () => {
        const { rerender, container } = renderCountUp("40");
        act(() => observers[0].emit());
        vi.stubGlobal("IntersectionObserver", undefined);
        rerender(<CountUp value="80" />);
        expect(animations[0].stop).toHaveBeenCalledTimes(1);
        expect(container.querySelector("[aria-hidden='true']")).toHaveTextContent(/^80$/);
        expect(container.querySelector(".sr-only")).toHaveTextContent("80");
        expect(animateMock).toHaveBeenCalledTimes(1);
    });

    it("disconnects on unmount before visibility and ignores queued intersections", () => {
        const { unmount } = renderCountUp("40");
        unmount();
        expect(observers[0].disconnect).toHaveBeenCalledTimes(1);
        act(() => observers[0].emit());
        expect(animateMock).not.toHaveBeenCalled();
    });

    it("stops on unmount during animation and ignores later callbacks", () => {
        const { unmount } = renderCountUp("40");
        act(() => observers[0].emit());
        unmount();
        expect(animations[0].stop).toHaveBeenCalledTimes(1);
        expect(observers[0].disconnect).toHaveBeenCalledTimes(2);
        act(() => {
            observers[0].emit();
            animations[0].onComplete();
        });
        expect(animateMock).toHaveBeenCalledTimes(1);
    });

    it("ignores the disposed observer from StrictMode effect replay", () => {
        const { unmount } = render(<StrictMode><MotionProvider><CountUp value="40" /></MotionProvider></StrictMode>);
        expect(observers).toHaveLength(2);
        expect(observers[0].disconnect).toHaveBeenCalledTimes(1);
        act(() => observers[0].emit());
        expect(animateMock).not.toHaveBeenCalled();
        act(() => observers[1].emit());
        expect(animateMock).toHaveBeenCalledTimes(1);
        unmount();
        expect(animations[0].stop).toHaveBeenCalledTimes(1);
    });
});
