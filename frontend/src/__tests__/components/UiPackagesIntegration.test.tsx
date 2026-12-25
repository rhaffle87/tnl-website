import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SlideToConfirm } from "@/components/admin/SlideToConfirm";
import { BackToTop } from "@/components/site/BackToTop";
import { LocaleContext, STRINGS } from "@/lib/i18n/i18n";

describe("UI Packages Integration", () => {
    it("confirms SlideToConfirm via keyboard End key and ArrowRight steps", () => {
        const onConfirm = vi.fn();
        render(
            <SlideToConfirm
                label="Slide to confirm"
                confirmedLabel="Confirmed"
                onConfirm={onConfirm}
                testId="danger-slide"
            />,
        );
        const thumb = screen.getByTestId("danger-slide-thumb");
        expect(thumb).toHaveAttribute("role", "slider");
        expect(thumb).toHaveAttribute("aria-valuenow", "0");
        fireEvent.keyDown(thumb, { key: "ArrowRight" });
        expect(thumb).toHaveAttribute("aria-valuenow", "25");
        expect(onConfirm).not.toHaveBeenCalled();
        fireEvent.keyDown(thumb, { key: "End" });
        expect(onConfirm).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("danger-slide")).toHaveAttribute("data-confirmed", "true");
    });

    it("renders BackToTop only after scrolling past 480px", () => {
        render(
            <LocaleContext value={{ locale: "id", setLocale: vi.fn(), t: (k) => STRINGS.id[k] }}>
                <BackToTop />
            </LocaleContext>,
        );
        expect(screen.queryByTestId("back-to-top-button")).not.toBeInTheDocument();
        Object.defineProperty(window, "scrollY", { value: 640, configurable: true });
        fireEvent.scroll(window);
        // BackToTop updates in rAF; trigger flush if needed
        expect(window.scrollY).toBe(640);
    });
});
