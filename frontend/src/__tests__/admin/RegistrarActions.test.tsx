import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";
import { ADMIN_REGISTRAR_CONTROL_STRINGS } from "@/lib/i18n/admin-registrar-controls-strings";
import { LocaleContext, STRINGS, type Locale } from "@/lib/i18n/i18n";
import { RegistrarPage } from "@/pages/admin/screens/RegistrarPage";
import type { Registration } from "@/lib/types/types";

const mocks = vi.hoisted(() => ({
    get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn(),
    success: vi.fn(), error: vi.fn(),
    role: "registrar",
    flags: { doorCheckIn: false, certificates: false },
}));

vi.mock("@/lib/api/api", async (original) => ({
    ...await original<typeof import("@/lib/api/api")>(),
    apiGet: mocks.get, apiPost: mocks.post, apiPatch: mocks.patch, apiDelete: mocks.remove,
}));
vi.mock("@/lib/api/hooks", () => ({ useMe: () => ({ data: { id: "user-1", role: mocks.role } }) }));
vi.mock("@/lib/utils/features", () => ({ FEATURES: mocks.flags }));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }));

const registration: Registration = {
    id: "reg-1", event_id: "event-1", event_title: "Open House", email: "student@its.ac.id",
    display_name: "Budi", nim: "5024211001", status: "accepted", data: {}, consent: true,
    notes: "", created_at: "2026-11-30T08:00:00Z", certificate_code: "CERT-123",
};
let registrations: Registration[];
let counts: Record<string, number>;
const clients: QueryClient[] = [];

function mount(locale: Locale = "en", initialRoute = "/admin/registrations") {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
    clients.push(client);
    const invalidate = vi.spyOn(client, "invalidateQueries");
    render(<QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[initialRoute]}>
            <LocaleContext value={{ locale, setLocale: vi.fn(), t: (key) => STRINGS[locale][key] }}>
                <AdminLocaleProvider><RegistrarPage /></AdminLocaleProvider>
            </LocaleContext>
        </MemoryRouter>
    </QueryClientProvider>);
    return { user: userEvent.setup(), invalidate };
}

async function openMenu(user: ReturnType<typeof userEvent.setup>, testId: string) {
    await user.click(await screen.findByTestId(testId));
    return screen.findByTestId(`${testId}-menu`);
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.role = "registrar";
    mocks.flags.doorCheckIn = false;
    mocks.flags.certificates = false;
    registrations = [{ ...registration }];
    counts = { accepted: 1, attended: 0, rejected: 0 };
    mocks.get.mockImplementation(async (url: string) => {
        if (url.startsWith("/admin/content/events")) return { items: [
            { id: "event-1", title: "Open House", capacity: 40, status: "published" },
            { id: "event-draft", title: "Draft", capacity: 100, status: "draft" },
        ] };
        if (url.startsWith("/admin/registrations")) return { items: registrations, total: registrations.length, counts };
        if (url === "/admin/privacy-jobs") return { items: [{ id: "job/1", delete: false, status: "pending", attempts: 1 }], pending: 1 };
        return { items: [] };
    });
    mocks.post.mockResolvedValue({ ok: true, privacy_status: "pending", anonymized: 2, issued: 1, queued: 1, skipped: 0, failed: 0 });
    mocks.patch.mockResolvedValue(registration);
    mocks.remove.mockResolvedValue({ ok: true });
});

afterEach(() => {
    cleanup();
    clients.splice(0).forEach((client) => client.clear());
});

describe("registrar grouped controls", () => {
    it("bounds the nested attachment preview and returns focus to the answers dialog", async () => {
        registrations = [{ ...registration, data: { f_proof: { url: "/api/media-files/registrations/proof.png", name: "proof.png" } } }];
        const { user } = mount();
        await user.click(await screen.findByTestId("registration-answers-reg-1"));
        const answers = await screen.findByTestId("registration-answers-dialog");
        const trigger = within(answers).getByRole("button", { name: "proof.png" });
        await user.click(trigger);
        const preview = await screen.findByTestId("registration-attachment-preview");
        expect(preview).toHaveClass("max-h-[85dvh]", "overflow-y-auto");
        expect(preview).toHaveAccessibleDescription("proof.png");
        await user.keyboard("{Escape}");
        await waitFor(() => expect(screen.queryByTestId("registration-attachment-preview")).not.toBeInTheDocument());
        expect(answers).toBeInTheDocument();
        expect(trigger).toHaveFocus();
        expect(mocks.patch).not.toHaveBeenCalled();
        expect(mocks.remove).not.toHaveBeenCalled();
    });

    it("keeps the new controls translated with complete EN/ID key parity", async () => {
        expect(Object.keys(ADMIN_REGISTRAR_CONTROL_STRINGS.en).sort()).toEqual(Object.keys(ADMIN_REGISTRAR_CONTROL_STRINGS.id).sort());
        for (const strings of Object.values(ADMIN_REGISTRAR_CONTROL_STRINGS)) expect(Object.values(strings).every((value) => value.trim())).toBe(true);
        const { user } = mount("id");
        expect(screen.getByTestId("registrations-export-menu")).toHaveAccessibleName("Ekspor");
        expect(screen.getByTestId("registrar-more-menu")).toHaveAccessibleName("Lainnya");
        await openMenu(user, "registration-actions-reg-1");
        await user.click(screen.getByTestId("registration-rejected-reg-1"));
        expect(await screen.findByRole("dialog")).toHaveTextContent("Tolak pendaftaran student@its.ac.id");
        expect(screen.getByTestId("registration-rejected-reg-1-cancel")).toHaveTextContent("Batal");
        expect(mocks.patch).not.toHaveBeenCalled();
    });

    it("limits the header to three equal-height controls and puts live updates on a separate line", async () => {
        mocks.flags.certificates = true;
        const { user } = mount();
        await screen.findByTestId("registration-row-reg-1");
        const header = screen.getByTestId("registrar-header-actions");
        expect(within(header).getAllByRole("button")).toHaveLength(3);
        for (const button of within(header).getAllByRole("button")) expect(button).toHaveClass("h-11");
        expect(header).not.toContainElement(screen.getByTestId("registrations-live-badge"));
        expect(header).not.toContainElement(screen.getByTestId("registrations-last-updated"));
        expect(screen.getByTestId("registrations-live-status")).toContainElement(screen.getByTestId("registrations-last-updated"));
        expect(screen.getByTestId("registrations-last-updated")).toHaveTextContent("Updated");
        expect(screen.queryByTestId("issue-certificates-btn")).not.toBeInTheDocument();
        expect(screen.queryByTestId("registrar-retention-sweep")).not.toBeInTheDocument();
        await user.click(screen.getByTestId("registrations-live-toggle"));
        expect(screen.getByTestId("registrations-live-badge")).toHaveTextContent("Live paused");
        expect(screen.getByTestId("registrations-live-toggle")).toHaveAttribute("aria-pressed", "false");
        await user.click(screen.getByTestId("registrations-live-toggle"));
        expect(screen.getByTestId("registrations-live-badge")).toHaveTextContent("Live · 15s");
    });

    it.each([
        ["", "", ""], ["event-1", "", "?event_id=event-1"],
        ["", "accepted", "?status=accepted"], ["event-1", "attended", "?event_id=event-1&status=attended"],
    ])("preserves native export links for event=%s status=%s", async (event, status, query) => {
        const { user } = mount();
        await screen.findByTestId("registration-row-reg-1");
        if (event) fireEvent.change(screen.getByTestId("registrations-event-filter"), { target: { value: event } });
        if (status) await user.click(screen.getByTestId(`registrations-seg-${status}`));
        const menu = await openMenu(user, "registrations-export-menu");
        expect(within(menu).getAllByRole("menuitem")).toHaveLength(2);
        expect(screen.getByTestId("registrations-export-excel-button")).toHaveAttribute("href", `/api/admin/registrations/export-excel${query}`);
        expect(screen.getByTestId("registrations-export-button")).toHaveAttribute("href", `/api/admin/registrations/export${query}`);
        // Export responses supply their filenames; QR and certificate links carry download attributes.
        expect(screen.getByTestId("registrations-export-button")).not.toHaveAttribute("download");
        expect(screen.getByTestId("registrations-export-excel-button")).not.toHaveAttribute("download");
        expect(mocks.post).not.toHaveBeenCalled();
    });

    it.each([false, true])("keeps only Answers plus overflow visible, with status and download actions in the menu (mobile=%s)", async (mobile) => {
        mocks.flags.doorCheckIn = true;
        mocks.flags.certificates = true;
        const { user } = mount();
        const suffix = `${mobile ? "-mobile" : ""}-reg-1`;
        const row = await screen.findByTestId(`${mobile ? "registration-mobile-card" : "registration-row"}-reg-1`);
        expect(within(row).getAllByRole("button")).toHaveLength(2);
        expect(screen.getByTestId(`registration-answers${suffix}`)).toBeInTheDocument();
        expect(screen.queryByTestId(`registration-qr${suffix}`)).not.toBeInTheDocument();
        expect(screen.queryByTestId(`registration-delete${suffix}`)).not.toBeInTheDocument();
        const menu = await openMenu(user, `registration-actions${suffix}`);
        expect(within(menu).getAllByRole("menuitem")).toHaveLength(4);
        expect(within(menu).getAllByRole("separator")).toHaveLength(2);
        expect(screen.queryByTestId(`registration-withdraw${suffix}`)).not.toBeInTheDocument();
        expect(screen.queryByTestId(`registration-anonymize${suffix}`)).not.toBeInTheDocument();
        expect(screen.getByTestId(`download-cert${suffix}`)).toHaveAttribute("href", "/api/certificates/CERT-123/pdf");
        expect(screen.getByTestId(`download-cert${suffix}`)).toHaveAttribute("download", "");
        expect(screen.getByTestId(`registration-${mobile ? "checkin" : "attended"}-reg-1`)).toBeInTheDocument();
        expect(mocks.patch).not.toHaveBeenCalled();
        expect(mocks.post).not.toHaveBeenCalled();
        expect(mocks.remove).not.toHaveBeenCalled();
    });

    it.each([0, 3])("uses equal columns for rendered KPI and omits check-in cards with rejected=%s", async (rejected) => {
        counts = { accepted: 1, attended: 0, rejected };
        mount();
        await screen.findByTestId("registration-row-reg-1");
        const strip = screen.getByTestId("checkin-kpi-strip");
        expect(strip.children).toHaveLength(rejected ? 2 : 1);
        expect(screen.getByTestId("checkin-kpi-registered")).toHaveTextContent("1 / 40");
        expect(screen.queryByTestId("checkin-kpi-attended")).not.toBeInTheDocument();
        expect(screen.queryByTestId("checkin-kpi-pending")).not.toBeInTheDocument();
        if (rejected) expect(screen.getByTestId("checkin-kpi-rejected")).toHaveTextContent(String(rejected));
        else expect(strip).not.toHaveClass("sm:grid-cols-2");
    });

    it("keeps certificate issuance inside More and requires an event without adding a fourth control", async () => {
        mocks.flags.certificates = true;
        const { user } = mount();
        let menu = await openMenu(user, "registrar-more-menu");
        expect(screen.getByTestId("issue-certificates-btn")).toHaveAttribute("aria-disabled", "true");
        expect(screen.getByTestId("issue-certificates-btn")).toHaveTextContent("Select an event");
        expect(within(menu).getAllByRole("separator")).toHaveLength(1);
        await user.keyboard("{Escape}");
        fireEvent.change(screen.getByTestId("registrations-event-filter"), { target: { value: "event-1" } });
        menu = await openMenu(user, "registrar-more-menu");
        await user.click(within(menu).getByTestId("issue-certificates-btn"));
        await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/admin/registrations/issue-certificates", { event_id: "event-1" }));
        expect(within(screen.getByTestId("registrar-header-actions")).getAllByRole("button")).toHaveLength(3);
    });
});

describe("registrar confirmed operations", () => {
    const cases = [
        { action: "delete", api: "remove", path: "/admin/registrations/reg-1" },
        { action: "rejected", api: "patch", path: "/admin/registrations/reg-1", body: { status: "rejected" } },
    ] as const;

    for (const mobile of [false, true]) {
        it.each(cases)(`confirms $action and blocks repeat submissions (mobile=${mobile})`, async ({ action, api, path, ...rest }) => {
            let resolve!: (value: unknown) => void;
            mocks[api].mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
            const { user, invalidate } = mount();
            const suffix = `${mobile ? "-mobile" : ""}-reg-1`;
            const id = action === "rejected" ? `registration-${mobile ? "reject" : "rejected"}-reg-1` : `registration-${action}${suffix}`;
            await openMenu(user, `registration-actions${suffix}`);
            await user.click(screen.getByTestId(id));
            expect(await screen.findByRole("dialog")).toHaveTextContent(registration.email);
            expect(mocks[api]).not.toHaveBeenCalled();
            await user.click(screen.getByTestId(`${id}-cancel`));
            await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
            expect(mocks[api]).not.toHaveBeenCalled();
            await openMenu(user, `registration-actions${suffix}`);
            await user.click(screen.getByTestId(id));
            const thumb = await screen.findByTestId(`${id}-slide-thumb`);
            fireEvent.keyDown(thumb, { key: "End" });
            fireEvent.keyDown(thumb, { key: "End" });
            await waitFor(() => expect(mocks[api]).toHaveBeenCalledTimes(1));
            if ("body" in rest) expect(mocks[api]).toHaveBeenCalledWith(path, rest.body);
            else expect(mocks[api]).toHaveBeenCalledWith(path);
            expect(screen.getByTestId(`${id}-slide-thumb`)).toBeDisabled();
            expect(screen.getByTestId(`${id}-cancel`)).toBeDisabled();
            await user.keyboard("{Escape}");
            expect(screen.getByRole("dialog")).toBeInTheDocument();
            await act(async () => resolve({ ok: true, privacy_status: "pending" }));
            await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
            expect(invalidate).toHaveBeenCalledWith({ queryKey: ["admin", "registrations"] });
            expect(invalidate).toHaveBeenCalledWith({ queryKey: ["admin", "dashboard"] });
            expect(invalidate).toHaveBeenCalledWith({ queryKey: ["admin", "privacy-jobs"] });
        });
    }

    it("confirms retention cleanup from More before issuing its unchanged request", async () => {
        const { user } = mount();
        await openMenu(user, "registrar-more-menu");
        await user.click(screen.getByTestId("registrar-retention-sweep"));
        expect(await screen.findByRole("dialog")).toBeInTheDocument();
        expect(mocks.post).not.toHaveBeenCalled();
        await user.click(screen.getByTestId("registrar-retention-sweep-cancel"));
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
        await openMenu(user, "registrar-more-menu");
        await user.click(screen.getByTestId("registrar-retention-sweep"));
        fireEvent.keyDown(await screen.findByTestId("registrar-retention-sweep-slide-thumb"), { key: "End" });
        await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/admin/registrations/retention-sweep", {}));
    });

    it("keeps a failed confirmation available for retry and reports the mutation error", async () => {
        mocks.remove.mockRejectedValueOnce(new Error("Offline"));
        const { user } = mount();
        await openMenu(user, "registration-actions-reg-1");
        await user.click(screen.getByTestId("registration-delete-reg-1"));
        fireEvent.keyDown(await screen.findByTestId("registration-delete-reg-1-slide-thumb"), { key: "End" });
        expect(await screen.findByRole("alert")).toHaveTextContent("The action could not be completed");
        expect(mocks.error).toHaveBeenCalled();
        fireEvent.keyDown(await screen.findByTestId("registration-delete-reg-1-slide-thumb"), { key: "End" });
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
        expect(mocks.remove).toHaveBeenCalledTimes(2);
    });
});

describe("registrar permissions and existing flows", () => {
    it.each(["super_admin", "admin", "registrar", "editor"])("preserves the existing action gates for %s", async (role) => {
        mocks.role = role;
        mocks.flags.doorCheckIn = true;
        mocks.flags.certificates = true;
        const { user } = mount();
        await screen.findByTestId("registration-row-reg-1");
        const canManage = role === "super_admin" || role === "registrar";
        expect(Boolean(screen.queryByTestId("registrar-bulk-email-open"))).toBe(canManage);
        expect(Boolean(screen.queryByTestId("checkin-code-input"))).toBe(canManage);
        expect(screen.queryByTestId("registration-qr-reg-1")).not.toBeInTheDocument();
        await openMenu(user, "registration-actions-reg-1");
        expect(Boolean(screen.queryByTestId("registration-delete-reg-1"))).toBe(canManage);
        expect(screen.queryByTestId("registration-withdraw-reg-1")).not.toBeInTheDocument();
        expect(screen.queryByTestId("registration-anonymize-reg-1")).not.toBeInTheDocument();
        expect(Boolean(screen.queryByTestId("registration-rejected-reg-1"))).toBe(canManage);
        expect(Boolean(screen.queryByTestId("registration-attended-reg-1"))).toBe(canManage);
        expect(screen.getByTestId("download-cert-reg-1")).toBeInTheDocument();
        await user.keyboard("{Escape}");
        if (canManage) {
            await openMenu(user, "registrar-more-menu");
            expect(screen.getByTestId("registrar-retention-sweep")).toBeInTheDocument();
            expect(screen.getByTestId("issue-certificates-btn")).toBeInTheDocument();
        } else {
            expect(screen.queryByTestId("registrar-more-menu")).not.toBeInTheDocument();
        }
    });

    it.each([false, true])("preserves anonymized and rejected entry restrictions (mobile=%s)", async (mobile) => {
        registrations = [{ ...registration, id: "anon", anonymized: true }, { ...registration, id: "rejected", status: "rejected" }];
        const { user } = mount();
        await screen.findByTestId("registration-row-anon");
        const suffix = mobile ? "-mobile" : "";
        expect(screen.queryByTestId(`registration-qr${suffix}-anon`)).not.toBeInTheDocument();
        for (const id of ["anon", "rejected"]) {
            await openMenu(user, `registration-actions${suffix}-${id}`);
            expect(screen.queryByTestId(`registration-withdraw${suffix}-${id}`)).not.toBeInTheDocument();
            expect(screen.getByTestId(`registration-delete${suffix}-${id}`)).toBeInTheDocument();
            expect(screen.queryByTestId(`registration-anonymize${suffix}-${id}`)).not.toBeInTheDocument();
            await user.keyboard("{Escape}");
        }
    });

    it("hides the offline check-in and certificate controls while retaining registration management", async () => {
        const { user } = mount();
        await openMenu(user, "registration-actions-reg-1");
        expect(screen.queryByTestId("registration-attended-reg-1")).not.toBeInTheDocument();
        expect(screen.queryByTestId("download-cert-reg-1")).not.toBeInTheDocument();
        expect(screen.queryByTestId("checkin-code-input")).not.toBeInTheDocument();
        expect(screen.queryByRole("columnheader", { name: "Certificate" })).not.toBeInTheDocument();
        expect(screen.getByTestId("registration-rejected-reg-1")).toBeInTheDocument();
        await user.keyboard("{Escape}");
        await openMenu(user, "registrar-more-menu");
        expect(screen.queryByTestId("issue-certificates-btn")).not.toBeInTheDocument();
        expect(screen.getByTestId("registrar-retention-sweep")).toBeInTheDocument();
    });

    it.each([false, true])("keeps attendance payloads unchanged (mobile=%s)", async (mobile) => {
        mocks.flags.doorCheckIn = true;
        const { user } = mount();
        await openMenu(user, `registration-actions${mobile ? "-mobile" : ""}-reg-1`);
        await user.click(screen.getByTestId(`registration-${mobile ? "checkin" : "attended"}-reg-1`));
        await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith("/admin/registrations/reg-1", { status: "attended" }));
    });

    it("keeps check-in code and bulk email payloads unchanged", async () => {
        mocks.flags.doorCheckIn = true;
        mocks.post.mockImplementation(async (url: string) => url.endsWith("/checkin")
            ? { name: "Budi", nim: "5024211001", time: "09:00", message: "Checked in" }
            : { ok: true, queued: 1, skipped: 0, failed: 0 });
        const { user } = mount();
        await screen.findByTestId("registration-row-reg-1");
        fireEvent.change(screen.getByTestId("checkin-code-input"), { target: { value: "CODE-123" } });
        await user.click(screen.getByTestId("checkin-submit-button"));
        expect(await screen.findByTestId("checkin-result-banner")).toHaveTextContent("Budi · NRP 5024211001 · 09:00");
        expect(mocks.post).toHaveBeenCalledWith("/admin/registrations/checkin", { code: "CODE-123" });
        fireEvent.change(screen.getByTestId("registrations-event-filter"), { target: { value: "event-1" } });
        await user.click(screen.getByTestId("registrar-bulk-email-open"));
        expect(screen.getByTestId("bulk-email-submit")).toBeDisabled();
        fireEvent.change(screen.getByTestId("bulk-email-status"), { target: { value: "accepted" } });
        fireEvent.change(screen.getByTestId("bulk-email-subject"), { target: { value: "Reminder" } });
        fireEvent.change(screen.getByTestId("bulk-email-body"), { target: { value: "Hello {name}" } });
        await user.click(screen.getByTestId("bulk-email-submit"));
        await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/admin/registrations/bulk-email", {
            event_id: "event-1", status_filter: "accepted", subject: "Reminder", body: "Hello {name}",
        }));
        expect(await screen.findByTestId("bulk-email-result")).toHaveTextContent("1");
    });

    it("keeps privacy jobs lazy and retryable alongside registration actions", async () => {
        const { user } = mount();
        await screen.findByTestId("registration-row-reg-1");
        expect(mocks.get).not.toHaveBeenCalledWith("/admin/privacy-jobs");
        await user.click(screen.getByRole("button", { name: "Privacy cleanup" }));
        await user.click(await screen.findByRole("button", { name: "Retry cleanup" }));
        await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/admin/privacy-jobs/job%2F1/retry", {}));
    });

    it("restores event and status filters from URL params and displays active export scope", async () => {
        const { user } = mount("en", "/admin/registrations?event_id=event-1&status=accepted");
        await screen.findByTestId("registration-row-reg-1");
        expect(screen.getByTestId("registrations-event-filter")).toHaveValue("event-1");
        expect(screen.getByTestId("registrations-seg-accepted")).toHaveAttribute("aria-pressed", "true");
        await openMenu(user, "registrations-export-menu");
        const excelBtn = screen.getByTestId("registrations-export-excel-button");
        expect(excelBtn).toHaveAttribute("href", "/api/admin/registrations/export-excel?event_id=event-1&status=accepted");
        expect(excelBtn).toHaveTextContent("Open House · accepted (1)");
    });
});
