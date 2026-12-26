import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiKeysPage } from "@/pages/admin/screens/ApiKeysPage";
import { UsersPage } from "@/pages/admin/screens/UsersPage";
import { PrivacyJobs } from "@/components/admin/PrivacyJobs";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";
import { LocaleContext, STRINGS } from "@/lib/i18n/i18n";
import { ADMIN_OPERATIONS_CONTROLS_STRINGS } from "@/lib/i18n/admin-operations-controls-strings";

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    remove: vi.fn(),
    me: { id: "operator", role: "registrar" } as { id: string; role: string } | undefined,
}));

vi.mock("@/lib/api/api", async (original) => ({
    ...await original<typeof import("@/lib/api/api")>(),
    apiGet: mocks.get,
    apiPost: mocks.post,
    apiPatch: mocks.patch,
    apiDelete: mocks.remove,
}));
vi.mock("@/lib/api/hooks", () => ({ useMe: () => ({ data: mocks.me }) }));

const activeKey = { id: "key-active", name: "Deploy bot", prefix: "tnl_live", scopes: ["read", "write"], calls: 3, active: true };
const revokedKey = { id: "key-revoked", name: "Old bot", prefix: "tnl_old", scopes: ["read"], calls: 9, active: false };
const pendingUser = { id: "pending", name: "Pending member", email: "pending@example.com", role: "contributor", active: true, divisions: ["Academic"], invite_pending: true };

function mount(element: React.ReactElement, locale: "en" | "id" = "en") {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <LocaleContext.Provider value={{ locale, setLocale: vi.fn(), t: (key) => STRINGS[locale][key] }}>
                <AdminLocaleProvider>
                    <MemoryRouter>{element}</MemoryRouter>
                </AdminLocaleProvider>
            </LocaleContext.Provider>
        </QueryClientProvider>,
    );
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.me = { id: "operator", role: "registrar" };
    mocks.get.mockImplementation(async (url: string) => {
        if (url.startsWith("/admin/api-keys")) return { items: [activeKey, revokedKey], counts: { active: 1, revoked: 1 } };
        if (url === "/admin/users") return { items: [pendingUser] };
        if (url === "/admin/privacy-jobs") return { items: [{ id: "cleanup-1", delete: true, status: "pending", attempts: 1 }], pending: 1 };
        return {};
    });
    mocks.post.mockResolvedValue({ ok: true, privacy_status: "pending" });
    mocks.patch.mockResolvedValue({ ...pendingUser });
    mocks.remove.mockResolvedValue({ ok: true });
});

afterEach(cleanup);

describe("operational action safety", () => {
    it("keeps API-key revoke and purge behind overflow confirmation with exact URLs", async () => {
        const user = userEvent.setup();
        mount(<ApiKeysPage />);
        await screen.findByTestId("api-key-row-key-active");

        expect(screen.queryByTestId("api-key-revoke-key-active")).not.toBeInTheDocument();
        await user.click(screen.getByTestId("api-key-actions-key-active"));
        await user.click(await screen.findByTestId("api-key-revoke-key-active"));
        expect(mocks.remove).not.toHaveBeenCalled();
        fireEvent.keyDown(await screen.findByTestId("api-key-revoke-key-active-slide-thumb"), { key: "End" });
        await waitFor(() => expect(mocks.remove).toHaveBeenCalledExactlyOnceWith("/admin/api-keys/key-active"));

        await user.click(screen.getByTestId("api-key-actions-key-revoked"));
        await user.click(await screen.findByTestId("api-key-purge-key-revoked"));
        expect(mocks.remove).toHaveBeenCalledTimes(1);
        fireEvent.keyDown(await screen.findByTestId("api-key-purge-key-revoked-slide-thumb"), { key: "End" });
        await waitFor(() => expect(mocks.remove).toHaveBeenLastCalledWith("/admin/api-keys/key-revoked/purge"));
    });

    it("keeps user status and invitation actions in one menu while preserving patch/delete payloads", async () => {
        const user = userEvent.setup();
        mount(<UsersPage />);
        const row = await screen.findByTestId("user-row-pending");

        expect(screen.queryByTestId("invite-revoke-pending")).not.toBeInTheDocument();
        await user.click(screen.getByTestId("users-actions-pending"));
        await user.click(await screen.findByTestId("user-toggle-pending"));
        await user.click(screen.getByTestId("confirm-accept"));
        await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith("/admin/users/pending", { active: false }));

        await user.click(screen.getByTestId("users-actions-pending"));
        await user.click(await screen.findByTestId("invite-revoke-pending"));
        expect(mocks.remove).not.toHaveBeenCalled();
        fireEvent.keyDown(await screen.findByTestId("invite-revoke-pending-slide-thumb"), { key: "End" });
        await waitFor(() => expect(mocks.remove).toHaveBeenCalledExactlyOnceWith("/admin/users/pending/invite"));
        expect(row).toBeInTheDocument();
    });

    it("does not render privacy cleanup or call its API for a read-only role", () => {
        mocks.me = { id: "viewer", role: "viewer" };
        const { container } = mount(<PrivacyJobs />);
        expect(container).toBeEmptyDOMElement();
        expect(mocks.get).not.toHaveBeenCalled();
        expect(mocks.post).not.toHaveBeenCalled();
    });
});

describe("operational control strings", () => {
    it("ships distinct English and Indonesian labels for safety-critical controls", () => {
        expect(ADMIN_OPERATIONS_CONTROLS_STRINGS.en.adminOperationsActions).toBe("Actions");
        expect(ADMIN_OPERATIONS_CONTROLS_STRINGS.id.adminOperationsActions).toBe("Tindakan");
        expect(ADMIN_OPERATIONS_CONTROLS_STRINGS.en.adminOperationsDeleteMediaQuestion).not.toBe(ADMIN_OPERATIONS_CONTROLS_STRINGS.id.adminOperationsDeleteMediaQuestion);
        expect(ADMIN_OPERATIONS_CONTROLS_STRINGS.en.adminOperationsInviteRevokeQuestion).not.toBe(ADMIN_OPERATIONS_CONTROLS_STRINGS.id.adminOperationsInviteRevokeQuestion);
    });
});
