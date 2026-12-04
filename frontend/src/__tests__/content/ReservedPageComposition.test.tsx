import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { CmsPage } from "@/pages/Home";
import ContactPage from "@/pages/ContactPage";
import PublicationsPage from "@/pages/PublicationsPage";
import ActivityPage from "@/pages/ActivityPage";
import { BlockRenderer } from "@/components/site/Blocks";
import { renderWithProviders } from "./test-utils";
import { usePage, usePagePreview } from "@/lib/api/hooks";
import { ApiError } from "@/lib/api/api";
import type { Block } from "@/lib/types/types";

vi.mock("@/lib/api/hooks", async (original) => ({
  ...await original<typeof import("@/lib/api/hooks")>(),
  usePage: vi.fn(), usePagePreview: vi.fn(),
  useSettings: vi.fn(() => ({ data: {} })),
  usePartners: vi.fn(() => ({ data: [] })),
  usePublications: vi.fn(() => ({ data: [{ id: "paper", title: "Published paper", ptype: "Journal" }] })),
  useProjects: vi.fn(() => ({ data: [] })), useEquipment: vi.fn(() => ({ data: [] })),
  usePracticum: vi.fn(() => ({ data: [] })), useEvents: vi.fn(() => ({ data: [] })),
  useActivities: vi.fn(() => ({ data: [] })),
}));

const block = (id: string, type: string, props = {}, hidden = false) => ({ id, type, props, hidden } as Block);
const notice = (id: string) => block(id, "rich_text", { html: `<p>${id}</p>` });

describe("CMS reserved-page composition", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem("tnl-locale", "en");
    vi.mocked(usePagePreview).mockReturnValue({ data: undefined } as never);
  });

  it.each(["contact", "publications", "activity"] as const)("uses the same ordered composition on %s and its CMS preview", async (slug) => {
    const marker = slug === "contact" ? "contact_form" : slug === "publications" ? "publication_list" : "activity_tabs";
    const blocks = [notice("Before dynamic content"), block("dynamic", marker), notice("After dynamic content"), block("hidden", "rich_text", { html: "Hidden notice" }, true)];
    const page = { id: slug, slug, blocks };
    vi.mocked(usePage).mockReturnValue({ data: page } as never);
    vi.mocked(usePagePreview).mockReturnValue({ data: page } as never);
    const Component = slug === "contact" ? ContactPage : slug === "publications" ? PublicationsPage : ActivityPage;
    const publicView = renderWithProviders(<Component />, { route: `/${slug}` });
    const selector = slug === "contact" ? '[data-testid="contact-form-container"]' : slug === "publications" ? '[data-testid="publications-heading"]' : '[data-testid="activity-panel-rd"]';
    const dynamic = publicView.container.querySelector(selector)!;
    expect(dynamic).not.toBeNull();
    expect(screen.getByText("Before dynamic content").compareDocumentPosition(dynamic) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(dynamic.compareDocumentPosition(screen.getByText("After dynamic content")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText("Hidden notice")).not.toBeInTheDocument();
    publicView.unmount();
    const preview = renderWithProviders(<CmsPage slug={slug} testId="reserved-preview" />, { route: `/p/${slug}?preview=${slug}` });
    await waitFor(() => expect(preview.container.querySelector(selector)).not.toBeNull());
    const previewDynamic = preview.container.querySelector(selector)!;
    expect(previewDynamic).not.toBeNull();
    expect(screen.getByText("Before dynamic content").compareDocumentPosition(previewDynamic) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(previewDynamic.compareDocumentPosition(screen.getByText("After dynamic content")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText("Hidden notice")).not.toBeInTheDocument();
    expect(usePage).toHaveBeenLastCalledWith(slug, { enabled: false });
  });

  it.each(["contact", "publications", "activity"] as const)("honors an explicitly hidden dynamic marker on %s", (slug) => {
    const marker = slug === "contact" ? "contact_form" : slug === "publications" ? "publication_list" : "activity_tabs";
    vi.mocked(usePage).mockReturnValue({ data: { blocks: [block("dynamic", marker, {}, true), notice("Visible notice")] } } as never);
    const Component = slug === "contact" ? ContactPage : slug === "publications" ? PublicationsPage : ActivityPage;
    renderWithProviders(<Component />);
    expect(screen.getByText("Visible notice")).toBeInTheDocument();
    expect(screen.queryByTestId(slug === "contact" ? "contact-form" : slug === "publications" ? "publications-heading" : "activity-panel-rd")).not.toBeInTheDocument();
  });

  it("respects contact block order, hides removed sections and renders its form only once", () => {
    vi.mocked(usePage).mockReturnValue({ data: { blocks: [block("form", "contact_form"), notice("Middle notice"), block("panel", "contact_panel"), block("duplicate-form", "contact_form"), block("map", "map", {}, true), block("hero", "inner_hero", { title: "Hidden heading" }, true)] } } as never);
    renderWithProviders(<ContactPage />);
    expect(screen.getAllByTestId("contact-form")).toHaveLength(1);
    expect(screen.getByTestId("contact-form").compareDocumentPosition(screen.getByText("Middle notice")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText("Middle notice").compareDocumentPosition(screen.getByTestId("contact-address-card")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByTestId("contact-map-section")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it.each(["contact", "publications", "activity"] as const)("does not recreate removed dynamic content on %s", (slug) => {
    vi.mocked(usePage).mockReturnValue({ data: { blocks: [notice("Only authored content")] } } as never);
    const Component = slug === "contact" ? ContactPage : slug === "publications" ? PublicationsPage : ActivityPage;
    renderWithProviders(<Component />);
    expect(screen.getByText("Only authored content")).toBeInTheDocument();
    expect(screen.queryByTestId(slug === "contact" ? "contact-form" : slug === "publications" ? "publications-heading" : "activity-panel-rd")).not.toBeInTheDocument();
  });

  it.each(["publication_list", "activity_tabs"])("renders duplicated %s markers once at the first visible position", async (type) => {
    const blocks = [block("hidden", type, {}, true), notice("Before marker"), block("first", type), notice("After marker"), block("duplicate", type)];
    renderWithProviders(<BlockRenderer blocks={blocks} />);
    const selector = type === "activity_tabs" ? "activity-panel-rd" : "publications-heading";
    await screen.findByTestId(selector);
    expect(screen.getAllByTestId(selector)).toHaveLength(1);
    const dynamic = screen.getByTestId(selector);
    expect(screen.getByText("Before marker").compareDocumentPosition(dynamic) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(dynamic.compareDocumentPosition(screen.getByText("After marker")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each(["contact", "publications", "activity"] as const)("does not flash fallback content while %s loads or fails", (slug) => {
    const Component = slug === "contact" ? ContactPage : slug === "publications" ? PublicationsPage : ActivityPage;
    vi.mocked(usePage).mockReturnValue({ isLoading: true } as never);
    const view = renderWithProviders(<Component />);
    const testId = slug === "contact" ? "contact-form" : slug === "publications" ? "publications-heading" : "activity-panel-rd";
    expect(screen.queryByTestId(testId)).not.toBeInTheDocument();
    view.unmount();
    vi.mocked(usePage).mockReturnValue({ isError: true, error: new ApiError(503, {}), refetch: vi.fn() } as never);
    renderWithProviders(<Component />);
    expect(screen.getByTestId(`${slug}-cms-error`)).toBeInTheDocument();
    expect(screen.queryByTestId(testId)).not.toBeInTheDocument();
  });

  it("deduplicates dynamic markers before the home evidence insertion splits a document", async () => {
    const blocks = [block("hidden", "publication_list", {}, true), block("first", "publication_list"), block("closing", "partners"), block("duplicate", "publication_list"), notice("Last notice")];
    const original = structuredClone(blocks);
    vi.mocked(usePage).mockReturnValue({ data: { blocks } } as never);
    renderWithProviders(<CmsPage slug="home" testId="home-composition" />);
    await screen.findByTestId("publications-heading");
    expect(screen.getAllByTestId("publications-heading")).toHaveLength(1);
    expect(screen.getByText("Last notice")).toBeInTheDocument();
    expect(blocks).toEqual(original);
  });
});
