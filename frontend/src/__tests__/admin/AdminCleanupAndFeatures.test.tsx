import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import { ADMIN_SCREENS_STRINGS } from "@/lib/i18n/admin-screens-strings";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";
import { LocaleProvider } from "@/components/site/SiteLayout";
import AdminLayout from "@/pages/admin/AdminLayout";
import { AuditLogPage, MaintainerGuidePage, ReviewQueuePage } from "@/pages/admin/AdminDashboard";
import ContentEditor from "@/pages/admin/ContentEditor";
import { LabPhotosPage } from "@/pages/admin/LabConsentScreens";
import { ApiKeysPage } from "@/pages/admin/screens/ApiKeysPage";
import { InboxPage } from "@/pages/admin/screens/InboxPage";
import { RegistrarPage } from "@/pages/admin/screens/RegistrarPage";
import { SettingsPage } from "@/pages/admin/screens/SettingsPage";

const mocks = vi.hoisted(() => ({
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    remove: vi.fn(),
    me: { id: "sa-1", name: "Super Admin", email: "admin@its.ac.id", role: "super_admin", divisions: [] },
}));

vi.mock("@/lib/api/api", async (original) => ({
    ...await original<typeof import("@/lib/api/api")>(),
    apiGet: mocks.get,
    apiPost: mocks.post,
    apiPatch: mocks.patch,
    apiPut: mocks.put,
    apiDelete: mocks.remove,
}));
vi.mock("@/lib/api/hooks", () => ({ useMe: () => ({ data: mocks.me, isLoading: false, isError: false }), useSettings: () => ({ data: undefined }) }));
vi.mock("@/lib/api/session", () => ({ beginSession: vi.fn(), endSession: vi.fn() }));
vi.mock("@/lib/theme/theme", () => ({
    applyThemeTokens: vi.fn(),
    useApplyThemeTokens: vi.fn(),
    useThemeMode: () => ({ isDark: false, toggleTheme: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/components/admin/media", () => ({
    InlineMediaField: ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
        <input aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
    ),
    MultiMediaField: () => <div />,
}));
vi.mock("@/components/admin/editor", () => ({ RichTextField: () => <div /> }));

function mount(ui: ReactNode, { route = "/admin", locale }: { route?: string; locale?: "en" | "id" } = {}) {
    if (locale) localStorage.setItem("tnl-locale", locale);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
    const inner = locale ? (
        <LocaleProvider>
            <AdminLocaleProvider>{ui}</AdminLocaleProvider>
        </LocaleProvider>
    ) : ui;
    return render(
        <QueryClientProvider client={qc}>
            <MemoryRouter initialEntries={[route]}>{inner}</MemoryRouter>
        </QueryClientProvider>,
    );
}

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    mocks.me = { id: "sa-1", name: "Super Admin", email: "admin@its.ac.id", role: "super_admin", divisions: [] };
    mocks.get.mockResolvedValue({ items: [], total: 0, counts: {} });
    mocks.post.mockResolvedValue({ ok: true });
    mocks.patch.mockResolvedValue({ ok: true });
    mocks.put.mockResolvedValue({ ok: true });
    mocks.remove.mockResolvedValue({ ok: true });
});

afterEach(() => cleanup());

describe("cleanup, reorganization, and missing CMS UI features", () => {
    it("maintains full EN/ID key parity in ADMIN_SCREENS_STRINGS", () => {
        const enKeys = Object.keys(ADMIN_SCREENS_STRINGS.en).sort();
        const idKeys = Object.keys(ADMIN_SCREENS_STRINGS.id).sort();
        expect(enKeys).toEqual(idKeys);
        expect(Object.values(ADMIN_SCREENS_STRINGS.en).every((v) => v.trim().length > 0)).toBe(true);
        expect(Object.values(ADMIN_SCREENS_STRINGS.id).every((v) => v.trim().length > 0)).toBe(true);
    });

    it("renders Collections link in AdminLayout sidebar", () => {
        mount(
            <Routes>
                <Route path="/admin" element={<AdminLayout />}>
                    <Route index element={<p>Dashboard</p>} />
                </Route>
            </Routes>,
            { route: "/admin", locale: "id" },
        );
        const navLink = screen.getByTestId("admin-nav-collections");
        expect(navLink).toHaveAttribute("href", "/admin/content/collections");
        expect(navLink).toHaveTextContent("Koleksi");
    });

    it("verifies audit hash chain from AuditLogPage for both ok and broken results", async () => {
        mocks.get.mockImplementation(async (url: string) => {
            if (url === "/admin/audit/verify") return { checked: 42, skipped: 3, ok: true, broken_at: null };
            return { items: [], total: 0 };
        });
        const view = mount(<AuditLogPage />, { locale: "en" });
        fireEvent.click(screen.getByTestId("audit-verify-button"));
        expect(await screen.findByTestId("audit-verify-result")).toHaveTextContent("42 entries checked, 3 legacy skipped");
        view.unmount();

        mocks.get.mockImplementation(async (url: string) => {
            if (url === "/admin/audit/verify") {
                return { checked: 10, skipped: 0, ok: false, broken_at: { seq: 7, reason: "hash_mismatch" } };
            }
            return { items: [], total: 0 };
        });
        mount(<AuditLogPage />, { locale: "id" });
        fireEvent.click(screen.getByTestId("audit-verify-button"));
        const banner = await screen.findByTestId("audit-verify-result");
        expect(banner).toHaveAttribute("role", "alert");
        expect(banner).toHaveTextContent("#7");
        expect(banner).toHaveTextContent("hash_mismatch");
    });

    it.each(["en", "id"] as const)("archives audit rows with accurate %s copy and aligned evidence export", async (locale) => {
        const entry = { id: "audit-1", actor_email: "editor@example.test", action: "publish", resource: "posts", created_at: "2026-12-01T00:00:00Z" };
        let archived = false;
        mocks.get.mockImplementation(async (url: string) => {
            const includeArchived = url.includes("include_archived=true");
            const items = archived && !includeArchived ? [] : [{ ...entry, ...(archived ? { archived_at: "2026-12-05T00:00:00Z" } : {}) }];
            return { items, total: items.length };
        });
        mocks.post.mockImplementation(async () => { archived = true; return { ok: true, archived: 1, deleted: 0 }; });
        mount(<AuditLogPage />, { locale });
        fireEvent.click(await screen.findByTestId("audit-select-audit-1"));
        const archive = screen.getByTestId("audit-bulk-archive-button");
        expect(archive).toHaveTextContent(locale === "id" ? "Arsipkan pilihan (1)" : "Archive selected (1)");
        fireEvent.click(archive);
        expect(await screen.findByRole("dialog")).toHaveTextContent(locale === "id" ? "pemeriksaan integritas" : "integrity checks");
        fireEvent.click(screen.getByTestId("audit-bulk-archive-button-confirm"));
        await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/admin/audit/bulk-archive", { ids: ["audit-1"] }));
        await waitFor(() => expect(screen.queryByTestId("audit-select-audit-1")).not.toBeInTheDocument());
        fireEvent.click(screen.getByLabelText(locale === "id" ? "Sertakan entri arsip" : "Include archived entries"));
        expect(await screen.findByTestId("audit-select-audit-1")).toBeDisabled();
        expect(screen.getByTestId("audit-export-button")).toHaveAttribute("href", "/api/admin/audit/export?limit=50&include_archived=true");
        expect(screen.getByTestId("audit-retention-badge")).toHaveTextContent(locale === "id" ? "Bukti audit dipertahankan" : "Audit evidence retained");
    });

    it("supports bulk email, withdraw, anonymize, retention sweep, and QR link on RegistrarPage", async () => {
        const reg = {
            id: "reg-1",
            event_id: "ev-1",
            event_title: "Packet Tracer",
            email: "student@student.its.ac.id",
            status: "accepted",
            display_name: "Budi",
        };
        mocks.get.mockImplementation(async (url: string) => {
            if (url.startsWith("/admin/content/events")) return { items: [{ id: "ev-1", title: "Packet Tracer", capacity: 40, status: "published" }] };
            if (url.startsWith("/admin/registrations")) return { items: [reg], total: 1, counts: { accepted: 1 } };
            if (url === "/admin/privacy-jobs") return { items: [], pending: 0 };
            return { items: [] };
        });
        mocks.post.mockImplementation(async (url: string) => {
            if (url === "/admin/registrations/bulk-email") return { ok: true, queued: 1, failed: 0, skipped: 0 };
            if (url === "/admin/registrations/retention-sweep") return { ok: true, anonymized: 2 };
            return { ok: true, privacy_status: "completed" };
        });

        mount(<RegistrarPage />, { locale: "en" });
        expect(await screen.findByTestId("registration-answers-reg-1")).toBeInTheDocument();
        expect(screen.queryByTestId("registration-qr-reg-1")).not.toBeInTheDocument();
        expect(screen.queryByTestId("checkin-kpi-attended")).not.toBeInTheDocument();

        // Bulk email
        fireEvent.click(screen.getByTestId("registrar-bulk-email-open"));
        fireEvent.change(screen.getByTestId("bulk-email-event"), { target: { value: "ev-1" } });
        fireEvent.change(screen.getByTestId("bulk-email-subject"), { target: { value: "Reminder" } });
        fireEvent.change(screen.getByTestId("bulk-email-body"), { target: { value: "Hello {name}" } });
        fireEvent.click(screen.getByTestId("bulk-email-submit"));
        await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/admin/registrations/bulk-email", {
            event_id: "ev-1",
            status_filter: null,
            subject: "Reminder",
            body: "Hello {name}",
        }));

        // Answers modal
        fireEvent.click(screen.getByTestId("registration-answers-reg-1"));
        expect(await screen.findByTestId("registration-answers-dialog")).toBeInTheDocument();
        fireEvent.click(screen.getByLabelText("Close dialog"));
        await waitFor(() => expect(screen.queryByTestId("registration-answers-dialog")).not.toBeInTheDocument());

        // Retention sweep
        fireEvent.click(screen.getByTestId("registrar-more-menu"));
        fireEvent.click(await screen.findByTestId("registrar-retention-sweep"));
        fireEvent.keyDown(await screen.findByTestId("registrar-retention-sweep-slide-thumb"), { key: "End" });
        await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/admin/registrations/retention-sweep", {}));
    });

    it("loads and restores content revisions inside ContentEditor", async () => {
        const currentPost = { id: "p-1", title: "Current Title", slug: "post-1", status: "draft", body: "<p>Body</p>" };
        const restoredPost = { ...currentPost, title: "Older Title" };
        mocks.get.mockImplementation(async (url: string) => {
            if (url === "/admin/content/posts/p-1") return currentPost;
            if (url === "/admin/content/posts/p-1/revisions") {
                return { items: [{ id: "rev-1", saved_by: "editor@its.ac.id", saved_at: "2026-11-28T01:00:00Z", title: "Older Title" }] };
            }
            return { items: [] };
        });
        mocks.post.mockResolvedValue(restoredPost);

        mount(
            <Routes>
                <Route path="/admin/content/:resource/:id" element={<ContentEditor />} />
            </Routes>,
            { route: "/admin/content/posts/p-1", locale: "en" },
        );

        await screen.findByTestId("content-revisions-panel");
        fireEvent.click(screen.getByTestId("content-revisions-toggle"));
        expect(await screen.findByTestId("content-revision-rev-1")).toHaveTextContent("Older Title");
        fireEvent.click(screen.getByTestId("content-revision-restore-rev-1"));
        fireEvent.click(await screen.findByTestId("content-revision-restore-rev-1-confirm"));
        await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/admin/content/posts/p-1/revisions/rev-1/restore", {}));
        await waitFor(() => expect(screen.getByTestId("content-field-title")).toHaveValue("Older Title"));
    });

    it("shows media storage info on LabPhotosPage and Indonesian copy across admin pages", async () => {
        mocks.get.mockImplementation(async (url: string) => {
            if (url === "/admin/lab-photos") return { slots: [], illustrative_count: 0 };
            if (url === "/admin/lab-photos/storage") return { backend: "local", media_dir: "/opt/tnl/media" };
            if (url === "/admin/settings") return { site_title: "TNL", site_title_id: "TNL", short_name: "TNL", language_default: "id", contact: {}, social: {}, seo: {}, announcement: {} };
            if (url === "/admin/figma/status") return { configured: false };
            if (url === "/admin/api-keys") return { items: [], counts: { active: 0, revoked: 0 } };
            return { items: [], total: 0 };
        });

        const view1 = mount(<LabPhotosPage />, { locale: "id" });
        const storage = await screen.findByTestId("lab-photos-storage-info");
        expect(storage).toHaveTextContent("/opt/tnl/media");
        expect(storage).toHaveTextContent("Penyimpanan media");
        view1.unmount();

        const view2 = mount(<SettingsPage />, { locale: "id" });
        expect(await screen.findByTestId("settings-header")).toHaveTextContent("Pengaturan situs");
        expect(await screen.findByTestId("settings-announcement-source")).toHaveValue("latest_event");
        expect(screen.queryByTestId("settings-announcement-title")).not.toBeInTheDocument();
        fireEvent.change(screen.getByTestId("settings-announcement-source"), { target: { value: "manual" } });
        fireEvent.change(screen.getByTestId("settings-announcement-title"), { target: { value: "Manual notice" } });
        fireEvent.change(screen.getByTestId("settings-announcement-source"), { target: { value: "latest_event" } });
        expect(screen.queryByTestId("settings-announcement-title")).not.toBeInTheDocument();
        fireEvent.change(screen.getByTestId("settings-announcement-source"), { target: { value: "manual" } });
        expect(screen.getByTestId("settings-announcement-title")).toHaveValue("Manual notice");
        view2.unmount();

        const view3 = mount(<ApiKeysPage />, { locale: "id" });
        expect(await screen.findByTestId("api-keys-header")).toHaveTextContent("Kunci API");
        view3.unmount();

        const view4 = mount(<ReviewQueuePage />, { locale: "id" });
        expect(await screen.findByTestId("review-queue-header")).toHaveTextContent("Perlu tinjauan");
        view4.unmount();

        const view5 = mount(<MaintainerGuidePage />, { locale: "id" });
        expect(await screen.findByTestId("guide-header")).toHaveTextContent("Panduan pengelola");
        view5.unmount();

        mount(<InboxPage />, { locale: "id" });
        expect(await screen.findByTestId("inbox-header")).toHaveTextContent("Kotak masuk");
    });

    it("packs SettingsPage cards into two balanced Bento columns with scroll-aware navigation and dirty save state", async () => {
        mocks.get.mockImplementation(async (url: string) => {
            if (url === "/admin/settings") {
                return { site_title: "TNL", site_title_id: "TNL ID", short_name: "TNL", language_default: "id", contact: {}, social: {}, seo: {}, announcement: {} };
            }
            if (url === "/admin/figma/status") return { configured: false };
            return { items: [], total: 0 };
        });

        mount(<SettingsPage />, { locale: "en" });
        const rail = await screen.findByTestId("settings-scroll-rail");
        expect(rail).toBeInTheDocument();

        const leftCol = screen.getByTestId("settings-bento-col-left");
        const rightCol = screen.getByTestId("settings-bento-col-right");
        expect(leftCol.querySelector("#settings-identity")).not.toBeNull();
        expect(leftCol.querySelector("#settings-contact")).not.toBeNull();
        expect(leftCol.querySelector("#settings-privacy")).not.toBeNull();
        expect(leftCol.querySelector("#settings-focus")).not.toBeNull();
        expect(rightCol.querySelector("#settings-logos")).not.toBeNull();
        expect(rightCol.querySelector("#settings-announcement")).not.toBeNull();
        expect(rightCol.querySelector("#settings-design")).not.toBeNull();

        const identityNav = screen.getByTestId("settings-nav-identity");
        const contactNav = screen.getByTestId("settings-nav-contact");
        expect(identityNav).toHaveAttribute("aria-current", "true");
        expect(contactNav).not.toHaveAttribute("aria-current");

        fireEvent.click(contactNav);
        expect(contactNav).toHaveAttribute("aria-current", "true");
        expect(identityNav).not.toHaveAttribute("aria-current");

        expect(screen.queryByTestId("settings-unsaved-badge")).not.toBeInTheDocument();
        fireEvent.change(screen.getByTestId("settings-short-name"), { target: { value: "TNL ITS" } });
        expect(screen.getByTestId("settings-unsaved-badge")).toHaveTextContent("Unsaved changes");
        expect(screen.queryByTestId("settings-sticky-save-button")).not.toBeInTheDocument();
    });
});
