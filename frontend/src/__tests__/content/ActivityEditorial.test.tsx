import { readFileSync } from "node:fs";
import { beforeEach, describe, it, expect, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import ActivityPage from "@/pages/ActivityPage";
import { SiteHeader } from "@/components/site/Chrome";
import { renderWithProviders } from "./test-utils";
import { useActivities, useEquipment, useEvents, usePracticum, useProjects } from "@/lib/api/hooks";

vi.mock("@/lib/api/hooks", async (original) => ({
  ...await original<typeof import("@/lib/api/hooks")>(),
  useSettings: vi.fn(() => ({ data: {} })),
  usePage: vi.fn(() => ({ data: { blocks: [{ id: "intro", type: "inner_hero", props: { title: "CMS intro" } }, { id: "notice", type: "rich_text", props: { html: "<p>CMS notice</p>" } }, { id: "collection", type: "activity_tabs", props: {} }] } })),
  useProjects: vi.fn(() => ({ data: [{ id: "rd1", title: "CMS research", kind: "rd" }, { id: "tb1", title: "CMS testbed", is_testbed: true }, { id: "soc1", title: "CMS outreach", kind: "social" }] })),
  useEquipment: vi.fn(() => ({ data: [{ id: "eq1", name: "CMS radio", category: "sdr", status: "available" }] })),
  usePracticum: vi.fn(() => ({ data: [{ id: "p1", name: "CMS practicum", resources: [{ title: "CMS module", file_url: "/uploads/module.pdf" }], shifts: [{ day: "Monday", time_slot: "09:00", coordinator_name: "CMS coordinator", room: "CMS room" }] }] })),
  useEvents: vi.fn(() => ({ data: [{ id: "event-id", slug: "cms-workshop", title: "CMS workshop", reg_status: "open" }, { id: "event-without-slug", title: "CMS no slug", reg_status: "closed" }] })),
  useActivities: vi.fn(() => ({ data: [{ id: "ac1", title: "CMS assistant activity", category: "academic" }] })),
}));

describe("Activity editorial collection", () => {
  beforeEach(() => {
    localStorage.removeItem("tnl-locale");
    document.body.style.overflow = "";
    vi.mocked(useActivities).mockReturnValue({
      data: [{ id: "ac1", title: "CMS assistant activity", category: "academic" }],
    } as never);
  });

  it.each([
    ["rd", [true, false, true, false, false]],
    ["practicum", [false, true, false, false, false]],
    ["events", [false, false, false, true, false]],
    ["assistant", [false, false, false, false, true]],
  ] as const)("fetches only the public collection needed by the %s tab", (tab, enabled) => {
    renderWithProviders(<ActivityPage />, { route: `/activity?tab=${tab}` });
    expect(useProjects).toHaveBeenCalledWith(undefined, { enabled: enabled[0] });
    expect(usePracticum).toHaveBeenCalledWith({ enabled: enabled[1] });
    expect(useEquipment).toHaveBeenCalledWith(undefined, { enabled: enabled[2] });
    expect(useEvents).toHaveBeenCalledWith(undefined, { enabled: enabled[3] });
    expect(useActivities).toHaveBeenCalledWith(undefined, { enabled: enabled[4] });
  });
  it("uses semantic theme tokens rather than fixed colors or dark-green link text", () => {
    for (const file of ["pages/ActivityPage.tsx", "components/site/ActivityCollection.tsx", "components/site/MemberSections.tsx", "pages/activity-editorial.css"]) {
      const source = readFileSync(`src/${file}`, "utf8");
      expect(source.match(/#[0-9a-fA-F]{3,8}\b|(?:hover:)?text-\[var\(--tnl-green\)\]/), file).toBeNull();
    }
  });
  it("links each CMS event to a real detail URL using its slug or public ID", () => {
    renderWithProviders(<ActivityPage />, { route: "/activity?tab=events" });
    expect(screen.getByRole("link", { name: /CMS workshop/ })).toHaveAttribute("href", "/activity/events/cms-workshop");
    expect(screen.getByRole("link", { name: /CMS no slug/ })).toHaveAttribute("href", "/activity/events/event-without-slug");
    expect(screen.queryByTestId("event-register-button-cms-workshop")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("offers an event portal for every CMS event, including closed events and records without slugs", () => {
    renderWithProviders(<ActivityPage />, { route: "/activity?tab=events" });
    expect(screen.getByRole("link", { name: /(?:Event portal|Portal acara).*CMS workshop/ })).toHaveAttribute("href", "/activity/events/cms-workshop");
    expect(screen.getByRole("link", { name: /(?:Event portal|Portal acara).*CMS no slug/ })).toHaveAttribute("href", "/activity/events/event-without-slug");
  });
  it("keeps header links synchronized with the accessible in-page sliding tab bar", () => {
    renderWithProviders(<><SiteHeader /><ActivityPage /></>, { route: "/activity?tab=rd&source=header" });
    expect(screen.getByText("CMS notice")).toBeInTheDocument();
    expect(screen.getByText("CMS research")).toBeInTheDocument();
    expect(screen.getByText("CMS testbed")).toBeInTheDocument();
    expect(screen.getByText("CMS radio")).toBeInTheDocument();
    expect(screen.getByText("CMS outreach")).toBeInTheDocument();
    expect(screen.getByTestId("activity-inpage-tabs")).toHaveAttribute("role", "tablist");
    expect(screen.getByTestId("activity-inpage-tab-rd")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("mobile-menu-button")).toHaveAttribute("aria-haspopup", "dialog");
    for (const { navKey, tab } of [
      { navKey: "training", tab: "practicum" },
      { navKey: "assistant", tab: "assistant" },
      { navKey: "events", tab: "events" },
      { navKey: "rd", tab: "rd" },
    ]) {
      const link = screen.getByTestId(`nav-${navKey}-link`);
      fireEvent.click(link);
      expect(link).toHaveAttribute("aria-current", "page");
      expect(link).toHaveTextContent(navKey === "training" ? /^(Training|Pelatihan)$/ : /./);
      const panel = screen.getByTestId(`activity-panel-${tab}`);
      expect(panel).toHaveAttribute("aria-label");
      expect(panel).not.toHaveAttribute("aria-labelledby", `activity-tab-${tab}`);
      expect(screen.queryByTestId(`activity-tab-${tab}`)).not.toBeInTheDocument();
      if (tab === "practicum") {
        expect(screen.getByRole("link", { name: /CMS module/ })).toHaveAttribute("href", "/uploads/module.pdf");
        expect(screen.getByText("CMS coordinator")).toBeInTheDocument();
      }
      if (navKey === "assistant") expect(screen.getByText("CMS assistant activity")).toBeInTheDocument();
    }
  });
  it("keeps equipment deep links and exposes filter selection without a second page navigation", () => {
    renderWithProviders(<ActivityPage />, { route: "/activity?tab=rd#equipment" });
    expect(screen.getByTestId("lab-equipment-section")).toHaveAttribute("id", "equipment");
    const all = screen.getByTestId("equipment-cat-filter-all");
    const server = screen.getByTestId("equipment-cat-filter-server");
    expect(all).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(server);
    expect(server).toHaveAttribute("aria-pressed", "true");
    expect(all).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByText("CMS radio")).not.toBeInTheDocument();
    fireEvent.click(all);
    expect(screen.getByText("CMS radio")).toBeInTheDocument();
  });
  it("names the training schedule for its CMS module", () => {
    renderWithProviders(<ActivityPage />, { route: "/activity?tab=practicum" });
    expect(screen.getByRole("table")).toHaveAccessibleName(/CMS practicum/);
    expect(screen.getByRole("link", { name: /CMS module/ })).toHaveAttribute("download");
  });
  it.each(["rd", "practicum", "events", "assistant", "training", "unknown"])("supports direct ?tab=%s entry with synced in-page sliding tabs", (key) => {
    renderWithProviders(<ActivityPage />, { route: `/activity?tab=${key}` });
    const active = key === "training" ? "practicum" : key === "unknown" ? "rd" : key;
    expect(screen.getByTestId(`activity-panel-${active}`)).toHaveAttribute("aria-label");
    expect(screen.getByTestId("activity-inpage-tabs")).toHaveAttribute("role", "tablist");
    expect(screen.getByTestId(`activity-inpage-tab-${active}`)).toHaveAttribute("aria-selected", "true");
  });
  it("hides download links and prompts contacting an assistant when available_to_download is false", async () => {
    const { usePracticum } = await import("@/lib/api/hooks");
    vi.mocked(usePracticum).mockReturnValueOnce({
      data: [{
        id: "locked-p1",
        code: "CISCO",
        name: "Locked Training",
        name_id: "Pelatihan Terkunci",
        description: "desc",
        description_id: "desc id",
        available_to_download: false,
        resources_restricted: true,
        resources_count: 1,
        resources: [{ id: "r1", title: "Modul 01: VLAN Configuration (PDF)", file_type: "pdf" }],
        shifts: [],
        shifts_count: 0,
      }],
    } as never);
    renderWithProviders(<ActivityPage />, { route: "/activity?tab=practicum" });
    expect(screen.getByTestId("practicum-locked-locked-p1")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Modul 01/ })).not.toBeInTheDocument();
    expect(screen.getByTestId("practicum-assistant-lock-locked-p1")).toHaveTextContent(/Contact a lab assistant to obtain the module|Hubungi asisten untuk mendapatkan modulnya/);
    expect(screen.getByTestId("practicum-contact-cta-locked-p1")).toHaveAttribute("href", "/contact?topic=academic&ref=practicum-CISCO");
  });
  it("replaces remaining places text with closed or full registration status on past, closed, and full events", async () => {
    localStorage.setItem("tnl-locale", "en");
    const { useEvents } = await import("@/lib/api/hooks");
    vi.mocked(useEvents).mockReturnValueOnce({
      data: [
        { id: "ev-past", slug: "pkm-2027", title: "TNL PKM PROJECT 2027", type: "recruitment", event_status: "past", registration_state: "closed", reg_status: "past", registration_closed: true, seats_left: 28 },
        { id: "ev-full", slug: "full-workshop", title: "Full Workshop", type: "training", event_status: "upcoming", registration_state: "full", reg_status: "full", is_full: true, waitlist_open: false, seats_left: 0 },
        { id: "ev-waitlist", slug: "waitlist-workshop", title: "Waitlist Workshop", type: "training", event_status: "upcoming", registration_state: "full", reg_status: "full", is_full: true, waitlist_open: true, seats_left: 0 },
        { id: "ev-open", slug: "open-workshop", title: "Open Workshop", type: "training", event_status: "upcoming", registration_state: "open", reg_status: "open", seats_left: 12 },
      ],
    } as never);
    renderWithProviders(<ActivityPage />, { route: "/activity?tab=events" });
    expect(screen.getByTestId("event-status-badge-pkm-2027")).toHaveTextContent("Past");
    expect(screen.queryByTestId("event-seats-pkm-2027")).not.toBeInTheDocument();
    expect(screen.queryByText("28 places left")).not.toBeInTheDocument();
    expect(screen.getByTestId("event-seats-full-workshop")).toHaveTextContent("Registration full");
    expect(screen.getByTestId("event-seats-waitlist-workshop")).toHaveTextContent("Registration full · Waitlist");
    expect(screen.getByTestId("event-seats-open-workshop")).toHaveTextContent("12 places left");
  });
  it("renders dynamic filter tabs and custom category badges for CMS-authored custom equipment categories", async () => {
    localStorage.setItem("tnl-locale", "en");
    const { useEquipment } = await import("@/lib/api/hooks");
    vi.mocked(useEquipment).mockReturnValue({
      data: [
        { id: "eq-sdr", name: "CMS radio", category: "sdr", status: "available" },
        { id: "eq-custom", name: "gNodeB Unit", category: "5G Testbed", category_id: "Testbed 5G", status: "available" },
      ],
    } as never);
    renderWithProviders(<ActivityPage />, { route: "/activity?tab=rd#equipment" });
    const customTab = screen.getByTestId("equipment-cat-filter-5g-testbed");
    expect(customTab).toHaveTextContent("5G Testbed");
    fireEvent.click(customTab);
    expect(customTab).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("gNodeB Unit")).toBeInTheDocument();
    expect(screen.queryByText("CMS radio")).not.toBeInTheDocument();
  });
  it("renders featured bento cards without duplicate photo title captions and filters by cabinet and search query", async () => {
    localStorage.setItem("tnl-locale", "en");
    const { useEquipment } = await import("@/lib/api/hooks");
    vi.mocked(useEquipment).mockReturnValue({
      data: [
        {
          id: "eq-featured",
          name: "Proxmox Cluster Node",
          category: "server",
          location: "Ruang B-301 (Server Rack 1)",
          photo_url: "/api/media-files/illustrative/hero-network-rack.jpg",
          gallery_images: [
            "/api/media-files/illustrative/hero-network-rack.jpg",
            "/api/media-files/illustrative/switch-ports.jpg",
          ],
          quantity: 3,
          status: "available",
        },
        {
          id: "eq-lemari-1",
          name: "IP Phone",
          category: "VoIP & Telephony",
          category_id: "VoIP & Teleponi",
          specs: "Brand: Mitel · Enterprise VoIP desk handsets.",
          location: "Ruang B-301 · Lemari 1",
          quantity: 19,
          status: "available",
        },
        {
          id: "eq-lemari-2",
          name: "Cloud Core Router 2004",
          category: "networking",
          specs: "Brand: MikroTik · Core router.",
          location: "Ruang B-301 · Lemari 2",
          quantity: 1,
          status: "available",
        },
        {
          id: "eq-lemari-10",
          name: "Legacy Rack Spare",
          category: "other",
          specs: "Brand: Generic · Stored in Lemari 10.",
          location: "Ruang B-301 · Lemari 10",
          quantity: 1,
          status: "available",
        },
      ],
    } as never);
    renderWithProviders(<ActivityPage />, { route: "/activity?tab=rd#equipment" });

    // Featured title must appear only once in card heading (no black caption overlay duplicate)
    expect(screen.getAllByText("Proxmox Cluster Node")).toHaveLength(1);
    expect(screen.getByTestId("equipment-cabinet-filter-lemari-1")).toBeInTheDocument();
    expect(screen.getByTestId("equipment-cabinet-filter-lemari-2")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("equipment-cabinet-filter-lemari-1"));
    expect(screen.getByText("IP Phone")).toBeInTheDocument();
    expect(screen.queryByText("Cloud Core Router 2004")).not.toBeInTheDocument();
    expect(screen.queryByText("Legacy Rack Spare")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("equipment-cabinet-filter-all"));
    const searchInput = screen.getByTestId("equipment-search-input");
    fireEvent.change(searchInput, { target: { value: "Cabinet 1" } });
    expect(screen.getByText("IP Phone")).toBeInTheDocument();
    expect(screen.queryByText("Cloud Core Router 2004")).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "MikroTik" } });
    expect(screen.getByText("Cloud Core Router 2004")).toBeInTheDocument();
    expect(screen.queryByText("IP Phone")).not.toBeInTheDocument();
  });

  it("renders assistant activity gallery with minimalist arrow, slide markers, counter, keyboard navigation, and fullscreen lightbox", () => {
    vi.mocked(useActivities).mockReturnValue({
      data: [
        {
          id: "ac-gallery",
          title: "Open House Laboratory",
          category: "internal",
          cover_image: "/cover.jpg",
          gallery_images: ["/cover.jpg", "/rack.jpg", "/demo.jpg"],
        },
      ],
    } as never);

    renderWithProviders(<ActivityPage />, { route: "/activity?tab=assistant" });
    const stage = screen.getByTestId("assistant-media-carousel");
    const track = stage.querySelector(".assistant-media-track") as HTMLElement;
    Object.defineProperty(track, "clientWidth", { configurable: true, value: 600 });
    const scrollToSpy = vi.fn();
    track.scrollTo = scrollToSpy;

    expect(stage).toHaveAttribute("aria-roledescription", "karosel");
    expect(stage.querySelector(".assistant-media-viewport")).toHaveAttribute("data-multi", "true");
    expect(screen.getByTestId("assistant-media-counter")).toHaveTextContent("01 / 03");
    expect(screen.getByTestId("assistant-media-dot-0")).toHaveAttribute("aria-current", "true");

    // Keyboard wrap-around from 01 -> 03 on ArrowLeft, then 03 -> 01 on ArrowRight, driving track scroll
    fireEvent.keyDown(stage, { key: "ArrowLeft" });
    expect(screen.getByTestId("assistant-media-counter")).toHaveTextContent("03 / 03");
    expect(scrollToSpy).toHaveBeenLastCalledWith(expect.objectContaining({ left: 1200 }));
    fireEvent.keyDown(stage, { key: "ArrowRight" });
    expect(screen.getByTestId("assistant-media-counter")).toHaveTextContent("01 / 03");
    expect(scrollToSpy).toHaveBeenLastCalledWith(expect.objectContaining({ left: 0 }));

    // Dot click and Previous button move to slide 2
    fireEvent.click(screen.getByTestId("assistant-media-dot-2"));
    expect(screen.getByTestId("assistant-media-counter")).toHaveTextContent("03 / 03");
    expect(screen.getByTestId("assistant-media-dot-2")).toHaveAttribute("aria-current", "true");

    fireEvent.click(screen.getByRole("button", { name: /Previous|Sebelumnya/i }));
    expect(screen.getByTestId("assistant-media-counter")).toHaveTextContent("02 / 03");

    // Clicking fullscreen opens the active slide (2 / 3) in a native modal <dialog>; Escape closes cleanly
    const fullscreenTrigger = screen.getByTestId("assistant-media-fullscreen");
    fireEvent.click(fullscreenTrigger);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(dialog.tagName).toBe("DIALOG");
    expect(within(dialog).getAllByRole("img")[0]).toHaveAttribute("src", "/rack.jpg");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("omits carousel nav, dots, and mask attributes when an assistant activity has only one image", () => {
    vi.mocked(useActivities).mockReturnValue({
      data: [
        {
          id: "ac-single",
          title: "Single Photo Activity",
          category: "social",
          cover_image: "/only.jpg",
          gallery_images: [],
        },
      ],
    } as never);

    renderWithProviders(<ActivityPage />, { route: "/activity?tab=assistant" });
    const stage = screen.getByTestId("assistant-media-carousel");
    expect(stage).not.toHaveAttribute("aria-roledescription");
    expect(stage.querySelector(".assistant-media-viewport")).not.toHaveAttribute("data-multi");
    expect(screen.queryByRole("button", { name: /Previous|Sebelumnya/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Next|Selanjutnya/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId("assistant-media-counter")).not.toBeInTheDocument();
    expect(screen.queryByTestId("assistant-media-dot-0")).not.toBeInTheDocument();
    expect(screen.getByTestId("assistant-media-fullscreen")).toBeInTheDocument();
  });
});
