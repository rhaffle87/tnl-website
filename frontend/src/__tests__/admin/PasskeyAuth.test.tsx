import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import AdminLogin from "@/pages/admin/AdminLogin";
import { AccountSecurity } from "@/components/admin/AccountSecurity";
import { ApiError } from "@/lib/api/api";
import { isValidBase64Url } from "@/lib/auth/passkeys";
import { renderWithProviders } from "./test-utils";

const apiGetMock = vi.fn();
const apiPostMock = vi.fn();
const apiPutMock = vi.fn();
const apiDeleteMock = vi.fn();
const beginSessionMock = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/api/api", async () => {
    const actual = await vi.importActual<typeof import("@/lib/api/api")>("@/lib/api/api");
    return {
        ...actual,
        apiGet: (...args: unknown[]) => apiGetMock(...args),
        apiPost: (...args: unknown[]) => apiPostMock(...args),
        apiPut: (...args: unknown[]) => apiPutMock(...args),
        apiDelete: (...args: unknown[]) => apiDeleteMock(...args),
    };
});

vi.mock("@/lib/api/session", () => ({
    beginSession: () => beginSessionMock(),
    endSession: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/api/hooks", async () => {
    const actual = await vi.importActual<typeof import("@/lib/api/hooks")>("@/lib/api/hooks");
    return {
        ...actual,
        useMe: () => ({
            data: { id: "u1", name: "Rafli Alif", email: "rafli@its.ac.id", role: "super_admin", totp_enabled: false },
        }),
    };
});

describe("Passkey (WebAuthn) helpers and UI", () => {
    const originalPK = (window as unknown as { PublicKeyCredential?: unknown }).PublicKeyCredential;
    const originalCreds = navigator.credentials;

    beforeEach(() => {
        vi.clearAllMocks();
        apiGetMock.mockImplementation((url: string) => {
            if (url === "/auth/google/config") return Promise.resolve({ enabled: false, auth_base: "", allowed_domains: [] });
            if (url === "/auth/passkeys/config") return Promise.resolve({ enabled: true, rp_id: "labtnl.site", rp_name: "TNL Studio" });
            if (url === "/auth/passkeys") {
                return Promise.resolve({
                    rp_id: "labtnl.site",
                    user_id: "dXNlci1oYW5kbGUtMTIzNDU",
                    credentials: [
                        {
                            id: "Y3JlZC1hbGljZS0wMDE",
                            name: "MacBook Touch ID",
                            device_type: "multiDevice",
                            backed_up: true,
                            aaguid: "00000000-0000-0000-0000-000000000000",
                            transports: ["internal"],
                            registered_at: 1766000000000,
                            last_used_at: 1766086400000,
                        },
                    ],
                });
            }
            return Promise.resolve({});
        });
    });

    afterEach(() => {
        Object.defineProperty(window, "PublicKeyCredential", { value: originalPK, configurable: true, writable: true });
        Object.defineProperty(navigator, "credentials", { value: originalCreds, configurable: true, writable: true });
    });

    it("validates strict unpadded Base64URL identifiers", () => {
        expect(isValidBase64Url("Y3JlZC1hbGljZS0wMDE")).toBe(true);
        expect(isValidBase64Url("passkey-1")).toBe(false);
        expect(isValidBase64Url("a")).toBe(false);
        expect(isValidBase64Url("abc=")).toBe(false);
        expect(isValidBase64Url("cred:01")).toBe(false);
        expect(isValidBase64Url("")).toBe(false);
    });

    it("shows passkey login button and triggers signalUnknownCredential on 404", async () => {
        const signalUnknownCredential = vi.fn().mockResolvedValue(undefined);
        const getCred = vi.fn().mockResolvedValue({
            id: "dW5rbm93bi1jcmVkLTAx",
            rawId: new Uint8Array([1, 2, 3]).buffer,
            type: "public-key",
            toJSON: () => ({ id: "dW5rbm93bi1jcmVkLTAx", rawId: "AQID", type: "public-key", response: {} }),
        });

        Object.defineProperty(window, "PublicKeyCredential", {
            configurable: true,
            writable: true,
            value: {
                getClientCapabilities: vi.fn().mockResolvedValue({ passkeyPlatformAuthenticator: true, conditionalGet: false }),
                parseRequestOptionsFromJSON: (raw: Record<string, unknown>) => ({ ...raw, challenge: new Uint8Array([1, 2, 3]) }),
                signalUnknownCredential,
            },
        });
        Object.defineProperty(navigator, "credentials", {
            configurable: true,
            writable: true,
            value: { get: getCred, create: vi.fn() },
        });

        apiPostMock.mockImplementation((url: string) => {
            if (url === "/auth/passkeys/login/options") {
                return Promise.resolve({ rpId: "labtnl.site", challenge: "AQID", allowCredentials: [] });
            }
            if (url === "/auth/passkeys/login/verify") {
                return Promise.reject(new ApiError(404, { detail: "Unknown passkey" }));
            }
            return Promise.resolve({});
        });

        renderWithProviders(<AdminLogin />, { route: "/admin/login" });
        const btn = await screen.findByTestId("login-passkey-button");
        expect(screen.getByTestId("login-email-input")).toHaveAttribute("autocomplete", "username webauthn");

        fireEvent.click(btn);
        await waitFor(() => expect(getCred).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(signalUnknownCredential).toHaveBeenCalledWith({
            rpId: "labtnl.site",
            credentialId: "dW5rbm93bi1jcmVkLTAx",
        }));
        expect(await screen.findByTestId("login-error")).toHaveTextContent(/not recognized/i);
    });

    it("lists passkeys, syncs Signal API, renames, and shows unsupported state cleanly", async () => {
        const signalAllAcceptedCredentials = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(window, "PublicKeyCredential", {
            configurable: true,
            writable: true,
            value: {
                getClientCapabilities: vi.fn().mockResolvedValue({ passkeyPlatformAuthenticator: true, conditionalGet: true }),
                signalAllAcceptedCredentials,
            },
        });
        Object.defineProperty(navigator, "credentials", {
            configurable: true,
            writable: true,
            value: { get: vi.fn(), create: vi.fn() },
        });
        apiPutMock.mockResolvedValue({ id: "Y3JlZC1hbGljZS0wMDE", name: "Work Laptop" });

        const { unmount } = renderWithProviders(<AccountSecurity />, { route: "/admin/account" });
        expect(await screen.findByText("MacBook Touch ID")).toBeInTheDocument();
        await waitFor(() => expect(signalAllAcceptedCredentials).toHaveBeenCalledWith({
            rpId: "labtnl.site",
            userId: "dXNlci1oYW5kbGUtMTIzNDU",
            allAcceptedCredentialIds: ["Y3JlZC1hbGljZS0wMDE"],
        }));

        fireEvent.click(screen.getByTestId("passkey-rename-Y3JlZC1hbGljZS0wMDE"));
        const input = screen.getByLabelText("Passkey name");
        fireEvent.change(input, { target: { value: "Work Laptop" } });
        fireEvent.click(screen.getByRole("button", { name: "Save name" }));
        await waitFor(() => expect(apiPutMock).toHaveBeenCalledWith("/auth/passkeys/Y3JlZC1hbGljZS0wMDE", { name: "Work Laptop" }));
        unmount();

        // Unsupported browser shows fallback message and hides Add button
        Object.defineProperty(window, "PublicKeyCredential", { value: undefined, configurable: true, writable: true });
        renderWithProviders(<AccountSecurity />, { route: "/admin/account" });
        expect(await screen.findByTestId("account-passkey-unsupported")).toBeInTheDocument();
        expect(screen.queryByTestId("account-passkey-add")).not.toBeInTheDocument();
    });
});
