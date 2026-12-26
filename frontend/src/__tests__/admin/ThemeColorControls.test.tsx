import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { LocaleProvider } from "@/components/site/SiteLayout";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";
import { ThemePage } from "@/pages/admin/screens/ThemePage";
import type { ThemeTokens } from "@/lib/types/types";

const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), apply: vi.fn() }));
vi.mock("@/lib/api/api", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/api/api")>(), apiGet: mocks.get, apiPut: mocks.put, apiPost: mocks.post,
}));
vi.mock("@/lib/theme/theme", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/theme/theme")>(), applyThemeTokens: mocks.apply,
}));

const tokens: ThemeTokens = {
    primary_color: "#223027", emerald_color: "#5D8A6B", obsidian_color: "#0C100E",
    accent_color: "#A8977B", accent_hover_color: "#C2B091", gsm_edition_label: "TNL theme fixture",
    color_black: "#0C100E", color_green: "#223027", color_green_hover: "#1A251E",
    color_tan: "#A8977B", color_tan_text: "#6E604B", color_surface: "#FAF7F2",
    color_border: "rgba(93, 59, 31, 0.12)", color_body: "#141A16",
    font_heading: "Poppins", font_body: "Poppins", radius_card: 15, radius_button: 6, section_spacing: 60,
};
const defaults = { ...tokens, color_border: "rgba(34, 48, 39, 0.12)", gsm_edition_label: "GSM Kabinet Keberlanjutan 2026" };
function requireContrastHex(next: ThemeTokens) {
    // Match the colour-format boundary in backend/routers/siteadmin.py; this mock does not calculate contrast ratios.
    const colors = [
        next.primary_color || next.color_green || "#223027",
        next.accent_color || next.color_tan || "#A8977B",
        next.obsidian_color || "#0C100E",
        next.emerald_color || "#5D8A6B",
        next.color_surface || "#ffffff",
        next.color_body,
        next.color_tan_text,
    ];
    if (colors.some((color) => !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(color))) {
        throw new Error("Contrast colors must use #RGB or #RRGGBB hex notation.");
    }
}
let client: QueryClient;
async function mount({ border = tokens.color_border, locale = "en", overrides = {} }: { border?: string; locale?: "en" | "id"; overrides?: Partial<ThemeTokens> } = {}) {
    localStorage.setItem("tnl-locale", locale);
    let current = { ...tokens, color_border: border, ...overrides };
    mocks.get.mockImplementation(async () => ({ draft: current, published: tokens, contrast: [] }));
    mocks.put.mockImplementation(async (_path, next) => { requireContrastHex(next); current = next; return { draft: next }; });
    mocks.post.mockImplementation(async (path, next) => {
        if (path === "/admin/theme/publish" || path === "/admin/theme/contrast") requireContrastHex(next);
        if (path === "/admin/theme/publish") { current = next; return { published: next }; }
        if (path === "/admin/theme/reset") { current = defaults; return { draft: defaults }; }
        return { contrast: [] };
    });
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(<QueryClientProvider client={client}><MemoryRouter><LocaleProvider><AdminLocaleProvider><ThemePage /></AdminLocaleProvider></LocaleProvider></MemoryRouter></QueryClientProvider>);
    await screen.findByTestId("theme-color-color_border");
}
const field = (key: string, part: "value" | "opacity" | "row" | "swatch" | "checkerboard") => screen.getByTestId(`theme-color-${key}-${part}`);
const borderPicker = () => screen.getByTestId("theme-color-color_border");

async function chooseReset(testId: string) {
    await userEvent.click(screen.getByTestId("theme-reset-menu"));
    await userEvent.click(await screen.findByTestId(testId));
    return screen.findByTestId(`${testId}-slide-thumb`);
}

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });
afterEach(() => { cleanup(); client?.clear(); });

describe("Theme colour controls", () => {
    it("uses the same field structure for core and supporting colours, with border alpha controls", async () => {
        await mount();
        const keys = ["primary_color", "emerald_color", "obsidian_color", "accent_color", "accent_hover_color", "color_tan_text", "color_green_hover", "color_surface", "color_border", "color_body"];
        const firstRow = field(keys[0], "row");
        for (const key of keys) {
            expect(field(key, "row").className).toBe(firstRow.className);
            expect(within(field(key, "row")).getByLabelText(/.+/, { selector: 'input[type="color"]' })).toBeEnabled();
            expect(field(key, "value")).toHaveClass("rounded-full");
            expect(field(key, "swatch")).toHaveAttribute("aria-hidden", "true");
            expect(field(key, "checkerboard").getAttribute("style")).toContain("conic-gradient");
            expect(field(key, "checkerboard")).toHaveClass("h-11");
        }
        expect(borderPicker()).toHaveValue("#5d3b1f");
        expect(field("color_border", "value")).toHaveValue(tokens.color_border);
        expect(field("color_border", "swatch")).toHaveStyle({ backgroundColor: tokens.color_border });
        expect(field("color_border", "opacity")).toHaveValue(12);
        expect(field("color_border", "opacity")).toHaveAttribute("min", "0");
        expect(field("color_border", "opacity")).toHaveAttribute("max", "100");
        expect(screen.getAllByRole("spinbutton")).toHaveLength(1);
    });

    it("preserves rgba opacity when the native picker changes RGB and saves only on request", async () => {
        await mount();
        fireEvent.change(borderPicker(), { target: { value: "#123456" } });
        expect(field("color_border", "value")).toHaveValue("rgba(18, 52, 86, 0.12)");
        expect(field("color_border", "opacity")).toHaveValue(12);
        expect(mocks.put).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("theme-save-draft-button"));
        await waitFor(() => expect(mocks.put).toHaveBeenCalledWith("/admin/theme/draft", { ...tokens, color_border: "rgba(18, 52, 86, 0.12)" }));
        expect(mocks.post.mock.calls.some(([path]) => path === "/admin/theme/publish")).toBe(false);
    });

    it("keeps the manually entered alpha and exact value in the draft payload", async () => {
        await mount();
        const value = "rgba(93, 59, 31, 0.24)";
        fireEvent.change(field("color_border", "value"), { target: { value } });
        expect(field("color_border", "swatch")).toHaveStyle({ backgroundColor: value });
        expect(borderPicker()).toHaveValue("#5d3b1f");
        expect(field("color_border", "opacity")).toHaveValue(24);
        fireEvent.click(screen.getByTestId("theme-save-draft-button"));
        await waitFor(() => expect(mocks.put).toHaveBeenCalledWith("/admin/theme/draft", { ...tokens, color_border: value }));
    });

    it("retains hexadecimal editing for opaque colours", async () => {
        await mount();
        fireEvent.change(screen.getByTestId("theme-color-color_surface"), { target: { value: "#eeeedd" } });
        expect(field("color_surface", "value")).toHaveValue("#eeeedd");
        fireEvent.click(screen.getByTestId("theme-publish-button"));
        await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/admin/theme/publish", { ...tokens, color_surface: "#eeeedd" }));
        expect(mocks.put).not.toHaveBeenCalled();
    });

    it.each(["save", "publish"] as const)("normalizes opaque primary RGB to accepted hex on %s and preserves exact border RGBA", async (action) => {
        const border = "rgba(93, 59, 31, 0.3333)";
        await mount({ border });
        fireEvent.change(field("primary_color", "value"), { target: { value: "rgb(34, 48, 39)" } });
        expect(field("primary_color", "value")).toHaveValue("rgb(34, 48, 39)");
        const expected = { ...tokens, color_border: border };
        fireEvent.click(screen.getByTestId(action === "save" ? "theme-save-draft-button" : "theme-publish-button"));
        await waitFor(() => expect(action === "save" ? mocks.put : mocks.post).toHaveBeenCalledWith(
            action === "save" ? "/admin/theme/draft" : "/admin/theme/publish", expected,
        ));
        await waitFor(() => expect(field("primary_color", "value")).toHaveValue("#223027"));
        expect(field("color_border", "value")).toHaveValue(border);
        if (action === "publish") expect(mocks.apply).toHaveBeenCalledWith(expected);
        else expect(mocks.apply).not.toHaveBeenCalled();
    });

    it("normalizes all contrast-checked RGB colours for preview and save", async () => {
        await mount();
        const colors = {
            primary_color: ["rgb(34, 48, 39)", "#223027"],
            emerald_color: ["rgb(93, 138, 107)", "#5d8a6b"],
            obsidian_color: ["rgb(12, 16, 14)", "#0c100e"],
            accent_color: ["rgb(168, 151, 123)", "#a8977b"],
            color_surface: ["rgb(250, 247, 242)", "#faf7f2"],
            color_body: ["rgb(20, 26, 22)", "#141a16"],
            color_tan_text: ["rgba(110, 96, 75, 1)", "#6e604b"],
        };
        for (const [key, [value]] of Object.entries(colors)) {
            fireEvent.change(field(key, "value"), { target: { value } });
        }
        const expected = { ...tokens, ...Object.fromEntries(Object.entries(colors).map(([key, [, hex]]) => [key, hex])) };
        await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/admin/theme/contrast", expected));
        fireEvent.click(screen.getByTestId("theme-save-draft-button"));
        await waitFor(() => expect(mocks.put).toHaveBeenCalledWith("/admin/theme/draft", expected));
    });

    it.each(["save", "publish"] as const)("does not flatten authored primary alpha or repair invalid raw input on %s", async (action) => {
        await mount();
        for (const value of ["rgba(34, 48, 39, 0.5)", "#22302780", "transparent", "rgb(256, 48, 39)"]) {
            fireEvent.change(field("primary_color", "value"), { target: { value } });
            fireEvent.click(screen.getByTestId(action === "save" ? "theme-save-draft-button" : "theme-publish-button"));
            await waitFor(() => expect(action === "save" ? mocks.put : mocks.post).toHaveBeenCalledWith(
                action === "save" ? "/admin/theme/draft" : "/admin/theme/publish", { ...tokens, primary_color: value },
            ));
            await waitFor(() => expect(screen.getByTestId("theme-save-draft-button")).toBeEnabled());
            expect(field("primary_color", "value")).toHaveValue(value);
            expect(mocks.apply).not.toHaveBeenCalled();
        }
        expect(field("primary_color", "value")).toHaveAttribute("aria-invalid", "true");
    });

    it.each(["0", "1"])("preserves alpha %s rather than treating it as missing", async (alpha) => {
        await mount({ border: `rgba(93, 59, 31, ${alpha})` });
        fireEvent.change(borderPicker(), { target: { value: "#123456" } });
        expect(field("color_border", "value")).toHaveValue(`rgba(18, 52, 86, ${alpha})`);
        expect(field("color_border", "opacity")).toHaveValue(Number(alpha) * 100);
    });

    it.each([
        ["#5D3B1F1F", "#5d3b1f", "1F", 12.16],
        ["#5D3B1F00", "#5d3b1f", "00", 0],
        ["#5D3B1FFF", "#5d3b1f", "FF", 100],
        ["#abc8", "#aabbcc", "88", 53.33],
    ])("preserves the alpha byte from %s when RGB changes and saves it unchanged", async (raw, hex, byte, opacity) => {
        await mount({ border: String(raw) });
        expect(borderPicker()).toHaveValue(hex);
        expect(field("color_border", "opacity")).toHaveValue(opacity);
        fireEvent.change(borderPicker(), { target: { value: "#123456" } });
        expect(field("color_border", "value")).toHaveValue(`#123456${byte}`);
        fireEvent.click(screen.getByTestId("theme-save-draft-button"));
        await waitFor(() => expect(mocks.put).toHaveBeenCalledWith("/admin/theme/draft", { ...tokens, color_border: `#123456${byte}` }));
    });

    it("synchronizes an exact opacity percentage with RGBA, the swatch and saved string", async () => {
        await mount({ border: "#5D3B1F80" });
        fireEvent.change(field("color_border", "opacity"), { target: { value: "33.33" } });
        const value = "rgba(93, 59, 31, 0.3333)";
        expect(field("color_border", "value")).toHaveValue(value);
        expect(field("color_border", "opacity")).toHaveValue(33.33);
        expect(field("color_border", "swatch")).toHaveStyle({ backgroundColor: value });
        expect(borderPicker()).toHaveValue("#5d3b1f");
        expect(mocks.put).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("theme-save-draft-button"));
        await waitFor(() => expect(mocks.put).toHaveBeenCalledWith("/admin/theme/draft", { ...tokens, color_border: value }));
    });

    it.each([0, 100])("publishes opacity %s without dropping it after a subsequent RGB edit", async (opacity) => {
        await mount();
        fireEvent.change(field("color_border", "opacity"), { target: { value: String(opacity) } });
        fireEvent.change(borderPicker(), { target: { value: "#123456" } });
        const value = `rgba(18, 52, 86, ${opacity / 100})`;
        expect(field("color_border", "value")).toHaveValue(value);
        expect(field("color_border", "opacity")).toHaveValue(opacity);
        fireEvent.click(screen.getByTestId("theme-publish-button"));
        await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/admin/theme/publish", { ...tokens, color_border: value }));
        expect(mocks.apply).toHaveBeenCalledWith({ ...tokens, color_border: value });
    });

    it("keeps transparent at zero opacity when its RGB colour is changed", async () => {
        await mount({ border: "transparent" });
        expect(field("color_border", "opacity")).toHaveValue(0);
        fireEvent.change(borderPicker(), { target: { value: "#123456" } });
        expect(field("color_border", "value")).toHaveValue("rgba(18, 52, 86, 0)");
    });

    it.each(["not-a-colour", "", "rgba(256, 0, 0, 0.5)", "rgba(12, 34, 56, 1.1)"])("retains unsupported raw text %j without inventing picker or opacity output", async (raw) => {
        await mount({ border: raw });
        expect(borderPicker()).toBeDisabled();
        expect(field("color_border", "opacity")).toBeDisabled();
        expect(field("color_border", "opacity")).toHaveValue(null);
        expect(field("color_border", "value")).toHaveValue(raw);
        expect(field("color_border", "value")).toHaveAttribute("aria-invalid", "true");
        expect(field("color_border", "swatch").style.backgroundColor).toBe("");
        expect(mocks.put).not.toHaveBeenCalled();
        expect(mocks.post).not.toHaveBeenCalled();
    });

    it("clears a stale swatch for an invalid edit and lets the raw value be corrected", async () => {
        await mount();
        const code = field("color_border", "value");
        fireEvent.change(code, { target: { value: "not-a-colour" } });
        expect(code).toHaveValue("not-a-colour");
        expect(field("color_border", "swatch").style.backgroundColor).toBe("");
        expect(borderPicker()).toBeDisabled();
        fireEvent.change(code, { target: { value: tokens.color_border } });
        expect(borderPicker()).toBeEnabled();
        expect(field("color_border", "opacity")).toBeEnabled();
        expect(field("color_border", "opacity")).toHaveValue(12);
        expect(field("color_border", "swatch")).toHaveStyle({ backgroundColor: tokens.color_border });
        expect(mocks.put).not.toHaveBeenCalled();
    });

    it.each(["", "-1", "101"])("retains invalid opacity %j locally without changing the colour", async (value) => {
        await mount();
        fireEvent.change(field("color_border", "opacity"), { target: { value } });
        expect(field("color_border", "opacity")).toHaveValue(value === "" ? null : Number(value));
        expect(field("color_border", "opacity")).toHaveAttribute("aria-invalid", "true");
        expect(field("color_border", "value")).toHaveValue(tokens.color_border);
        expect(screen.getByText("Enter an opacity from 0 to 100. The colour has not changed.")).toBeInTheDocument();
        fireEvent.change(field("color_border", "opacity"), { target: { value: "24" } });
        expect(field("color_border", "value")).toHaveValue("rgba(93, 59, 31, 0.24)");
    });

    it("preserves a partial core hex edit instead of substituting the default", async () => {
        await mount();
        fireEvent.change(field("primary_color", "value"), { target: { value: "" } });
        expect(field("primary_color", "value")).toHaveValue("");
        expect(screen.getByTestId("theme-gsm-primary_color")).toBeDisabled();
        fireEvent.change(field("primary_color", "value"), { target: { value: "#123456" } });
        expect(screen.getByTestId("theme-gsm-primary_color")).toHaveValue("#123456");
        fireEvent.click(screen.getByTestId("theme-save-draft-button"));
        await waitFor(() => expect(mocks.put).toHaveBeenCalledWith("/admin/theme/draft", { ...tokens, primary_color: "#123456" }));
    });

    it("preserves existing alpha in a core colour without generating new opacity settings", async () => {
        await mount({ overrides: { primary_color: "#11223380" } });
        expect(screen.getByTestId("theme-gsm-primary_color")).toHaveValue("#112233");
        fireEvent.change(screen.getByTestId("theme-gsm-primary_color"), { target: { value: "#445566" } });
        expect(field("primary_color", "value")).toHaveValue("#44556680");
        expect(screen.queryByTestId("theme-color-primary_color-opacity")).not.toBeInTheDocument();
        expect(mocks.put).not.toHaveBeenCalled();
    });

    it("translates labels and opacity controls and names hover by its role", async () => {
        await mount({ locale: "id" });
        expect(screen.getByLabelText("Nilai warna: Garis dan tepi")).toHaveValue(tokens.color_border);
        expect(screen.getByLabelText("Garis dan tepi", { selector: 'input[type="color"]' })).toBeInTheDocument();
        expect(screen.getByLabelText("Opasitas (0-100%): Garis dan tepi")).toHaveValue(12);
        expect(screen.getByLabelText("Tombol primer saat diarahkan", { selector: 'input[type="color"]' })).toBeInTheDocument();
        expect(screen.queryByText("Dark green when hovered")).not.toBeInTheDocument();
    });
});

describe("Theme actions", () => {
    it("limits header actions to Reset, outline Save draft and primary Publish", async () => {
        await mount();
        const header = screen.getByTestId("theme-header");
        expect(within(header).getAllByRole("button")).toHaveLength(3);
        expect(screen.queryByTestId("theme-reset-button")).not.toBeInTheDocument();
        expect(screen.getByTestId("theme-save-draft-button")).toHaveClass("tnl-btn-outline", "h-11");
        expect(screen.getByTestId("theme-publish-button")).toHaveClass("tnl-btn-primary", "h-11");
    });

    it("confirms the local GSM reset before replacing edits, and cancel preserves them", async () => {
        await mount();
        fireEvent.change(field("primary_color", "value"), { target: { value: "#123456" } });
        await chooseReset("theme-reset-gsm-button");
        expect(field("primary_color", "value")).toHaveValue("#123456");
        expect(mocks.put).not.toHaveBeenCalled();
        expect(mocks.post.mock.calls.some(([path]) => path === "/admin/theme/reset")).toBe(false);
        await userEvent.click(screen.getByTestId("theme-reset-gsm-button-cancel"));
        expect(field("primary_color", "value")).toHaveValue("#123456");
        const confirm = await chooseReset("theme-reset-gsm-button");
        fireEvent.keyDown(confirm, { key: "End" });
        expect(field("primary_color", "value")).toHaveValue("#223027");
        expect(field("color_border", "value")).toHaveValue(defaults.color_border);
        expect(mocks.put).not.toHaveBeenCalled();
        expect(mocks.post.mock.calls.some(([path]) => path === "/admin/theme/reset")).toBe(false);
    });

    it("calls the saved-draft reset only after confirmation and leaves the live theme untouched", async () => {
        await mount();
        fireEvent.change(field("primary_color", "value"), { target: { value: "#123456" } });
        await chooseReset("theme-reset-button");
        expect(mocks.post.mock.calls.some(([path]) => path === "/admin/theme/reset")).toBe(false);
        await userEvent.click(screen.getByTestId("theme-reset-button-cancel"));
        expect(field("primary_color", "value")).toHaveValue("#123456");
        const confirm = await chooseReset("theme-reset-button");
        fireEvent.keyDown(confirm, { key: "End" });
        await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/admin/theme/reset"));
        expect(field("primary_color", "value")).toHaveValue(defaults.primary_color);
        expect(mocks.apply).not.toHaveBeenCalled();
        expect(mocks.put).not.toHaveBeenCalled();
    });

    it.each(["save", "publish", "reset"] as const)("blocks all competing writes during %s", async (action) => {
        await mount();
        let finish!: (value: unknown) => void;
        if (action === "save") mocks.put.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
        else mocks.post.mockImplementation((path) => path === `/admin/theme/${action}` ? new Promise((resolve) => { finish = resolve; }) : Promise.resolve({ contrast: [] }));
        if (action === "reset") fireEvent.keyDown(await chooseReset("theme-reset-button"), { key: "End" });
        else fireEvent.click(screen.getByTestId(action === "save" ? "theme-save-draft-button" : "theme-publish-button"));
        await waitFor(() => expect(finish).toBeTypeOf("function"));
        await waitFor(() => {
            expect(screen.getByTestId("theme-save-draft-button")).toBeDisabled();
            expect(screen.getByTestId("theme-publish-button")).toBeDisabled();
            expect(screen.getByTestId("theme-reset-menu")).toBeDisabled();
        });
        fireEvent.click(screen.getByTestId("theme-save-draft-button"));
        fireEvent.click(screen.getByTestId("theme-publish-button"));
        if (action === "reset") {
            fireEvent.keyDown(screen.getByTestId("theme-reset-button-slide-thumb"), { key: "End" });
            expect(field("color_border", "value")).toBeDisabled();
            expect(field("color_border", "opacity")).toBeDisabled();
        }
        expect(mocks.put.mock.calls.length + mocks.post.mock.calls.filter(([path]) => path !== "/admin/theme/contrast").length).toBe(1);
        await act(async () => finish(action === "publish" ? { published: tokens } : { draft: tokens }));
        await waitFor(() => expect(screen.getByTestId("theme-save-draft-button")).toBeEnabled());
        expect(field("color_border", "value")).toBeEnabled();
    });

    it.each(["save", "publish"] as const)("keeps newer alpha edits when an older %s finishes", async (action) => {
        await mount();
        let finish!: (value: unknown) => void;
        if (action === "save") mocks.put.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
        else mocks.post.mockImplementation((path) => path === "/admin/theme/publish" ? new Promise((resolve) => { finish = resolve; }) : Promise.resolve({ contrast: [] }));
        fireEvent.change(field("color_border", "opacity"), { target: { value: "24" } });
        fireEvent.click(screen.getByTestId(action === "save" ? "theme-save-draft-button" : "theme-publish-button"));
        await waitFor(() => expect(finish).toBeTypeOf("function"));
        fireEvent.change(field("color_border", "opacity"), { target: { value: "36" } });
        const saved = { ...tokens, color_border: "rgba(93, 59, 31, 0.24)" };
        await act(async () => finish(action === "save" ? { draft: saved } : { published: saved }));
        await waitFor(() => expect(screen.getByTestId("theme-save-draft-button")).toBeEnabled());
        expect(field("color_border", "value")).toHaveValue("rgba(93, 59, 31, 0.36)");
        expect(field("color_border", "opacity")).toHaveValue(36);
    });

    it.each(["save", "publish"] as const)("keeps newer raw RGB edits when a normalized %s finishes", async (action) => {
        await mount();
        let finish!: (value: unknown) => void;
        if (action === "save") mocks.put.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
        else mocks.post.mockImplementation((path) => path === "/admin/theme/publish" ? new Promise((resolve) => { finish = resolve; }) : Promise.resolve({ contrast: [] }));
        fireEvent.change(field("primary_color", "value"), { target: { value: "rgb(34, 48, 39)" } });
        fireEvent.click(screen.getByTestId(action === "save" ? "theme-save-draft-button" : "theme-publish-button"));
        await waitFor(() => expect(finish).toBeTypeOf("function"));
        expect(action === "save" ? mocks.put : mocks.post).toHaveBeenCalledWith(
            action === "save" ? "/admin/theme/draft" : "/admin/theme/publish", tokens,
        );
        fireEvent.change(field("primary_color", "value"), { target: { value: "rgb(18, 52, 86)" } });
        await act(async () => finish(action === "save" ? { draft: tokens } : { published: tokens }));
        await waitFor(() => expect(screen.getByTestId("theme-save-draft-button")).toBeEnabled());
        expect(field("primary_color", "value")).toHaveValue("rgb(18, 52, 86)");
    });

    it("preserves local edits and permits retry when the confirmed reset fails", async () => {
        await mount();
        fireEvent.change(field("primary_color", "value"), { target: { value: "#123456" } });
        let attempts = 0;
        mocks.post.mockImplementation(async (path) => {
            if (path !== "/admin/theme/reset") return { contrast: [] };
            if (attempts++ === 0) throw new Error("Reset unavailable");
            return { draft: defaults };
        });
        fireEvent.keyDown(await chooseReset("theme-reset-button"), { key: "End" });
        expect(await screen.findByRole("alert")).toBeInTheDocument();
        expect(field("primary_color", "value")).toHaveValue("#123456");
        expect(mocks.apply).not.toHaveBeenCalled();
        const retryThumb = await screen.findByTestId("theme-reset-button-slide-thumb");
        expect(retryThumb).toBeEnabled();
        fireEvent.keyDown(retryThumb, { key: "End" });
        await waitFor(() => expect(field("primary_color", "value")).toHaveValue(defaults.primary_color));
    });

    it("shows the reset confirmation in Indonesian", async () => {
        await mount({ locale: "id" });
        await chooseReset("theme-reset-button");
        expect(screen.getByText("Kembalikan draf tersimpan ke warna bawaan? Perubahan saat ini akan diganti. Tema yang terbit tetap sama.")).toBeInTheDocument();
        expect(screen.getByTestId("theme-reset-button-slide")).toHaveTextContent("Reset draf tersimpan");
    });
});
