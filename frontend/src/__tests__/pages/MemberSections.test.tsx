import { describe, it, expect, vi } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { MemberSections } from "@/components/site/MemberSections";
import { renderWithProviders } from "./test-utils";

vi.mock("@/lib/api/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/hooks")>();
  return {
    ...actual,
    useMembers: vi.fn().mockReturnValue({
      data: [
        {
          id: "head-1",
          name: "Dr. Ir. Wirawan, DEA.",
          role: "lecturer",
          status: "active",
          is_head: true,
          division: "Head of Lab",
          quote: "Advancing research in telecommunication networks.",
          order: 1,
        },
        {
          id: "lecturer-1",
          name: "Dr. Endroyono, S.T., M.T.",
          role: "lecturer",
          status: "active",
          is_head: false,
          division: "Lecturer & Researcher",
          projects: [
            {
              title: "5G Open RAN Testbed Deployment",
              title_id: "Pengembangan Testbed 5G Open RAN",
              funder: "DIKTI / Kemendikbudristek",
              year: "2024–2025",
              role: "Principal Investigator",
              role_id: "Ketua Peneliti",
            },
          ],
          order: 2,
        },
        {
          id: "asst-active-1",
          name: "Fadhil Muhammad",
          role: "assistant",
          status: "active",
          batch: "2023",
          division: "Academics",
          position: "coordinator",
          position_label: "Co-Head of Academic",
          email_public: "fadhil@labtnl.site",
          show_nim: false,
          nim: "5024201001",
          social: {
            linkedin: "https://linkedin.com/in/fadhil-muhammad",
            instagram: "@fadhil_m",
          },
          order: 3,
        },
        {
          id: "asst-alumni-1",
          name: "Budi Santoso",
          role: "assistant",
          status: "alumni",
          batch: "2022",
          division: "Media",
          position: "staff",
          order: 4,
        },
        {
          id: "asst-alumni-2",
          name: "Later Alumni",
          role: "assistant",
          status: "alumni",
          batch: "2023",
          division: "Media",
          position: "staff",
          order: 5,
        },
      ],
      isLoading: false,
    }),
    usePublications: vi.fn().mockReturnValue({
      data: [],
      isLoading: false,
    }),
  };
});

describe("MemberSections Component", () => {
  it("renders Head of Lab and toggles between Active and Alumni assistants", async () => {
    renderWithProviders(<MemberSections />);

    // Head of Lab and Active Assistant present
    expect(screen.getByText("Dr. Ir. Wirawan, DEA.")).toBeInTheDocument();
    expect(screen.getByText("Fadhil Muhammad")).toBeInTheDocument();
    expect(screen.getByTestId("member-status-active-filter")).toHaveAttribute("aria-pressed", "true");

    // Toggle to Alumni
    const alumniFilter = screen.getByTestId("member-status-alumni-filter");
    fireEvent.click(alumniFilter);
    expect(alumniFilter).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("member-status-active-filter")).toHaveAttribute("aria-pressed", "false");

    // Now Alumni assistant is displayed
    await waitFor(() => {
      expect(screen.getByText("Budi Santoso")).toBeInTheDocument();
    });
  });

  it("navigates CMS batch tabs with arrow, Home, and End keys and labels the result panel", () => {
    renderWithProviders(<MemberSections />);
    fireEvent.click(screen.getByTestId("member-status-alumni-filter"));
    const earlier = screen.getByRole("tab", { name: "Angkatan 2022" });
    const later = screen.getByRole("tab", { name: "Angkatan 2023" });
    earlier.focus();
    fireEvent.keyDown(earlier, { key: "ArrowRight" });
    expect(later).toHaveFocus();
    expect(later).toHaveAttribute("aria-selected", "true");
    expect(later).toHaveAttribute("tabindex", "0");
    expect(earlier).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("tabpanel", { name: "Angkatan 2023" })).toHaveTextContent("Later Alumni");
    fireEvent.keyDown(later, { key: "Home" });
    expect(earlier).toHaveFocus();
    fireEvent.keyDown(earlier, { key: "ArrowLeft" });
    expect(later).toHaveFocus();
    fireEvent.keyDown(later, { key: "Home" });
    fireEvent.keyDown(earlier, { key: "End" });
    expect(later).toHaveFocus();
  });

  it("opens Lecturer modal displaying dedicated Research Projects section", async () => {
    renderWithProviders(<MemberSections />);

    // Click on Lecturer card
    const lecturerCard = screen.getByTestId("lecturer-card-lecturer-1");
    fireEvent.click(lecturerCard);

    // Modal opens
    const modal = await screen.findByTestId("member-detail-modal");
    expect(modal).toBeInTheDocument();

    // Research projects section rendered inside modal
    const projectsSection = screen.getByTestId("member-projects-lecturer-1");
    expect(projectsSection).toBeInTheDocument();
    expect(screen.getByText(/Pengembangan Testbed 5G Open RAN/i)).toBeInTheDocument();
    expect(screen.getByText(/Ketua Peneliti/i)).toBeInTheDocument();
  });

  it("assistant card contact links (email, linkedin, instagram) render and stop propagation", () => {
    renderWithProviders(<MemberSections />);

    const emailLink = screen.getByTestId("member-card-email-asst-active-1");
    const linkedinLink = screen.getByTestId("member-card-linkedin-asst-active-1");
    const igLink = screen.getByTestId("member-card-instagram-asst-active-1");

    expect(emailLink).toBeInTheDocument();
    expect(linkedinLink).toBeInTheDocument();
    expect(igLink).toBeInTheDocument();

    // Click contact links; modal should NOT open
    fireEvent.click(emailLink);
    expect(screen.queryByTestId("member-detail-modal")).toBeNull();

    fireEvent.click(linkedinLink);
    expect(screen.queryByTestId("member-detail-modal")).toBeNull();

    fireEvent.click(igLink);
    expect(screen.queryByTestId("member-detail-modal")).toBeNull();
  });

  it("does not expose NIM/NRP when show_nim is false in modal", async () => {
    renderWithProviders(<MemberSections />);

    const assistantCard = screen.getByTestId("assistant-card-asst-active-1");
    fireEvent.click(assistantCard);

    const modal = await screen.findByTestId("member-detail-modal");
    expect(modal).toBeInTheDocument();
    expect(screen.queryByText(/5024201001/)).toBeNull();
    expect(screen.queryByText(/NRP/)).toBeNull();
  });

  it("normalizes Co-Head role labels to Expert Staff of and staff to Staff", async () => {
    renderWithProviders(<MemberSections />);
    expect(screen.getByText("Staf Ahli Academic")).toBeInTheDocument();
    expect(screen.queryByText(/Co-Head/i)).toBeNull();

    fireEvent.click(screen.getByTestId("member-status-alumni-filter"));
    await waitFor(() => {
      expect(screen.getByText("Staf")).toBeInTheDocument();
    });
  });
});
