import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { renderWithProviders } from "./test-utils";
import EventDetailPage from "@/pages/EventDetailPage";
import { useEvent, useSubmitRegistration } from "@/lib/api/hooks";
import { formatDate } from "@/components/site/Primitives";

const { state } = vi.hoisted(() => ({ state: { data: { id: "public-id", slug: "cms-event", title: "CMS Event Detail", description: "CMS description", reg_status: "open", modules: [{ title: "CMS session", detail: "Session details" }], contacts: [{ name: "CMS contact", email: "contact@example.org" }], documentation: [{ url: "/uploads/documentation.jpg", alt: "CMS documentation" }], form_fields: [] } as Record<string, unknown> | undefined, isLoading: false, isError: false } }));
vi.mock("@/lib/api/hooks", async (original) => ({ ...await original<typeof import("@/lib/api/hooks")>(), useEvent: vi.fn(() => state), useSubmitRegistration: vi.fn(() => ({ mutateAsync: vi.fn() })) }));
vi.mock("@/components/site/RegistrationDialog", () => ({ RegistrationDialog: ({ event, onClose }: { event: { id: string }; onClose: () => void }) => <div role="dialog" data-event-id={event.id}><button onClick={onClose}>Close registration</button></div> }));

function renderDetail(route = "/activity/events/cms-event") {
  return renderWithProviders(<Routes><Route path="/activity/events/:slug" element={<EventDetailPage />} /></Routes>, { route });
}

describe("CMS event detail route", () => {
  beforeEach(() => {
    localStorage.setItem("tnl-locale", "en");
    state.isLoading = false;
    state.isError = false;
    state.data = {
      id: "public-id", slug: "cms-event", title: "CMS Event Detail", description: "CMS description", reg_status: "open",
      modules: [{ title: "CMS session", detail: "Session details" }], contacts: [{ name: "CMS contact", email: "contact@example.org" }],
      documentation: [{ url: "/uploads/documentation.jpg", alt: "CMS documentation" }],
      form_fields: [{ label: "Full name", type: "text", required: true, options: [] }],
    };
  });
  it("automatically renders the Open House portal layout for any CMS event", () => {
    state.data!.type = "workshop";
    state.data!.gallery_images = ["/uploads/independent-workshop.jpg"];
    const { container } = renderDetail();
    expect(screen.getByTestId("event-portal")).toBeInTheDocument();
    expect(container.querySelector(".utility-masthead .utility-title")).toHaveTextContent("CMS Event Detail");
    expect(container.querySelector(".open-house-figure")).toBeInTheDocument();
    expect(container.querySelector(".open-house-registration .open-house-form")).toBeInTheDocument();
    expect(screen.queryByText("OPEN HOUSE / TNL - ITS")).not.toBeInTheDocument();
    expect(screen.queryByText("Open to new & current students")).not.toBeInTheDocument();
  });
  it("loads the existing public event hook by route slug and preserves CMS content", () => {
    renderDetail();
    expect(useEvent).toHaveBeenCalledWith("cms-event");
    expect(screen.getByRole("heading", { level: 1, name: "CMS Event Detail" })).toBeInTheDocument();
    expect(screen.getByText("CMS session")).toBeInTheDocument();
    expect(screen.getByAltText("CMS documentation")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /contact@example.org/ })).toHaveAttribute("href", "mailto:contact@example.org");
    expect(screen.getByTestId("event-detail-back")).toHaveAttribute("href", "/activity?tab=events");
    expect(screen.queryByTestId("event-detail-link-cms-event")).not.toBeInTheDocument();
  });
  it("renders the CMS registration form directly on the event's own page", () => {
    state.data!.form_fields = [{ label: "Full name", type: "text", required: true, options: [] }];
    renderDetail();
    expect(useSubmitRegistration).toHaveBeenCalledWith("public-id");
    expect(screen.getByTestId("registration-form")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Register now" })).toHaveAttribute("href", "#form-section");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("keeps long CMS copy out of the masthead and links to its reading section", () => {
    state.data!.description = "A long event introduction\nWith its own second paragraph.";
    renderDetail();
    const description = screen.getByText(/A long event introduction/);
    expect(description.closest("header")).toBeNull();
    expect(description.closest("section")).toHaveAccessibleName("About the event");
    expect(screen.getByRole("navigation", { name: "Event navigation" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "About the event" })).toHaveAttribute("href", "#event-overview");
  });
  it("uses CMS art as a decorative hero while preserving one intact accessible poster", () => {
    Object.assign(state.data!, { cover_image: "/uploads/poster.jpg", poster_urls: ["/uploads/poster.jpg", "/uploads/second.jpg"], gallery_images: ["/uploads/second.jpg"] });
    const { container } = renderDetail();
    expect(container.querySelectorAll('img[src="/uploads/poster.jpg"]')).toHaveLength(2);
    expect(container.querySelectorAll('img[src="/uploads/second.jpg"]')).toHaveLength(1);
    const backdrop = screen.getByTestId("event-hero-backdrop");
    expect(backdrop).toHaveAttribute("aria-hidden", "true");
    expect(backdrop.querySelector("img")).toHaveAttribute("alt", "");
    expect(backdrop.querySelector("img")).toHaveAttribute("fetchpriority", "high");
    expect(container.querySelectorAll('.portal-poster img[src="/uploads/poster.jpg"]')).toHaveLength(1);
    expect(screen.queryByTestId("carousel-counter")).not.toBeInTheDocument();
  });
  it("adapts the editorial layout when optional event content is absent", () => {
    Object.assign(state.data!, { description: "", description_id: "", cover_image: "", poster_urls: [], gallery_images: [], modules: [], contacts: [], documentation: [] });
    const { container } = renderDetail();
    expect(container.querySelector(".portal-hero")).toHaveAttribute("data-has-media", "false");
    expect(screen.queryByTestId("event-hero-backdrop")).not.toBeInTheDocument();
    const navigation = screen.getByRole("navigation", { name: "Event navigation" });
    expect(navigation.querySelectorAll("a")).toHaveLength(1);
    expect(navigation.querySelector("a")).toHaveAttribute("href", "#form-section");
    expect(screen.getByTestId("registration-form")).toBeInTheDocument();
  });
  it("presents dated metadata as a readable definition list with machine-readable dates", () => {
    state.data!.start_date = "2026-12-01";
    state.data!.end_date = "2026-12-03";
    state.data!.location = "B-301";
    const { container } = renderDetail();
    const date = screen.getByTestId("event-date-cms-event");
    expect(date.tagName).toBe("DD");
    expect(date.closest("dl")).toBeInTheDocument();
    expect(date.querySelectorAll("time")).toHaveLength(2);
    expect(date.querySelector("time")).toHaveAttribute("dateTime", "2026-12-01");
    expect(screen.getByText("B-301").tagName).toBe("DD");
    expect(screen.getByText("CMS session").closest("section")).toHaveAccessibleName();
    expect(container.querySelectorAll("h4")).toHaveLength(0);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });
  it("places registration directly after key facts, before the curriculum", () => {
    renderDetail();
    const register = screen.getByTestId("event-register-button-cms-event");
    const module = screen.getByText("CMS session");
    expect(register.compareDocumentPosition(module) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("submits the inline CMS form using the public event ID", async () => {
    const mutateAsync = vi.fn().mockResolvedValue({ ok: true, status: "registered", message: "Registration received" });
    vi.mocked(useSubmitRegistration).mockReturnValueOnce({ mutateAsync } as unknown as ReturnType<typeof useSubmitRegistration>);
    renderDetail();
    fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: "Test Participant" } });
    fireEvent.click(screen.getByTestId("registration-consent-checkbox"));
    fireEvent.submit(screen.getByTestId("registration-form"));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect(mutateAsync.mock.calls[0][0].get("f_full-name")).toBe("Test Participant");
    expect(mutateAsync.mock.calls[0][0].get("consent")).toBe("1");
    expect(await screen.findByTestId("registration-success")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it.each(["closed", "past", "upcoming"]) ("does not open registration for server status %s", (status) => {
    state.data!.reg_status = status;
    renderDetail();
    expect(screen.getByTestId("event-register-button-cms-event")).toBeDisabled();
  });
  it.each([
    ["en", "ongoing", "In progress", "Register now"],
    ["id", "ongoing", "Berlangsung", "Daftar sekarang"],
    ["en", "past", "Past event", "Register now"],
    ["id", "past", "Kegiatan selesai", "Daftar sekarang"],
  ] as const)("uses structured open registration independently of the %s event schedule", (locale, schedule, scheduleLabel, buttonLabel) => {
    localStorage.setItem("tnl-locale", locale);
    Object.assign(state.data!, {
      event_status: schedule,
      registration_state: "open",
      reg_status: "past",
      closed_reason: "past",
      registration_closed: true,
    });
    renderDetail();
    expect(screen.getByTestId("event-status-badge-cms-event")).toHaveTextContent(scheduleLabel);
    expect(screen.getByTestId("event-register-button-cms-event")).toHaveTextContent(buttonLabel);
    expect(screen.getByTestId("event-register-button-cms-event")).toBeEnabled();
  });
  it.each([
    ["en", "Upcoming", "Registration Not Yet Open", "Registration opens on 4 December 2026."],
    ["id", "Akan datang", "Pendaftaran Belum Dibuka", "Pendaftaran dibuka pada 4 Desember 2026."],
  ] as const)("explains not-yet-open registration with a localized opening date in %s", (locale, scheduleLabel, buttonLabel, note) => {
    localStorage.setItem("tnl-locale", locale);
    Object.assign(state.data!, {
      event_status: "upcoming",
      registration_state: "not_yet_open",
      reg_status: "closed",
      closed_reason: "closed",
      registration_closed: true,
      reg_open_date: "2026-12-04",
    });
    renderDetail();
    expect(screen.getByTestId("event-status-badge-cms-event")).toHaveTextContent(scheduleLabel);
    expect(screen.getByTestId("event-reg-note-cms-event")).toHaveTextContent(note);
    expect(screen.getByTestId("event-register-button-cms-event")).toHaveTextContent(buttonLabel);
    expect(screen.getByTestId("event-register-button-cms-event")).toBeDisabled();
  });
  it.each([
    ["en", "Capacity Full", "Capacity is full."],
    ["id", "Kuota Penuh", "Kuota peserta telah terpenuhi."],
  ] as const)("uses the capacity-full copy when waitlist is disabled in %s", (locale, buttonLabel, note) => {
    localStorage.setItem("tnl-locale", locale);
    Object.assign(state.data!, {
      event_status: "ongoing",
      registration_state: "full",
      reg_status: "open",
      registration_closed: false,
      is_full: false,
      waitlist_open: false,
    });
    renderDetail();
    expect(screen.getByTestId("event-status-badge-cms-event")).toHaveTextContent(locale === "id" ? "Berlangsung" : "In progress");
    expect(screen.getByTestId("event-reg-note-cms-event")).toHaveTextContent(note);
    expect(screen.getByTestId("event-register-button-cms-event")).toHaveTextContent(buttonLabel);
    expect(screen.getByTestId("event-register-button-cms-event")).toBeDisabled();
  });
  it.each([
    ["en", "closed_manual", "Registration Closed"],
    ["id", "closed_manual", "Pendaftaran Ditutup"],
    ["en", "closed_deadline", "Registration Closed"],
    ["id", "closed_deadline", "Pendaftaran Ditutup"],
    ["en", "closed_event", "Registration Closed"],
    ["id", "closed_event", "Pendaftaran Ditutup"],
  ] as const)("keeps structured %s registration closure distinct from capacity", (locale, registrationState, buttonLabel) => {
    localStorage.setItem("tnl-locale", locale);
    Object.assign(state.data!, {
      registration_state: registrationState,
      reg_status: "full",
      is_full: true,
      waitlist_open: true,
      registration_closed: true,
    });
    renderDetail();
    expect(screen.getByTestId("event-register-button-cms-event")).toHaveTextContent(buttonLabel);
    expect(screen.getByTestId("event-register-button-cms-event")).toBeDisabled();
  });
  it("preserves calendar dates when the viewer is west of UTC", () => {
    const timezone = process.env.TZ;
    try {
      process.env.TZ = "America/Los_Angeles";
      expect(formatDate("2026-12-02", "en")).toBe("2 December 2026");
      expect(formatDate("2026-12-02", "id")).toBe("2 Desember 2026");
    } finally {
      if (timezone === undefined) delete process.env.TZ;
      else process.env.TZ = timezone;
    }
  });
  it("allows a full event to reach its enabled waitlist", () => {
    state.data!.reg_status = "full";
    state.data!.registration_state = "full";
    state.data!.is_full = true;
    state.data!.closed_reason = "full";
    state.data!.registration_closed = true;
    state.data!.waitlist_open = true;
    renderDetail();
    const button = screen.getByTestId("event-register-button-cms-event");
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute("href", "#form-section");
    expect(screen.getByTestId("registration-form")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("keeps a full event closed when explicitly closed by the organizer", () => {
    state.data!.reg_status = "closed";
    state.data!.is_full = true;
    state.data!.closed_reason = "closed";
    state.data!.registration_closed = true;
    state.data!.waitlist_open = true;
    renderDetail();
    expect(screen.getByTestId("event-register-button-cms-event")).toBeDisabled();
  });
  it("preserves full/waitlist registration behavior", () => {
    state.data!.reg_status = "full";
    renderDetail();
    expect(screen.getByTestId("event-register-button-cms-event")).toHaveAttribute("href", "#form-section");
    expect(screen.getByTestId("registration-form")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("accepts a public event ID for records without a slug", () => {
    renderDetail("/activity/events/public-id");
    expect(useEvent).toHaveBeenCalledWith("public-id");
  });
  it("renders a loading state without stale registration controls", () => {
    state.isLoading = true;
    renderDetail();
    expect(screen.getByTestId("event-detail-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("event-register-button-cms-event")).not.toBeInTheDocument();
  });
  it("renders an unavailable state instead of fabricating an event", () => {
    state.isError = true;
    renderDetail();
    expect(screen.getByTestId("event-detail-unavailable")).toBeInTheDocument();
    expect(screen.queryByTestId("event-register-button-cms-event")).not.toBeInTheDocument();
  });
});
