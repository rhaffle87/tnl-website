import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyThemeTokens, persistThemeMode, useThemeMode } from "@/lib/theme/theme";

function ThemeProbe() {
    const { mode, isDark, toggleTheme } = useThemeMode();
    return (
        <div>
            <span data-testid="mode">{mode}</span>
            <span data-testid="is-dark">{String(isDark)}</span>
            <button type="button" onClick={toggleTheme} data-testid="toggle">
                Toggle
            </button>
        </div>
    );
}

describe("ThemeTokens and useThemeMode consistency", () => {
    beforeEach(() => {
        localStorage.clear();
        document.documentElement.classList.remove("dark");
        document.documentElement.removeAttribute("style");
        document.head.innerHTML = '<meta name="color-scheme" content="light dark">';
    });

    afterEach(() => {
        vi.restoreAllMocks();
        document.documentElement.classList.remove("dark");
        document.documentElement.removeAttribute("style");
    });

    it("applies custom light tokens via --gsm-emerald-light without setting inline --gsm-emerald", () => {
        applyThemeTokens({
            primary_color: "#1B2E24",
            emerald_color: "#3F7C59",
            obsidian_color: "#090D0B",
            accent_color: "#B49F7E",
            accent_hover_color: "#CCB794",
            color_tan_text: "#645642",
            color_surface: "#F6F3EC",
            color_border: "rgba(34, 48, 39, 0.16)",
            color_body: "#161C18",
            color_green_hover: "#132119",
        });

        const s = document.documentElement.style;
        expect(s.getPropertyValue("--gsm-primary")).toBe("#1B2E24");
        expect(s.getPropertyValue("--gsm-emerald-light")).toBe("#3F7C59");
        expect(s.getPropertyValue("--gsm-emerald")).toBe("");
        expect(s.getPropertyValue("--tnl-surface-light")).toBe("#F6F3EC");
        expect(s.getPropertyValue("--tnl-body-light")).toBe("#161C18");
        expect(s.getPropertyValue("--tnl-tan-text-light")).toBe("#645642");
        expect(s.getPropertyValue("--tnl-border-light")).toBe("rgba(34, 48, 39, 0.16)");
        expect(s.getPropertyValue("--tnl-green-hover")).toBe("#132119");
    });

    it("keeps multiple mounted useThemeMode consumers and DOM classes in sync", () => {
        render(
            <>
                <ThemeProbe />
                <ThemeProbe />
            </>,
        );

        const modes = screen.getAllByTestId("mode");
        expect(modes.map((m) => m.textContent)).toEqual(["light", "light"]);

        fireEvent.click(screen.getAllByTestId("toggle")[0]);
        expect(modes.map((m) => m.textContent)).toEqual(["dark", "dark"]);
        expect(document.documentElement.classList.contains("dark")).toBe(true);
        expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute("content")).toBe("dark");
        expect(localStorage.getItem("tnl-theme")).toBe("dark");

        act(() => {
            persistThemeMode("light");
        });
        expect(modes.map((m) => m.textContent)).toEqual(["light", "light"]);
        expect(document.documentElement.classList.contains("dark")).toBe(false);
    });

    it("tracks OS color-scheme changes only when no explicit preference is stored", () => {
        let listener: ((event: MediaQueryListEvent) => void) | undefined;
        vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: (_event: string, cb: EventListenerOrEventListenerObject) => {
                listener = cb as (event: MediaQueryListEvent) => void;
            },
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }));

        render(<ThemeProbe />);
        expect(screen.getByTestId("mode").textContent).toBe("light");

        act(() => {
            listener?.({ matches: true } as MediaQueryListEvent);
        });
        expect(screen.getByTestId("mode").textContent).toBe("dark");
        expect(document.documentElement.classList.contains("dark")).toBe(true);

        localStorage.setItem("tnl-theme", "invalid-mode");
        act(() => {
            listener?.({ matches: false } as MediaQueryListEvent);
        });
        expect(screen.getByTestId("mode").textContent).toBe("light");
        expect(document.documentElement.classList.contains("dark")).toBe(false);

        localStorage.setItem("tnl-theme", "light");
        act(() => {
            listener?.({ matches: true } as MediaQueryListEvent);
        });
        expect(screen.getByTestId("mode").textContent).toBe("light");
        expect(document.documentElement.classList.contains("dark")).toBe(false);
    });
});
