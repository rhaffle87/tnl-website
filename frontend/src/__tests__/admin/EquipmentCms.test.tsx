import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import ContentManager, { RESOURCE_SPECS } from "@/pages/admin/ContentManager";
import ContentEditor from "@/pages/admin/ContentEditor";
import { renderWithProviders } from "./test-utils";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
}));

vi.mock("@/lib/api/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/api")>("@/lib/api/api");
  return { ...actual, apiGet: mocks.apiGet };
});

vi.mock("@/components/admin/media", () => ({
  InlineMediaField: ({ label, value, onChange, testId }: { label: string; value: string; onChange: (value: string) => void; testId?: string }) => (
    <input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId} />
  ),
  MultiMediaField: () => null,
}));

vi.mock("@/components/admin/editor", () => ({
  RichTextField: ({ id, value, onChange, testId }: { id: string; value: string; onChange: (value: string) => void; testId?: string }) => (
    <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} data-testid={testId} />
  ),
}));

beforeEach(() => {
  mocks.apiGet.mockReset();
  mocks.apiGet.mockImplementation(async (url: string) => {
    if (url.startsWith("/admin/content/equipment?")) {
      const parsed = new URL(url, "http://localhost");
      const loc = parsed.searchParams.get("location");
      const items = [
        {
          id: "eq-ip-phone",
          name: "IP Phone",
          category: "VoIP & Telephony",
          location: "Ruang B-301 · Lemari 1",
          quantity: 19,
          published: true,
        },
        {
          id: "eq-ccr-2004",
          name: "Cloud Core Router 2004",
          category: "networking",
          location: "Ruang B-301 · Lemari 2",
          quantity: 1,
          published: true,
        },
      ].filter((row) => !loc || row.location.includes(loc));
      return { items, total: items.length };
    }
    if (url === "/admin/content/equipment/eq-ip-phone") {
      return {
        id: "eq-ip-phone",
        name: "IP Phone",
        category: "VoIP & Telephony",
        location: "Ruang B-301 · Lemari 1",
        quantity: 19,
        status: "available",
        published: true,
      };
    }
    return {};
  });
});

describe("Equipment CMS list and editor specs", () => {
  it("shows quantity in equipment row metadata and filters by cabinet location", async () => {
    renderWithProviders(
      <Routes><Route path="/admin/content/:resource" element={<ContentManager />} /></Routes>,
      { route: "/admin/content/equipment" },
    );

    const row = await screen.findByTestId("content-row-eq-ip-phone");
    expect(row).toHaveTextContent("VoIP & Telephony");
    expect(row).toHaveTextContent("Ruang B-301 · Lemari 1");
    expect(row).toHaveTextContent("19 units");
    expect(screen.getByTestId("content-row-eq-ccr-2004")).toHaveTextContent("1 unit");

    fireEvent.click(screen.getByTestId("content-location-filter-lemari-1"));
    await waitFor(() => {
      expect(mocks.apiGet).toHaveBeenCalledWith(expect.stringContaining("location=Lemari%201"));
    });
    expect(await screen.findByTestId("content-row-eq-ip-phone")).toBeInTheDocument();
    expect(screen.queryByTestId("content-row-eq-ccr-2004")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("content-clear-filters"));
    expect(await screen.findByTestId("content-row-eq-ccr-2004")).toBeInTheDocument();
  });

  it("exposes VoIP & Telephony category preset and Lemari 1–3 location presets in the equipment editor", async () => {
    const categoryField = RESOURCE_SPECS.equipment.fields.find((f) => f.key === "category");
    const locationField = RESOURCE_SPECS.equipment.fields.find((f) => f.key === "location");
    expect(categoryField?.options).toContain("VoIP & Telephony");
    expect(locationField?.options).toEqual(
      expect.arrayContaining([
        "Ruang B-301 · Lemari 1",
        "Ruang B-301 · Lemari 2",
        "Ruang B-301 · Lemari 3",
      ]),
    );

    renderWithProviders(
      <Routes><Route path="/admin/content/:resource/:id" element={<ContentEditor />} /></Routes>,
      { route: "/admin/content/equipment/eq-ip-phone" },
    );

    const locInput = await screen.findByTestId("content-field-location");
    expect(locInput).toHaveValue("Ruang B-301 · Lemari 1");
    fireEvent.click(screen.getByRole("button", { name: "Ruang B-301 · Lemari 2" }));
    expect(locInput).toHaveValue("Ruang B-301 · Lemari 2");
  });
});
