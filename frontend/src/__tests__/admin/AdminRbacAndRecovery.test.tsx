import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import AdminLogin, { AdminEmailConfirm, AdminPasswordReset } from "@/pages/admin/AdminLogin";
import { AccountSecurity } from "@/components/admin/AccountSecurity";
import AdminLayout from "@/pages/admin/AdminLayout";
import { ApiError } from "@/lib/api/api";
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
    expect(identifierInput).toHaveAttribute("autocomplete", "username webauthn");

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

  it("toggles password visibility across confirm-reset and self-service recovery tabs", () => {
    renderWithProviders(
      <Routes>
        <Route path="/admin/reset-password" element={<AdminPasswordReset />} />
      </Routes>,
      { route: "/admin/reset-password?token=reset-token-123" }
    );

    const newPw = screen.getByLabelText(/^New password$/i);
    const repeatPw = screen.getByLabelText(/Repeat password/i);
    const newToggle = screen.getByTestId("reset-password-toggle");
    const repeatToggle = screen.getByTestId("reset-confirm-toggle");

    expect(newPw).toHaveAttribute("type", "password");
    expect(repeatPw).toHaveAttribute("type", "password");
    expect(newToggle).toHaveAttribute("aria-pressed", "false");
    expect(newToggle).toHaveAttribute("aria-label", "Show password");

    fireEvent.click(newToggle);
    expect(newPw).toHaveAttribute("type", "text");
    expect(newToggle).toHaveAttribute("aria-pressed", "true");
    expect(newToggle).toHaveAttribute("aria-label", "Hide password");
    expect(repeatPw).toHaveAttribute("type", "password");

    fireEvent.click(repeatToggle);
    expect(repeatPw).toHaveAttribute("type", "text");
    expect(repeatToggle).toHaveAttribute("aria-pressed", "true");

    renderWithProviders(<AdminLogin />, { route: "/admin/login" });
    fireEvent.click(screen.getByText(/Forgot password or change credentials/i));

    fireEvent.click(screen.getByTestId("recovery-tab-password"));
    const curToggle = screen.getByTestId("recovery-current-password-toggle");
    const recNewToggle = screen.getByTestId("recovery-new-password-toggle");
    const recConfToggle = screen.getByTestId("recovery-confirm-password-toggle");

    fireEvent.click(curToggle);
    fireEvent.click(recNewToggle);
    fireEvent.click(recConfToggle);
    expect(screen.getByLabelText(/^Current password$/i)).toHaveAttribute("type", "text");
    expect(screen.getByLabelText(/^New password$/i, { selector: "#self-pw-new" })).toHaveAttribute("type", "text");
    expect(screen.getByLabelText(/Repeat password/i, { selector: "#self-pw-confirm" })).toHaveAttribute("type", "text");

    fireEvent.click(screen.getByTestId("recovery-tab-email"));
    const emailPw = screen.getByLabelText(/^Current password$/i);
    const emailToggle = screen.getByTestId("recovery-email-password-toggle");
    expect(emailPw).toHaveAttribute("type", "password");
    fireEvent.click(emailToggle);
    expect(emailPw).toHaveAttribute("type", "text");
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

  it("validates confirm password on blur, shows emerald CTA after reset, and switches login/recovery UX affordances", async () => {
    apiPostMock.mockResolvedValue({ ok: true });

    renderWithProviders(
      <Routes>
        <Route path="/admin/reset-password" element={<AdminPasswordReset />} />
      </Routes>,
      { route: "/admin/reset-password?token=reset-token-123" }
    );

    const newPw = screen.getByLabelText(/^New password$/i);
    const repeatPw = screen.getByLabelText(/Repeat password/i);
    fireEvent.change(newPw, { target: { value: "StrongPass99!" } });
    fireEvent.change(repeatPw, { target: { value: "WrongPass99!" } });
    fireEvent.blur(repeatPw);

    expect(screen.getByRole("alert")).toHaveTextContent("The two passwords do not match.");
    expect(repeatPw).toHaveAttribute("aria-invalid", "true");

    fireEvent.change(repeatPw, { target: { value: "StrongPass99!" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(repeatPw).not.toHaveAttribute("aria-invalid");

    fireEvent.submit(screen.getByRole("form", { name: /Account recovery/i }));
    const successCard = await screen.findByTestId("recovery-success-card");
    expect(successCard).toBeInTheDocument();
    expect(screen.getByTestId("recovery-continue-signin")).toHaveAttribute("href", "/admin/login");
  });

  it("provides AccountSecurity password eye toggles and repeat-password validation", () => {
    renderWithProviders(<AccountSecurity />, { route: "/admin/account" });

    expect(screen.getByTestId("security-password-toggle")).toHaveAttribute("aria-pressed", "false");
    const curToggle = screen.getByTestId("account-current-password-toggle");
    const newToggle = screen.getByTestId("account-new-password-toggle");
    const confToggle = screen.getByTestId("account-confirm-password-toggle");
    const emailToggle = screen.getByTestId("account-email-password-toggle");

    fireEvent.click(curToggle);
    fireEvent.click(newToggle);
    fireEvent.click(confToggle);
    fireEvent.click(emailToggle);

    expect(document.getElementById("change-current-password")).toHaveAttribute("type", "text");
    expect(document.getElementById("change-new-password")).toHaveAttribute("type", "text");
    expect(document.getElementById("change-confirm-password")).toHaveAttribute("type", "text");
    expect(document.getElementById("email-change-password")).toHaveAttribute("type", "text");

    const nextPw = document.getElementById("change-new-password") as HTMLInputElement;
    const confPw = document.getElementById("change-confirm-password") as HTMLInputElement;
    fireEvent.change(nextPw, { target: { value: "UpdatedPass99!" } });
    fireEvent.change(confPw, { target: { value: "DifferentPass99!" } });
    fireEvent.blur(confPw);
    expect(screen.getByRole("alert")).toHaveTextContent("The two passwords do not match.");
  });

  it("supports Caps Lock warning, inline error clearing, 429 cooldown, Google 2FA cancel, and safe navigation links", async () => {
    apiPostMock.mockRejectedValueOnce(new ApiError(429, { detail: "Too many sign-in attempts.", retry_after: 12 }));

    renderWithProviders(<AdminLogin />, { route: "/admin/login" });

    expect(screen.getByTestId("login-back-to-site")).toHaveAttribute("href", "/");
    expect(screen.getByTestId("login-footer-links")).toHaveTextContent("Privacy");
    expect(screen.getByTestId("login-footer-links")).toHaveTextContent("Need help?");

    const email = screen.getByTestId("login-email-input");
    const password = screen.getByTestId("login-password-input");

    fireEvent.keyDown(password, { key: "A", modifierCapsLock: true });
    expect(screen.getByTestId("login-caps-lock-warning")).toBeInTheDocument();
    fireEvent.blur(password);
    expect(screen.queryByTestId("login-caps-lock-warning")).not.toBeInTheDocument();

    fireEvent.change(email, { target: { value: "admin" } });
    fireEvent.change(password, { target: { value: "wrong" } });
    fireEvent.click(screen.getByTestId("login-submit-button"));

    expect(await screen.findByTestId("login-rate-limit-notice")).toHaveTextContent("Try again in 12s.");
    expect(screen.getByTestId("login-submit-button")).toBeDisabled();
    expect(password).toHaveAttribute("aria-invalid", "true");

    fireEvent.change(password, { target: { value: "retry" } });
    expect(screen.getByTestId("login-error")).toBeEmptyDOMElement();
    expect(password).not.toHaveAttribute("aria-invalid");

    renderWithProviders(<AdminLogin />, { route: "/admin/login?google=two-factor" });
    expect(screen.getByTestId("login-google-cancel")).toHaveAttribute("href", "/admin/login");
  });
});
