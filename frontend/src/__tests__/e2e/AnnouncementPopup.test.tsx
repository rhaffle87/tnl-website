import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { AnnouncementPopup, isRegistrationTarget } from "@/components/site/Chrome";
import { useEvents, useSettings } from "@/lib/api/hooks";
import { renderWithProviders } from "./test-utils";

vi.mock("@/lib/api/hooks", () => ({
  useSettings: vi.fn(() => ({ data: undefined })),
  useEvents: vi.fn(() => ({ data: [] })),
}));

type Announcement = Record<string, unknown>;

function showPopup(announcement: Announcement, locale: "en" | "id" = "en") {
  window.localStorage.setItem("tnl-locale", locale);
  vi.mocked(useSettings).mockReturnValue({
    data: { announcement },
  } as unknown as ReturnType<typeof useSettings>);
  renderWithProviders(<AnnouncementPopup />);
  act(() => {
    vi.advanceTimersByTime(1000);
  });
}

describe("AnnouncementPopup CMS content", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses a neutral fallback when the legacy registration destination has no selected event", () => {
    showPopup({ enabled: true, title: "Cisco training", body: "Room B-301.", version: 1 });
    const cta = screen.getByTestId("announcement-cta-button");
    expect(cta).toHaveTextContent("Read more");
    expect(cta).toHaveAttribute("href", "/activity?tab=events");
  });

  it("treats a non-array event response as no selectable event", () => {
    vi.mocked(useEvents).mockReturnValue({ data: { items: [] } } as never);
    showPopup({ enabled: true, title: "News update", url: "/news", version: 9 });
    expect(screen.getByTestId("announcement-popup")).toBeInTheDocument();
    expect(screen.getByTestId("announcement-cta-button")).toHaveTextContent("Read more");
  });

  it("renders the CMS call-to-action label and target verbatim", () => {
    showPopup({
      enabled: true,
      title: "Open House is full",
      title_id: "Kuota Open House penuh",
      body: "Thank you for the enthusiasm.",
      body_id: "Terima kasih atas antusiasmenya.",
      cta_label: "Latest news",
      cta_label_id: "Lihat berita",
      url: "/news",
      version: 2,
    });
    const cta = screen.getByTestId("announcement-cta-button");
    expect(cta).toHaveTextContent("Latest news");
    expect(cta).toHaveAttribute("href", "/news");
    expect(screen.getByText("Open House is full")).toBeInTheDocument();
  });

  it("shows the Indonesian copy and label for Indonesian visitors", () => {
    showPopup(
      {
        enabled: true,
        title: "Open House is full",
        title_id: "Kuota Open House penuh",
        body: "Thank you.",
        body_id: "Terima kasih atas antusiasmenya.",
        cta_label: "Latest news",
        cta_label_id: "Lihat berita",
        url: "/news",
        version: 2,
      },
      "id"
    );
    expect(screen.getByText("Kuota Open House penuh")).toBeInTheDocument();
    expect(screen.getByTestId("announcement-cta-button")).toHaveTextContent("Lihat berita");
  });

  it("stays quiet when the announcement is disabled", () => {
    showPopup({ enabled: false, title: "Nothing to see", version: 1 });
    expect(screen.queryByTestId("announcement-popup")).not.toBeInTheDocument();
  });

  it("remembers a dismissal for the current version only", () => {
    showPopup({ enabled: true, title: "First", version: 4 });
    fireEvent.click(screen.getByTestId("announcement-dismiss-button"));
    expect(screen.queryByTestId("announcement-popup")).not.toBeInTheDocument();
    expect(window.localStorage.getItem("tnl-announcement-4")).toBe("dismissed");
  });

  it("does not resurface a dismissed version but does show a newer one", () => {
    window.localStorage.setItem("tnl-announcement-4", "dismissed");
    showPopup({ enabled: true, title: "Same version", version: 4 });
    expect(screen.queryByTestId("announcement-popup")).not.toBeInTheDocument();

    showPopup({ enabled: true, title: "Bumped version", version: 5 });
    expect(screen.getByTestId("announcement-popup")).toBeInTheDocument();
  });

  it("never labels a non-registration target \"Register now\"", () => {
    showPopup({ enabled: true, title: "Open House is full", body: "See the news page.", url: "/news", version: 3 });
    const cta = screen.getByTestId("announcement-cta-button");
    expect(cta).toHaveAttribute("href", "/news");
    expect(cta).toHaveTextContent("Read more");
    expect(cta).not.toHaveTextContent("Register now");
  });

  it("uses the Indonesian neutral label for a news target", () => {
    showPopup({ enabled: true, title: "Kuota penuh", body: "Lihat berita.", url: "/news", version: 3 }, "id");
    expect(screen.getByTestId("announcement-cta-button")).toHaveTextContent("Selengkapnya");
  });

  it("keeps \"Register now\" when the target really is a registration page", () => {
    vi.mocked(useEvents).mockReturnValue({ data: [{ id: "event-open", slug: "open-house-tnl", status: "published", reg_status: "open" }] } as never);
    showPopup({ enabled: true, title: "Cisco training", body: "Room B-301.", url: "/activity?tab=events", version: 6 });
    const cta = screen.getByTestId("announcement-cta-button");
    expect(cta).toHaveTextContent("Register now");
    expect(cta).toHaveAttribute("href", "/activity?tab=events");
  });

  it("uses the event selected by the CTA route instead of another event's status", () => {
    vi.mocked(useEvents).mockReturnValue({ data: [
      { id: "closed-id", slug: "closed-event", status: "published", reg_status: "closed" },
      { id: "open-id", slug: "open-event", status: "published", reg_status: "open" },
    ] } as never);
    showPopup({ enabled: true, title: "Open event", body: "Register.", url: "/activity/events/open-event", version: 7 });
    expect(screen.getByTestId("announcement-cta-button")).toHaveTextContent("Register now");
  });

  it("uses a neutral label when the selected event is closed even if another event is open", () => {
    vi.mocked(useEvents).mockReturnValue({ data: [
      { id: "open-id", slug: "open-event", status: "published", reg_status: "open" },
      { id: "closed-id", slug: "closed-event", status: "published", reg_status: "closed" },
    ] } as never);
    showPopup({ enabled: true, title: "Closed event", body: "Registration closed.", url: "/activity/events/closed-event", version: 8 });
    expect(screen.getByTestId("announcement-cta-button")).toHaveTextContent("Read more");
  });
});

describe("isRegistrationTarget", () => {
  it("only accepts registration destinations", () => {
    for (const yes of ["/activity", "/activity?tab=events", "/activity/events/workshop", "/events", "/join", "/open-house/"]) {
      expect(isRegistrationTarget(yes), yes).toBe(true);
    }
    for (const no of ["/activity?tab=practicum", "/news", "/news/cisco", "/member", "/contact", "https://labtnl.site/news", ""]) {
      expect(isRegistrationTarget(no), no).toBe(false);
    }
  });
});
