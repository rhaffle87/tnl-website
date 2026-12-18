import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";
import { LocaleContext, STRINGS } from "@/lib/i18n/i18n";
import { DivisionSelector } from "@/components/admin/DivisionSelector";
import { emptyDraft, RESOURCE_SPECS, toPayload } from "@/pages/admin/ContentManager";
import { ReviewQueuePage } from "@/pages/admin/AdminDashboard";
import { ThemePage } from "@/pages/admin/screens/ThemePage";
import { BlockRenderer } from "@/components/site/Blocks";
import { EventPortal } from "@/pages/EventPortal";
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
                    <DivisionSelector value={["bph"]} onChange={onChange} />
                </AdminLocaleProvider>
            </LocaleContext.Provider>,
        );
        expect(screen.getByLabelText("BPH")).toBeChecked();
        fireEvent.click(screen.getByLabelText("External"));
        expect(onChange).toHaveBeenLastCalledWith(["bph", "external"]);
        fireEvent.click(screen.getByLabelText("Academic"));
        expect(onChange).toHaveBeenLastCalledWith(["bph", "academic"]);
        fireEvent.click(screen.getByLabelText("Research"));
        expect(onChange).toHaveBeenLastCalledWith(["bph", "research"]);
        fireEvent.click(screen.getByLabelText("Social"));
        expect(onChange).toHaveBeenLastCalledWith(["bph", "social"]);
        fireEvent.click(screen.getByLabelText("Internal"));
        expect(onChange).toHaveBeenLastCalledWith(["bph", "internal"]);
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

    it("renders an error banner in ReviewQueuePage when /admin/review-queue fails", async () => {
        vi.mocked(apiGet).mockRejectedValueOnce(new Error("Review queue offline"));
        const client = new QueryClient({
            defaultOptions: { queries: { retry: false, gcTime: 0 } },
        });
        render(
            <MemoryRouter>
                <QueryClientProvider client={client}>
                    <LocaleContext.Provider value={{ locale: "en", setLocale: vi.fn(), t: (key) => STRINGS.en[key] }}>
                        <AdminLocaleProvider>
                            <ReviewQueuePage />
                        </AdminLocaleProvider>
                    </LocaleContext.Provider>
                </QueryClientProvider>
            </MemoryRouter>,
        );
        expect(await screen.findByRole("alert")).toBeInTheDocument();
        expect(screen.queryByTestId("review-queue-empty")).toBeNull();
    });

    it("neutralizes javascript: maps_url in ContactPanelBlock and MapBlock", () => {
        const client = new QueryClient({
            defaultOptions: { queries: { retry: false, gcTime: 0 } },
        });
        client.setQueryData(["public", "settings"], {
            contact: {
                address: "Room B-301",
                email: "lab@its.ac.id",
                maps_url: "javascript:alert(1)",
            },
        });
        render(
            <MemoryRouter>
                <QueryClientProvider client={client}>
                    <LocaleContext.Provider value={{ locale: "en", setLocale: vi.fn(), t: (key) => STRINGS.en[key] }}>
                        <BlockRenderer
                            blocks={[
                                { id: "cp", type: "contact_panel", props: {}, hidden: false },
                                { id: "mp", type: "map", props: { label: "ITS" }, hidden: false },
                            ]}
                        />
                    </LocaleContext.Provider>
                </QueryClientProvider>
            </MemoryRouter>,
        );
        const addressLink = screen.getByTestId("contact-tile-address").querySelector("a");
        const mapLink = screen.getByTestId("map-open-link");
        expect(addressLink?.getAttribute("href")).toMatch(/^https:\/\/www\.google\.com\/maps\//);
        expect(mapLink.getAttribute("href")).toMatch(/^https:\/\/www\.google\.com\/maps\//);
    });

    it("hides extended registration card in EventPortal once registration is closed", () => {
        const client = new QueryClient({
            defaultOptions: { queries: { retry: false, gcTime: 0 } },
        });
        render(
            <MemoryRouter>
                <QueryClientProvider client={client}>
                    <LocaleContext.Provider value={{ locale: "en", setLocale: vi.fn(), t: (key) => STRINGS.en[key] }}>
                        <EventPortal
                            preview
                            event={{
                                id: "ev-ext",
                                slug: "ev-ext",
                                title: "Closed Extended Event",
                                description: "Closed",
                                description_id: "Ditutup",
                                type: "training",
                                status: "published",
                                event_status: "past",
                                reg_status: "closed",
                                registration_closed: true,
                                registration_open: false,
                                is_registration_extended: true,
                                registration_extended_deadline: "2026-12-01",
                                registration_deadline: "2026-11-25",
                                poster_urls: [],
                                documentation: [],
                                modules: [],
                                contacts: [],
                                capacity: 10,
                                price: 0,
                                form_fields: [],
                                needs_review: false,
                                issues: [],
                                created_at: "2026-01-01T00:00:00Z",
                                updated_at: "2026-01-01T00:00:00Z",
                            }}
                        />
                    </LocaleContext.Provider>
                </QueryClientProvider>
            </MemoryRouter>,
        );
        expect(screen.queryByTestId("event-extended-card-ev-ext")).toBeNull();
    });
});
