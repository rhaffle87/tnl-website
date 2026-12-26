import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { HomeEvidence } from "@/components/site/HomeEvidence";
import { renderWithProviders } from "./test-utils";
import { useEquipment, usePublications } from "@/lib/api/hooks";
vi.mock("@/lib/api/hooks", async (original) => ({
  ...await original<typeof import("@/lib/api/hooks")>(),
  useEquipment: vi.fn(), usePublications: vi.fn(),
}));
describe("CMS public home excerpts", () => {
  const retryEquipment = vi.fn();
  const retryPublications = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem("tnl-locale", "en");
    vi.mocked(useEquipment).mockReturnValue({ data: [], refetch: retryEquipment } as never);
    vi.mocked(usePublications).mockReturnValue({ data: [], refetch: retryPublications } as never);
  });
  it("does not invent empty sections, statistics, or equipment", () => {
    const { container } = renderWithProviders(<HomeEvidence />);
    expect(container).toBeEmptyDOMElement();
  });
  it("uses published catalogue values, limits excerpts, and keeps source arrays intact", () => {
    const papers = [{ id: "old", title: "Older paper", year: 2024 }, { id: "new", title: "Latest paper", year: 2026 }, { id: "middle", title: "Recent paper", year: 2025 }];
    vi.mocked(usePublications).mockReturnValue({ data: papers } as never);
    vi.mocked(useEquipment).mockReturnValue({ data: [{ id: "server", name: "CMS server", specs: "CMS specification" }] } as never);
    renderWithProviders(<HomeEvidence />);
    expect(screen.getByText("Featured laboratory equipment")).toBeInTheDocument();
    expect(screen.getByText("CMS specification")).toBeInTheDocument();
    expect(screen.getByText("Latest paper")).toBeInTheDocument();
    expect(screen.queryByText("Older paper")).not.toBeInTheDocument();
    expect(papers[0].id).toBe("old");
    expect(screen.getByRole("link", { name: "Explore the facilities" })).toHaveAttribute("href", "/activity?tab=rd#equipment");
  });
  it("reports collection failures and retries without inventing blank listings", () => {
    vi.mocked(useEquipment).mockReturnValue({ data: [], isError: true, refetch: retryEquipment } as never);
    const { container } = renderWithProviders(<HomeEvidence />);
    expect(screen.getByTestId("home-evidence-error")).toBeInTheDocument();
    expect(screen.queryByText("Featured laboratory equipment")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retryEquipment).toHaveBeenCalledOnce();
    expect(retryPublications).toHaveBeenCalledOnce();
    expect(container.querySelector(".home-facility-grid")).toBeNull();
  });
});
