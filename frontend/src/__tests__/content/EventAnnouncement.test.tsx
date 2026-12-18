import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import EventAnnouncementPage from "@/pages/EventAnnouncementPage";
import { EventPortal } from "@/pages/EventPortal";
import { renderWithProviders } from "./test-utils";
import type { LabEvent } from "@/lib/types/types";

const mocks = vi.hoisted(() => ({
    post: vi.fn(),
    event: null as LabEvent | null,
}));

vi.mock("@/lib/api/api", async (original) => ({
    ...await original<typeof import("@/lib/api/api")>(),
    apiPost: mocks.post,
}));

vi.mock("@/lib/api/hooks", async (original) => ({
    ...await original<typeof import("@/lib/api/hooks")>(),
    useEvent: vi.fn(() => ({
        data: mocks.event,
        isLoading: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
        isFetching: false,
    })),
}));

const baseEvent: LabEvent = {
    id: "ev-pkm-2027",
    slug: "tnl-pkm-project-2027",
    title: "TNL PKM PROJECT 2027",
    title_id: "TNL PKM PROJECT 2027",
    type: "recruitment",
    description: "PKM recruitment",
    description_id: "Rekrutmen PKM",
    poster_urls: [],
    documentation: [],
    capacity: 50,
    price: 0,
    modules: [],
    contacts: [],
    form_fields: [],
    status: "published",
    needs_review: false,
    issues: [],
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-07T00:00:00Z",
    event_status: "past",
    registration_state: "closed_deadline",
    registration_closed: true,
    announcement_enabled: true,
    announcement_title: "Selection Results",
    announcement_title_id: "Pengumuman Seleksi",
};

function renderAnnouncement(route = "/activity/events/tnl-pkm-project-2027/announcement") {
    return renderWithProviders(
        <Routes>
            <Route path="/activity/events/:slug/announcement" element={<EventAnnouncementPage />} />
            <Route path="/announcement/:slug" element={<EventAnnouncementPage />} />
        </Routes>,
        { route },
    );
}

describe("Event Selection Announcement Portal", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.setItem("tnl-locale", "id");
        mocks.event = { ...baseEvent };
        Object.defineProperty(window, "scrollTo", { value: vi.fn(), writable: true });
    });

    it("verifies an accepted NRP and reveals the grandeur selection screen with WhatsApp invite", async () => {
        mocks.post.mockResolvedValueOnce({
            status: "accepted",
            nrp: "5028241051",
            name: "Maesiela P",
            event_title: "TNL PKM PROJECT 2027",
            event_title_id: "TNL PKM PROJECT 2027",
            headline: "CONGRATULATIONS!",
            headline_id: "SELAMAT!",
            subtitle: "You Have Passed the Selection",
            subtitle_id: "Kamu Dinyatakan Lolos Seleksi",
            message: "",
            message_id: "Selamat bergabung dengan tim PKM TNL 2027.",
            whatsapp_group_url: "https://chat.whatsapp.com/GNph9kI6XTKFz6wniu4q1S",
            next_steps: [{ title: "Onboarding", title_id: "Briefing Onboarding", date: "2026-12-10", detail: "Wajib hadir." }],
        });

        renderAnnouncement();
        expect(screen.getByTestId("announcement-gate")).toBeInTheDocument();

        fireEvent.change(screen.getByTestId("announcement-nrp-input"), { target: { value: "5028241051" } });
        fireEvent.change(screen.getByTestId("announcement-name-input"), { target: { value: "Maesiela P" } });
        fireEvent.submit(screen.getByTestId("announcement-check-form"));

        expect(await screen.findByTestId("announcement-result-accepted")).toBeInTheDocument();
        expect(mocks.post).toHaveBeenCalledWith(
            "/public/events/tnl-pkm-project-2027/announcement/check",
            { nrp: "5028241051", name: "Maesiela P" },
        );
        expect(screen.getByTestId("announcement-result-headline")).toHaveTextContent("SELAMAT!");
        expect(screen.getByTestId("announcement-result-subtitle")).toHaveTextContent("Kamu Dinyatakan Lolos Seleksi");
        expect(screen.getByTestId("announcement-result-name")).toHaveTextContent("Maesiela P");
        expect(screen.getByTestId("announcement-whatsapp-link")).toHaveAttribute("href", "https://chat.whatsapp.com/GNph9kI6XTKFz6wniu4q1S");
        expect(screen.getByTestId("announcement-next-steps")).toHaveTextContent("Briefing Onboarding");

        fireEvent.click(screen.getByTestId("announcement-check-another"));
        await waitFor(() => expect(screen.getByTestId("announcement-gate")).toBeInTheDocument());
    });

    it("renders the dignified not-selected screen without WhatsApp invite for non-matching NRP", async () => {
        mocks.post.mockResolvedValueOnce({
            status: "not_selected",
            nrp: "5099999999",
            name: null,
            event_title: "TNL PKM PROJECT 2027",
            event_title_id: "TNL PKM PROJECT 2027",
            headline: "Thank You for Applying",
            headline_id: "Terima kasih sudah mendaftar",
            subtitle: "We Regret to Inform You That You Were Not Selected",
            subtitle_id: "Mohon Maaf, Kamu Belum Lolos Seleksi",
            message: "",
            message_id: "",
            whatsapp_group_url: "",
            next_steps: [],
        });

        renderAnnouncement("/announcement/tnl-pkm-project-2027");
        fireEvent.change(screen.getByTestId("announcement-nrp-input"), { target: { value: "5099999999" } });
        fireEvent.change(screen.getByTestId("announcement-name-input"), { target: { value: "Unknown Student" } });
        fireEvent.submit(screen.getByTestId("announcement-check-form"));

        expect(await screen.findByTestId("announcement-result-not_selected")).toBeInTheDocument();
        expect(screen.getByTestId("announcement-result-headline")).toHaveTextContent("Terima kasih sudah mendaftar");
        expect(screen.getByTestId("announcement-result-subtitle")).toHaveTextContent("Mohon Maaf, Kamu Belum Lolos Seleksi");
        expect(screen.queryByTestId("announcement-whatsapp-card")).not.toBeInTheDocument();
    });

    it("shows the Selection Announcement CTA on EventPortal when registration is closed and announcement is enabled", () => {
        renderWithProviders(<EventPortal event={baseEvent} />);
        expect(screen.getByTestId("event-announcement-badge-tnl-pkm-project-2027")).toBeInTheDocument();
        expect(screen.getByTestId("event-announcement-cta-tnl-pkm-project-2027")).toHaveAttribute(
            "href",
            "/activity/events/tnl-pkm-project-2027/announcement",
        );
        expect(screen.getByTestId("event-announcement-card-tnl-pkm-project-2027")).toBeInTheDocument();
    });
});
