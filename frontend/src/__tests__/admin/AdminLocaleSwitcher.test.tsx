import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminLayout from "@/pages/admin/AdminLayout";
import AdminDashboard from "@/pages/admin/AdminDashboard";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";
import { LocaleProvider } from "@/components/site/SiteLayout";
import { apiGet } from "@/lib/api/api";
import type { AuthUser } from "@/lib/types/types";

const mockUser: AuthUser = {
  id: "u-editor",
  name: "Editor TNL",
  email: "editor@its.ac.id",
  role: "editor",
  divisions: ["event"],
  active: true,
  totp_enabled: false,
  created_at: "2026-01-01T00:00:00Z",
};

vi.mock("@/lib/api/hooks", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/hooks")>("@/lib/api/hooks");
  return {
    ...actual,
    useMe: () => ({ data: mockUser, isLoading: false, isError: false }),
  };
});

vi.mock("@/lib/api/api", async () => ({
  ...await vi.importActual<typeof import("@/lib/api/api")>("@/lib/api/api"),
  apiGet: vi.fn(),
}));

describe("Admin CMS EN/ID locale switcher", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("tnl-locale", "en");
    vi.mocked(apiGet).mockImplementation(async (path: string) => {
      if (path.startsWith("/admin/dashboard")) {
        return {
          published_posts: 3,
          posts: 5,
          members: 12,
          open_events: 2,
          events: 4,
          registrations: 18,
          pending_registrations: 4,
          new_messages: 1,
          needs_review: 0,
        };
      }
      if (path.startsWith("/admin/audit")) {
        return {
          items: [
            {
              id: "aud-1",
              action: "update",
              resource: "events",
              actor_email: "editor@its.ac.id",
              created_at: "2026-10-15T08:30:00Z",
            },
          ],
          total: 1,
        };
      }
      return { items: [], total: 0 };
    });
  });

  it("toggles AdminLayout and AdminDashboard cleanly between EN and ID", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/admin"]}>
          <LocaleProvider>
            <Routes>
              <Route element={<AdminLocaleProvider><AdminLayout /></AdminLocaleProvider>}>
                <Route path="/admin" element={<AdminDashboard />} />
              </Route>
            </Routes>
          </LocaleProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const toggle = await screen.findByTestId("admin-locale-toggle");
    expect(toggle).toHaveTextContent("EN");
    expect(screen.getByTestId("admin-nav-dashboard")).toHaveTextContent("Dashboard");
    expect(await screen.findByTestId("dashboard-card-posts")).toHaveTextContent("Published news");

    fireEvent.click(toggle);

    await waitFor(() => {
      expect(screen.getByTestId("admin-locale-toggle")).toHaveTextContent("ID");
    });
    expect(screen.getByTestId("admin-nav-dashboard")).toHaveTextContent("Dasbor");
    expect(screen.getByTestId("admin-nav-registrations")).toHaveTextContent("Pendaftaran");
    expect(screen.getByTestId("dashboard-card-posts")).toHaveTextContent("Berita terbit");

    // Sidebar search matches Indonesian navigation labels
    const menuSearch = screen.getByTestId("admin-nav-search");
    fireEvent.change(menuSearch, { target: { value: "Pendaftaran" } });
    expect(screen.getByTestId("admin-nav-registrations")).toBeInTheDocument();
  });
});
