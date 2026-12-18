import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import AdminLogin, { AdminEmailConfirm } from "@/pages/admin/AdminLogin";
import AdminLayout from "@/pages/admin/AdminLayout";
import type { AuthUser } from "@/lib/types/types";
import { renderWithProviders } from "./test-utils";

const { apiGetMock, apiPostMock, useMeMock } = vi.hoisted(() => ({
  apiGetMock: vi.fn(),
  apiPostMock: vi.fn(),
  useMeMock: vi.fn(),
}));

vi.mock("@/lib/api/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/api")>("@/lib/api/api");
  return {
    ...actual,
    apiGet: apiGetMock,
    apiPost: apiPostMock,
  };
});

vi.mock("@/lib/api/hooks", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/hooks")>("@/lib/api/hooks");
  return {
    ...actual,
    useMe: useMeMock,
  };
});

describe("Login self-service recovery, username support, and 2026 divisional RBAC", () => {
  beforeEach(() => {
    apiGetMock.mockReset();
    apiPostMock.mockReset();
    apiGetMock.mockResolvedValue({ enabled: false, allowed_domains: [], auth_base: "" });
    useMeMock.mockReturnValue({
      data: {
        id: "u1",
        name: "External Assistant",
        email: "ext@example.com",
        role: "editor",
        divisions: ["external"],
        active: true,
        totp_enabled: false,
        must_change_password: true,
      } satisfies AuthUser,
      isLoading: false,
      isError: false,
    });
  });

  it("allows non-email superadmin username 'admin' without browser email-input rejection", async () => {
    apiPostMock.mockResolvedValueOnce({
      id: "sa",
      name: "Admin",
      email: "admin",
      role: "super_admin",
      divisions: [],
      active: true,
      totp_enabled: false,
      must_change_password: false,
    });

    renderWithProviders(<AdminLogin />, { route: "/admin/login" });

    const identifierInput = screen.getByTestId("login-email-input");
    expect(identifierInput).toHaveAttribute("type", "text");
    expect(identifierInput).toHaveAttribute("autocomplete", "username");

    fireEvent.change(identifierInput, { target: { value: "admin" } });
    fireEvent.change(screen.getByTestId("login-password-input"), { target: { value: "secret123" } });
    fireEvent.click(screen.getByTestId("login-submit-button"));

    await waitFor(() =>
      expect(apiPostMock).toHaveBeenCalledWith("/auth/login", {
        email: "admin",
        password: "secret123",
        code: null,
      })
    );
  });

  it("renders all three self-service credential recovery tabs from the login page", async () => {
    apiPostMock.mockResolvedValue({ ok: true });

    renderWithProviders(<AdminLogin />, { route: "/admin/login" });

    fireEvent.click(screen.getByText(/Forgot password or change credentials/i));
    expect(screen.getByTestId("recovery-tabs-container")).toBeInTheDocument();
    expect(screen.getByTestId("recovery-tab-reset")).toBeInTheDocument();
    expect(screen.getByTestId("recovery-tab-password")).toBeInTheDocument();
    expect(screen.getByTestId("recovery-tab-email")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("recovery-tab-password"));
    fireEvent.change(screen.getByLabelText(/Current email or username/i), { target: { value: "admin" } });
    fireEvent.change(screen.getByLabelText(/^Current password$/i), { target: { value: "1234" } });
    fireEvent.change(screen.getByLabelText(/^New password$/i), { target: { value: "BetterPassword99!" } });
    fireEvent.change(screen.getByLabelText(/Repeat password/i), { target: { value: "BetterPassword99!" } });

    // Switching tabs clears stale field values from uncontrolled inputs
    fireEvent.click(screen.getByTestId("recovery-tab-email"));
    expect(screen.getByLabelText(/Current email or username/i)).toHaveValue("");
    fireEvent.click(screen.getByTestId("recovery-tab-password"));
    fireEvent.change(screen.getByLabelText(/Current email or username/i), { target: { value: "admin" } });
    fireEvent.change(screen.getByLabelText(/^Current password$/i), { target: { value: "1234" } });
    fireEvent.change(screen.getByLabelText(/^New password$/i), { target: { value: "BetterPassword99!" } });
    fireEvent.change(screen.getByLabelText(/Repeat password/i), { target: { value: "BetterPassword99!" } });
    fireEvent.click(screen.getByTestId("recovery-submit"));

    await waitFor(() =>
      expect(apiPostMock).toHaveBeenCalledWith("/auth/self-service/change-password", {
        email: "admin",
        current_password: "1234",
        password: "BetterPassword99!",
      })
    );
  });

  it("confirms email changes only upon explicit user click", async () => {
    apiPostMock.mockResolvedValueOnce({ ok: true, email: "new@example.com" });

    renderWithProviders(
      <Routes>
        <Route path="/admin/confirm-email" element={<AdminEmailConfirm />} />
      </Routes>,
      { route: "/admin/confirm-email?token=verify-token-123456" }
    );

    expect(apiPostMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("email-confirm-submit"));

    await waitFor(() =>
      expect(apiPostMock).toHaveBeenCalledWith("/auth/email-change/confirm", { token: "verify-token-123456" })
    );
  });

  it("scopes AdminLayout navigation per 2026 division and alerts on default password", () => {
    renderWithProviders(
      <Routes>
        <Route path="/admin/*" element={<AdminLayout />}>
          <Route index element={<div>Dashboard</div>} />
        </Route>
      </Routes>,
      { route: "/admin" }
    );

    expect(screen.getByTestId("admin-first-login-banner")).toBeInTheDocument();
    // External sees Members, Partners, Media library, Lab photos, Contact inbox, Colours & theme, Site settings
    expect(screen.getByTestId("admin-nav-members")).toBeInTheDocument();
    expect(screen.getByTestId("admin-nav-lab-photos")).toBeInTheDocument();
    expect(screen.getByTestId("admin-nav-contact-inbox")).toBeInTheDocument();
    // External must NOT see Academic/Research/Social/Internal scoped items or Pages
    expect(screen.queryByTestId("admin-nav-pages")).not.toBeInTheDocument();
    expect(screen.queryByTestId("admin-nav-news")).not.toBeInTheDocument();
    expect(screen.queryByTestId("admin-nav-training")).not.toBeInTheDocument();
    expect(screen.queryByTestId("admin-nav-activities")).not.toBeInTheDocument();
  });
});
