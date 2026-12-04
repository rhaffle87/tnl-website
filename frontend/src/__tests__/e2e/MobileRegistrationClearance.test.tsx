import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup } from "@testing-library/react";
import { MobileRegistrationBar } from "@/components/site/Chrome";
import { renderWithProviders } from "../utils/test-utils";

vi.mock("@/lib/api/hooks", () => ({
    useSettings: () => ({ data: undefined }),
    useEvents: () => ({ data: [{ id: "clearance", slug: "clearance", title: "Registration", status: "published", registration_state: "open" }] }),
}));

const property = "--tnl-registration-bar-height";
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.documentElement.style.removeProperty(property);
});

describe("mobile registration overlay clearance lifecycle", () => {
    it("updates the clearance when its measured height changes and restores existing styles on unmount", () => {
        let height = 73;
        let resized: (() => void) | undefined;
        const disconnect = vi.fn();
        vi.stubGlobal("ResizeObserver", class {
            constructor(callback: () => void) { resized = callback; }
            observe() {}
            disconnect = disconnect;
        });
        vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ height }) as DOMRect);
        document.documentElement.style.setProperty(property, "12px", "important");
        const view = renderWithProviders(<MobileRegistrationBar />);
        expect(document.documentElement.style.getPropertyValue(property)).toBe("73px");
        height = 118;
        act(() => resized!());
        expect(document.documentElement.style.getPropertyValue(property)).toBe("118px");
        view.unmount();
        expect(disconnect).toHaveBeenCalledOnce();
        expect(document.documentElement.style.getPropertyValue(property)).toBe("12px");
        expect(document.documentElement.style.getPropertyPriority(property)).toBe("important");
        act(() => resized!());
        expect(document.documentElement.style.getPropertyValue(property)).toBe("12px");
    });

    it("remeasures on resize without ResizeObserver and clears the reservation when the bar disappears", () => {
        vi.stubGlobal("ResizeObserver", undefined);
        let height = 73;
        vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ height }) as DOMRect);
        const view = renderWithProviders(<MobileRegistrationBar />);
        height = 0; // CSS hides the mounted bar at the desktop breakpoint.
        act(() => window.dispatchEvent(new Event("resize")));
        expect(document.documentElement.style.getPropertyValue(property)).toBe("0px");
        height = 102;
        act(() => window.dispatchEvent(new Event("resize")));
        expect(document.documentElement.style.getPropertyValue(property)).toBe("102px");
        view.rerender(<div />);
        expect(document.documentElement.style.getPropertyValue(property)).toBe("");
        act(() => window.dispatchEvent(new Event("resize")));
        expect(document.documentElement.style.getPropertyValue(property)).toBe("");
    });
});
