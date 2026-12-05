import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { AnnouncementPopup, getLatestPublishedEvent, isRegistrationTarget } from "@/components/site/Chrome";
import type { LabEvent } from "@/lib/types/types";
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
    data: { announcement: { source: "manual", ...announcement } },
  } as unknown as ReturnType<typeof useSettings>);
  const view = renderWithProviders(<AnnouncementPopup />);
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  return view;
}

describe("AnnouncementPopup CMS content", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(useEvents).mockReturnValue({ data: [] } as never);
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

function eventFixture(overrides: Partial<LabEvent> = {}): LabEvent {
  return {
    id: "new", slug: "new-event", title: "New event", title_id: "Acara baru", type: "event",
    description: "New event details", description_id: "Detail acara baru", status: "published",
    created_at: "2026-12-01T03:00:00", updated_at: "2026-12-01T03:00:00", start_date: "2026-12-02",
    reg_status: "open", poster_urls: [], documentation: [], capacity: 0, price: 0,
    modules: [], contacts: [], form_fields: [], needs_review: false, issues: [], ...overrides,
  };
}

describe("latest event popup", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(useEvents).mockReturnValue({ data: [eventFixture()] } as never);
  });

  afterEach(() => vi.useRealTimers());

  it("defaults to event content and its detail route instead of stale manual copy", () => {
    showPopup({ enabled: true, source: undefined, version: 3, title: "Old Open House", body: "Full", url: "/news", cta_label: "Latest news" });
    expect(screen.getByRole("heading")).toHaveTextContent("New event");
    expect(screen.getByText("New event details")).toBeInTheDocument();
    expect(screen.queryByText("Old Open House")).not.toBeInTheDocument();
    expect(screen.getByTestId("announcement-cta-button")).toHaveAttribute("href", "/activity/events/new-event");
    expect(screen.getByTestId("announcement-cta-button")).toHaveTextContent("Register now");
  });

  it("uses the event's Indonesian content", () => {
    showPopup({ enabled: true, source: "latest_event", version: 3 }, "id");
    expect(screen.getByRole("heading")).toHaveTextContent("Acara baru");
    expect(screen.getByText("Detail acara baru")).toBeInTheDocument();
  });

  it.each(["upcoming", "full", "closed", "past"] as const)("uses a neutral link when registration is %s", (reg_status) => {
    vi.mocked(useEvents).mockReturnValue({ data: [eventFixture({ reg_status, waitlist_open: false })] } as never);
    showPopup({ enabled: true, source: "latest_event", version: 3 });
    expect(screen.getByTestId("announcement-cta-button")).toHaveTextContent("Read more");
  });

  it.each([
    ["latest_event", "en"], ["latest_event", "id"], ["manual", "en"], ["manual", "id"],
  ] as const)("shows the %s waitlist action in %s when a full event accepts entries", (source, locale) => {
    vi.mocked(useEvents).mockReturnValue({ data: [eventFixture({
      reg_status: "full", is_full: true, closed_reason: "full", registration_closed: true, waitlist_open: true,
    })] } as never);
    showPopup({ enabled: true, source, title: "Event notice", url: "/activity/events/new-event", version: 3 }, locale);
    const cta = screen.getByRole("link", { name: locale === "id" ? "Daftar Tunggu" : "Join Waitlist" });
    expect(cta).toHaveAttribute("href", "/activity/events/new-event");
  });

  it.each(["closed", "deadline"] as const)("keeps the waitlist CTA neutral when explicitly closed by %s", (closed_reason) => {
    vi.mocked(useEvents).mockReturnValue({ data: [eventFixture({
      reg_status: "full", is_full: true, closed_reason, registration_closed: true, waitlist_open: true,
    })] } as never);
    showPopup({ enabled: true, source: "latest_event", version: 3 });
    expect(screen.getByTestId("announcement-cta-button")).toHaveTextContent("Read more");
  });

  it.each([undefined, [], { items: [] }])("does not show stale manual content before valid event data is available: %j", (data) => {
    vi.mocked(useEvents).mockReturnValue({ data } as never);
    showPopup({ enabled: true, source: "latest_event", title: "Stale notice", version: 3 });
    expect(screen.queryByTestId("announcement-popup")).not.toBeInTheDocument();
  });

  it("remembers dismissal per event and resurfaces a new event without a settings version bump", () => {
    const view = showPopup({ enabled: true, source: "latest_event", version: 3 });
    fireEvent.click(screen.getByTestId("announcement-dismiss-button"));
    expect(localStorage.getItem("tnl-announcement-3-event-new")).toBe("dismissed");
    view.unmount();
    const same = showPopup({ enabled: true, source: "latest_event", version: 3 });
    expect(screen.queryByTestId("announcement-popup")).not.toBeInTheDocument();
    same.unmount();
    vi.mocked(useEvents).mockReturnValue({ data: [eventFixture({ id: "next", title: "Next event" })] } as never);
    showPopup({ enabled: true, source: "latest_event", version: 3 });
    expect(screen.getByRole("heading")).toHaveTextContent("Next event");
  });

  it("does not reuse the old manual dismissal for a new automatic event", () => {
    localStorage.setItem("tnl-announcement-3", "dismissed");
    showPopup({ enabled: true, source: "latest_event", version: 3 });
    expect(screen.getByTestId("announcement-popup")).toBeInTheDocument();
  });

  it.each(["latest_event", "manual"] as const)("dismisses the %s notice when its CTA is followed", (source) => {
    showPopup({ enabled: true, source, title: "Event notice", url: "/activity/events/new-event", version: 3 });
    fireEvent.click(screen.getByTestId("announcement-cta-button"));
    expect(screen.queryByTestId("announcement-popup")).not.toBeInTheDocument();
    expect(localStorage.getItem(`tnl-announcement-3${source === "latest_event" ? "-event-new" : ""}`)).toBe("dismissed");
  });

  it("switches to a newly fetched event and clears the shell state when no event remains", () => {
    localStorage.setItem("tnl-locale", "en");
    const onOpenChange = vi.fn();
    let refresh!: () => void;
    function Subject() {
      const [, setRevision] = useState(0);
      refresh = () => setRevision((value) => value + 1);
      return <AnnouncementPopup onOpenChange={onOpenChange} />;
    }
    vi.mocked(useSettings).mockReturnValue({ data: { announcement: { enabled: true, version: 3 } } } as never);
    renderWithProviders(<Subject />);
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole("heading")).toHaveTextContent("New event");
    vi.mocked(useEvents).mockReturnValue({ data: [eventFixture({ id: "next", title: "Next event" })] } as never);
    act(() => refresh());
    expect(screen.queryByTestId("announcement-popup")).not.toBeInTheDocument();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole("heading")).toHaveTextContent("Next event");
    vi.mocked(useEvents).mockReturnValue({ data: [] } as never);
    act(() => refresh());
    expect(screen.queryByTestId("announcement-popup")).not.toBeInTheDocument();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("keeps manual copy when published events exist", () => {
    showPopup({ enabled: true, source: "manual", title: "Manual news", url: "/news", version: 3 });
    expect(screen.getByRole("heading")).toHaveTextContent("Manual news");
    expect(screen.getByTestId("announcement-cta-button")).toHaveAttribute("href", "/news");
  });

  it("encodes a public ID when the latest event has no slug", () => {
    vi.mocked(useEvents).mockReturnValue({ data: [eventFixture({ id: "event / one", slug: "" })] } as never);
    showPopup({ enabled: true, source: "latest_event", version: 3 });
    expect(screen.getByTestId("announcement-cta-button")).toHaveAttribute("href", "/activity/events/event%20%2F%20one");
  });

  it("selects by creation time without prioritizing Open House, edits or the furthest scheduled date", () => {
    const events = [
      eventFixture({ id: "old", slug: "open-house-tnl", created_at: "2026-11-19T11:00:00Z", updated_at: "2026-12-03T00:00:00Z", start_date: "2028-01-01" }),
      eventFixture(),
      eventFixture({ id: "draft", status: "draft", created_at: "2027-01-01T00:00:00Z" }),
    ];
    const order = events.map((event) => event.id);
    expect(getLatestPublishedEvent(events)?.id).toBe("new");
    expect(events.map((event) => event.id)).toEqual(order);
  });

  it("compares offset timestamps as instants and treats timezone-less CMS timestamps as UTC", () => {
    expect(getLatestPublishedEvent([
      eventFixture({ id: "offset", created_at: "2026-12-01T09:30:00+07:00" }),
      eventFixture({ id: "utc", created_at: "2026-12-01T03:00:00" }),
    ])?.id).toBe("utc");
  });

  it("falls back to the event date for missing or invalid creation dates", () => {
    expect(getLatestPublishedEvent([
      eventFixture({ id: "invalid", created_at: "invalid", start_date: "2026-11-28" }),
      eventFixture({ id: "undated", created_at: "", start_date: null }),
      eventFixture({ id: "recent", created_at: "", start_date: "2026-12-02" }),
    ])?.id).toBe("recent");
    expect(getLatestPublishedEvent([eventFixture({ status: "draft" })])).toBeUndefined();
  });

  it("closes modal popup on Escape and restores focus to the opener element", () => {
    const opener = document.createElement("button");
    opener.textContent = "Opener";
    document.body.appendChild(opener);
    opener.focus();
    try {
      showPopup({ enabled: true, style: "modal", title: "Modal Esc", version: 99 });
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      fireEvent.keyDown(document, { key: "Escape" });
      expect(screen.queryByTestId("announcement-popup")).not.toBeInTheDocument();
      expect(opener).toHaveFocus();
    } finally {
      opener.remove();
    }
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
