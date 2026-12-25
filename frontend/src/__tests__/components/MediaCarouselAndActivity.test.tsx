import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, fireEvent, render, act } from "@testing-library/react";
import { FadeCarousel, ImageLightboxModal } from "@/components/site/MediaCarousel";
import ActivityPage from "@/pages/ActivityPage";
import { renderWithProviders } from "./test-utils";

vi.mock("@/lib/api/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/hooks")>();
  return {
    ...actual,
    usePage: vi.fn().mockReturnValue({ data: { blocks: [{ id: "collection", type: "activity_tabs", props: {}, hidden: false }] }, isLoading: false }),
    useProjects: vi.fn().mockReturnValue({ data: [], isLoading: false }),
    usePracticum: vi.fn().mockReturnValue({
      data: [
        {
          id: "prac-1",
          name: "Jaringan Komputer Lanjut",
          shifts: [
            { id: "s1", day: "Senin", time_slot: "08:00 - 10:00", coordinator_name: "Fadhil", room: "B-301" },
          ],
        },
      ],
      isLoading: false,
    }),
    useEquipment: vi.fn().mockReturnValue({ data: [], isLoading: false }),
    useEvents: vi.fn().mockReturnValue({ data: [], isLoading: false }),
    useActivities: vi.fn().mockReturnValue({ data: [], isLoading: false }),
  };
});

describe("MediaCarousel & Activity Components", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps the selected image still until the visitor advances it", () => {
    render(<FadeCarousel images={[{ url: "/a.jpg", alt: "First" }, { url: "/b.jpg", alt: "Second" }]} />);
    act(() => { vi.advanceTimersByTime(12000); });
    expect(screen.getByAltText("First").closest("[hidden]")).toBeNull();
    expect(screen.getByAltText("Second").closest("[hidden]")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /next|berikutnya/i }));
    expect(screen.getByAltText("Second").closest("[hidden]")).toBeNull();
    expect(screen.getByTestId("carousel-counter")).toHaveTextContent("02 / 02");
  });

  it("ImageLightboxModal supports Escape key to close", () => {
    const images = [{ url: "/img1.jpg", alt: "Preview 1" }, { url: "/img2.jpg", alt: "Preview 2" }];
    const onClose = vi.fn();

    render(<ImageLightboxModal images={images} isOpen={true} onClose={onClose} />);

    // Press Escape
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("ActivityPage uses deep-link navigation synced with in-page sliding tabs and preserves the shift table", () => {
    renderWithProviders(<ActivityPage />, { route: "/activity?tab=practicum" });
    expect(screen.getByTestId("activity-inpage-tabs")).toHaveAttribute("role", "tablist");
    expect(screen.getByTestId("activity-inpage-tab-practicum")).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("activity-panel-practicum")).toHaveAttribute("role", "region");
    expect(screen.getByRole("table")).toHaveAccessibleName(/Jaringan Komputer Lanjut/);
    expect(screen.getByText("Jaringan Komputer Lanjut")).toBeInTheDocument();
    expect(screen.getByText("Senin")).toBeInTheDocument();
    expect(screen.getByText("08:00 - 10:00")).toBeInTheDocument();
  });

  it("ActivityPage maps backward-compatible ?tab=training to practicum panel", () => {
    renderWithProviders(<ActivityPage />, { route: "/activity?tab=training" });

    // Verify events panel is active via backward compatibility
    expect(screen.getByTestId("activity-panel-practicum")).toBeInTheDocument();
    expect(screen.getByTestId("practicum-heading")).toBeInTheDocument();
  });
});
