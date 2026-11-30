import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { LocaleProvider } from "@/components/site/SiteLayout";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";
import { ThemePage } from "@/pages/admin/screens/ThemePage";

const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), apply: vi.fn() }));
vi.mock("@/lib/api/api", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/api/api")>(), apiGet: mocks.get, apiPut: mocks.put, apiPost: mocks.post,
}));
vi.mock("@/lib/theme/theme", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/theme/theme")>(), applyThemeTokens: mocks.apply,
}));

const tokens = {
    primary_color: "#223027", emerald_color: "#5D8A6B", obsidian_color: "#0C100E",
    accent_color: "#A8977B", accent_hover_color: "#C2B091", gsm_edition_label: "TNL theme fixture",
    color_black: "#0C100E", color_green: "#223027", color_green_hover: "#1A251E",
    color_tan: "#A8977B", color_tan_text: "#6E604B", color_surface: "#FAF7F2",
    color_border: "rgba(93, 59, 31, 0.12)", color_body: "#141A16",
};
let client: QueryClient;
async function mount(border = tokens.color_border, locale: "en" | "id" = "en") {
    localStorage.setItem("tnl-locale", locale);
    const current = { ...tokens, color_border: border };
    mocks.get.mockResolvedValue({ draft: current, published: current, contrast: [] });
    mocks.put.mockImplementation(async (_path, next) => ({ draft: next }));
    mocks.post.mockImplementation(async (path, next) => path === "/admin/theme/publish" ? { published: next } : { contrast: [] });
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(<QueryClientProvider client={client}><MemoryRouter><LocaleProvider><AdminLocaleProvider><ThemePage /></AdminLocaleProvider></LocaleProvider></MemoryRouter></QueryClientProvider>);
    await screen.findByTestId("theme-color-color_border");
}
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });
afterEach(() => { cleanup(); client?.clear(); });

describe("Supporting theme colour controls", () => {
    it("renders every supporting colour with the same swatch, label and code capsule structure", async () => {
        await mount();
        const keys = ["color_tan_text", "color_green_hover", "color_surface", "color_border", "color_body"];
        const firstRow = screen.getByTestId(`theme-color-row-${keys[0]}`);
        for (const key of keys) {
            expect(screen.getByTestId(`theme-color-row-${key}`).className).toBe(firstRow.className);
            expect(screen.getByTestId(`theme-color-${key}`)).toHaveAttribute("type", "color");
            expect(screen.getByTestId(`theme-color-value-${key}`)).toHaveClass("rounded-full");
            expect(screen.getByTestId(`theme-color-swatch-${key}`)).toHaveAttribute("aria-hidden", "true");
        }
        expect(screen.getByTestId("theme-color-color_border")).toHaveValue("#5d3b1f");
        expect(screen.getByTestId("theme-color-value-color_border")).toHaveValue(tokens.color_border);
        expect(screen.getByTestId("theme-color-swatch-color_border")).toHaveStyle({ backgroundColor: tokens.color_border });
    });

    it("preserves rgba opacity when the native picker changes RGB and saves only on request", async () => {
        await mount();
        fireEvent.change(screen.getByTestId("theme-color-color_border"), { target: { value: "#123456" } });
        expect(screen.getByTestId("theme-color-value-color_border")).toHaveValue("rgba(18, 52, 86, 0.12)");
        expect(mocks.put).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("theme-save-draft-button"));
        await waitFor(() => expect(mocks.put).toHaveBeenCalledWith("/admin/theme/draft", { ...tokens, color_border: "rgba(18, 52, 86, 0.12)" }));
        expect(mocks.post.mock.calls.some(([path]) => path === "/admin/theme/publish")).toBe(false);
    });

    it("keeps the manually entered alpha and exact value in the draft payload", async () => {
        await mount();
        const value = "rgba(93, 59, 31, 0.24)";
        fireEvent.change(screen.getByTestId("theme-color-value-color_border"), { target: { value } });
        expect(screen.getByTestId("theme-color-swatch-color_border")).toHaveStyle({ backgroundColor: value });
        expect(screen.getByTestId("theme-color-color_border")).toHaveValue("#5d3b1f");
        fireEvent.click(screen.getByTestId("theme-save-draft-button"));
        await waitFor(() => expect(mocks.put).toHaveBeenCalledWith("/admin/theme/draft", { ...tokens, color_border: value }));
    });

    it("retains hexadecimal editing for opaque colours", async () => {
        await mount();
        fireEvent.change(screen.getByTestId("theme-color-color_surface"), { target: { value: "#eeeedd" } });
        expect(screen.getByTestId("theme-color-value-color_surface")).toHaveValue("#eeeedd");
        fireEvent.click(screen.getByTestId("theme-publish-button"));
        await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/admin/theme/publish", { ...tokens, color_surface: "#eeeedd" }));
        expect(mocks.put).not.toHaveBeenCalled();
    });

    it.each(["0", "1"])("preserves alpha %s rather than treating it as missing", async (alpha) => {
        await mount(`rgba(93, 59, 31, ${alpha})`);
        fireEvent.change(screen.getByTestId("theme-color-color_border"), { target: { value: "#123456" } });
        expect(screen.getByTestId("theme-color-value-color_border")).toHaveValue(`rgba(18, 52, 86, ${alpha})`);
    });

    it("preserves the alpha byte when an eight-digit hex colour is edited", async () => {
        await mount("#5D3B1F1F");
        expect(screen.getByTestId("theme-color-color_border")).toHaveValue("#5d3b1f");
        fireEvent.change(screen.getByTestId("theme-color-color_border"), { target: { value: "#123456" } });
        expect(screen.getByTestId("theme-color-value-color_border")).toHaveValue("#1234561F");
    });

    it("allows text correction without silently replacing an unsupported colour", async () => {
        await mount("not-a-colour");
        expect(screen.getByTestId("theme-color-color_border")).toBeDisabled();
        const code = screen.getByTestId("theme-color-value-color_border");
        expect(code).toHaveValue("not-a-colour");
        fireEvent.change(code, { target: { value: tokens.color_border } });
        expect(screen.getByTestId("theme-color-color_border")).toBeEnabled();
        expect(mocks.put).not.toHaveBeenCalled();
    });

    it("translates the editable code label while preserving an accessible swatch name", async () => {
        await mount(tokens.color_border, "id");
        expect(screen.getByLabelText("Nilai warna: Lines and borders")).toHaveValue(tokens.color_border);
        expect(screen.getByLabelText("Lines and borders", { selector: 'input[type="color"]' })).toBeInTheDocument();
    });
});
