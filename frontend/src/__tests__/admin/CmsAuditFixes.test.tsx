import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";
import { LocaleContext, STRINGS } from "@/lib/i18n/i18n";
import { DivisionSelector } from "@/components/admin/DivisionSelector";
import { emptyDraft, RESOURCE_SPECS, toPayload } from "@/pages/admin/ContentManager";
import { ThemePage } from "@/pages/admin/screens/ThemePage";
import { apiGet } from "@/lib/api/api";

vi.mock("@/lib/api/api", async (original) => ({
    ...(await original<typeof import("@/lib/api/api")>()),
    apiGet: vi.fn(),
}));

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("CMS audit regression fixes", () => {
    it("emits canonical backend division values from DivisionSelector toggles", () => {
        const onChange = vi.fn();
        render(
            <LocaleContext.Provider value={{ locale: "en", setLocale: vi.fn(), t: (key) => STRINGS.en[key] }}>
                <AdminLocaleProvider>
                    <DivisionSelector value={["media"]} onChange={onChange} />
                </AdminLocaleProvider>
            </LocaleContext.Provider>,
        );
        expect(screen.getByLabelText("Media")).toBeChecked();
        fireEvent.click(screen.getByLabelText("Academics"));
        expect(onChange).toHaveBeenLastCalledWith(["media", "academics"]);
        fireEvent.click(screen.getByLabelText("Events"));
        expect(onChange).toHaveBeenLastCalledWith(["media", "event"]);
        fireEvent.click(screen.getByLabelText("Research"));
        expect(onChange).toHaveBeenLastCalledWith(["media", "research"]);
    });

    it("emits empty array for linked_member_ids from an empty publications draft", () => {
        const draft = emptyDraft(RESOURCE_SPECS.publications);
        const payload = toPayload(draft, RESOURCE_SPECS.publications);
        expect(payload.linked_member_ids).toEqual([]);
    });

    it("renders an error banner in ThemePage when /admin/theme fails instead of spinning forever", async () => {
        vi.mocked(apiGet).mockRejectedValueOnce(new Error("Theme backend offline"));
        const client = new QueryClient({
            defaultOptions: { queries: { retry: false, gcTime: 0 } },
        });
        render(
            <QueryClientProvider client={client}>
                <LocaleContext.Provider value={{ locale: "en", setLocale: vi.fn(), t: (key) => STRINGS.en[key] }}>
                    <AdminLocaleProvider>
                        <ThemePage />
                    </AdminLocaleProvider>
                </LocaleContext.Provider>
            </QueryClientProvider>,
        );
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not load theme settings.");
    });
});
