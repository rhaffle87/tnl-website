import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import ContentManager from "@/pages/admin/ContentManager";
import { renderWithProviders } from "./test-utils";

const mocks = vi.hoisted(() => ({
  renders: new Map<string, number>(),
  apiGet: vi.fn(),
}));

vi.mock("@/components/admin/AdminActions", async () => {
  const actual = await vi.importActual<typeof import("@/components/admin/AdminActions")>("@/components/admin/AdminActions");
  return {
    ...actual,
    AdminActionMenu: (props: Parameters<typeof actual.AdminActionMenu>[0]) => {
      mocks.renders.set(props.testId, (mocks.renders.get(props.testId) ?? 0) + 1);
      return <actual.AdminActionMenu {...props} />;
    },
  };
});

vi.mock("@/lib/api/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/api")>("@/lib/api/api");
  return { ...actual, apiGet: mocks.apiGet };
});

beforeEach(() => {
  mocks.renders.clear();
  mocks.apiGet.mockReset();
  mocks.apiGet.mockImplementation(async (url: string) => {
    if (!url.startsWith("/admin/content/posts?")) return {};
    const offset = Number(new URL(url, "http://localhost").searchParams.get("offset"));
    return {
      items: Array.from({ length: offset === 0 ? 50 : 1 }, (_, index) => ({
        id: `render-${offset + index}`, title: `Item ${offset + index}`, status: "draft",
      })),
      total: 51,
    };
  });
});

function renderList() {
  return renderWithProviders(
    <Routes><Route path="/admin/content/:resource" element={<ContentManager />} /></Routes>,
    { route: "/admin/content/posts" },
  );
}

describe("content list render isolation", () => {
  it("keeps existing row menus unchanged while appending another page", async () => {
    renderList();
    await screen.findByTestId("content-row-render-49");
    const before = mocks.renders.get("content-actions-render-0");
    fireEvent.click(screen.getByTestId("load-more-content"));
    await screen.findByTestId("content-row-render-50");
    expect(screen.getByTestId("content-count")).toHaveTextContent("51 of 51");
    expect(mocks.renders.get("content-actions-render-0")).toBe(before);
  });

  it("updates the selected row without rendering unrelated row menus", async () => {
    renderList();
    await screen.findByTestId("content-row-render-49");
    const before = mocks.renders.get("content-actions-render-1");
    fireEvent.click(screen.getByTestId("content-select-render-0"));
    await waitFor(() => expect(screen.getByTestId("content-bulk-bar")).toHaveTextContent("1 selected"));
    expect(screen.getByTestId("content-select-render-0")).toBeChecked();
    expect(screen.getByTestId("content-select-render-1")).not.toBeChecked();
    expect(mocks.renders.get("content-actions-render-1")).toBe(before);
  });
});
