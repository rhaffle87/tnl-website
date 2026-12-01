import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ContentEditor from "@/pages/admin/ContentEditor";
import { RESOURCE_SPECS, toForm, type Row } from "@/pages/admin/ContentManager";
import { ApiError } from "@/lib/api/api";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";
import { LocaleContext, STRINGS, type Locale } from "@/lib/i18n/i18n";

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));

vi.mock("@/lib/api/api", async (original) => ({
    ...await original<typeof import("@/lib/api/api")>(),
    apiGet: mocks.get,
    apiPost: mocks.post,
    apiPatch: mocks.patch,
}));
vi.mock("@/components/admin/media", () => ({
    InlineMediaField: ({ label, value, onChange, testId }: { label: string; value: string; onChange: (value: string) => void; testId?: string }) => (
        <input aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} data-testid={testId} />
    ),
    MultiMediaField: () => null,
}));
vi.mock("@/components/admin/editor", () => ({
    RichTextField: ({ id, value, onChange, testId }: { id: string; value: string; onChange: (value: string) => void; testId?: string }) => (
        <textarea id={id} value={value} onChange={(event) => onChange(event.target.value)} data-testid={testId} />
    ),
}));

const draftKey = "tnl-draft:posts:post-1";
const clients: QueryClient[] = [];
let serverRow: Row;

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<T>((onResolve, onReject) => { resolve = onResolve; reject = onReject; });
    return { promise, resolve, reject };
}

function deferPatch() {
    const request = deferred<Row>();
    // Refetches must observe the acknowledged row, including publication metadata.
    mocks.patch.mockImplementationOnce(async () => {
        serverRow = await request.promise;
        return serverRow;
    });
    return request;
}

async function mountEditor({ resource = "posts", isNew = false, locale = "en" }: { resource?: string; isNew?: boolean; locale?: Locale } = {}) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
    clients.push(client);
    const view = render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[`/admin/content/${resource}/${isNew ? "new" : serverRow.id}`]}>
                <LocaleContext.Provider value={{ locale, setLocale: vi.fn(), t: (key) => STRINGS[locale][key] }}>
                    <AdminLocaleProvider>
                        <Routes>
                            <Route path="/admin/content/:resource/new" element={<ContentEditor />} />
                            <Route path="/admin/content/:resource/:id" element={<ContentEditor />} />
                        </Routes>
                    </AdminLocaleProvider>
                </LocaleContext.Provider>
            </MemoryRouter>
        </QueryClientProvider>,
    );
    const titleKey = RESOURCE_SPECS[resource].titleField;
    await waitFor(() => expect(client.getQueryData(["auth", "me"])).toMatchObject({ role: "editor" }));
    await waitFor(() => expect(screen.getByTestId(`content-field-${titleKey}`)).toHaveValue(isNew ? "" : String(serverRow[titleKey])));
    if (isNew) await waitFor(() => expect(screen.getByTestId("content-field-status")).toHaveValue("draft"));
    return { ...view, client };
}

function changeField(key: string, value: string) {
    fireEvent.change(screen.getByTestId(`content-field-${key}`), { target: { value } });
}

function editorAction(id: string) {
    const menu = screen.getByTestId("content-editor-more-actions");
    if (menu.getAttribute("aria-expanded") !== "true") fireEvent.click(menu);
    return screen.getByTestId(id);
}

function storeRecovery(fields: Record<string, unknown>) {
    localStorage.setItem(draftKey, JSON.stringify({
        timestamp: "2026-11-30T07:00:00Z",
        form: { ...toForm(serverRow, RESOURCE_SPECS.posts), ...fields },
    }));
}

async function advanceAutosave(milliseconds = 5000) {
    await act(async () => { await vi.advanceTimersByTimeAsync(milliseconds); });
}

beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    serverRow = {
        id: "post-1", title: "Server title", title_id: "Judul server", slug: "server-title",
        body: "<p>Server body</p>", body_id: "<p>Isi server</p>",
        status: "published", live_status: "published", has_draft: false, issues: [],
    };
    mocks.get.mockImplementation(async (path: string) => {
        if (path === "/auth/me") return { id: "editor-1", name: "Editor", email: "editor@example.com", role: "editor" };
        if (path === `/admin/content/posts/${serverRow.id}` || path === `/admin/content/members/${serverRow.id}`) return serverRow;
        throw new Error(`Unexpected GET ${path}`);
    });
    mocks.patch.mockImplementation(async (_path: string, payload: Record<string, unknown>) => {
        const { save_as_draft, ...fields } = payload;
        serverRow = { ...serverRow, ...fields, ...(save_as_draft ? { has_draft: true } : {}) };
        return serverRow;
    });
    mocks.post.mockRejectedValue(new Error("Unexpected create request"));
});

afterEach(() => {
    cleanup();
    for (const client of clients.splice(0)) client.clear();
    if (vi.isFakeTimers()) vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
});

describe("ContentEditor server and browser save states", () => {
    it("keeps acknowledged live_status separate from unsaved publishing fields and a persistent save status", async () => {
        serverRow = { ...serverRow, status: "published", live_status: "draft" };
        await mountEditor();
        const status = screen.getByTestId("content-save-status");
        expect(status.tagName).toBe("P");
        expect(status).toHaveAttribute("role", "status");
        expect(status).toHaveAttribute("aria-atomic", "true");
        expect(status).toHaveAttribute("aria-busy", "false");
        expect(status).toHaveTextContent("Current content is saved on the server.");
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Draft$/);
        expect(screen.getByTestId("content-publication-summary")).toHaveTextContent("This item is not published.");

        changeField("status", "draft");
        changeField("title", "Unsaved title");
        expect(screen.getByTestId("content-save-status")).toBe(status);
        expect(status).toHaveTextContent("Changes are not saved to the server.");
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Draft$/);
        changeField("status", "published");
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Draft$/);
        expect(mocks.patch).not.toHaveBeenCalled();
        expect(mocks.post).not.toHaveBeenCalled();
    });

    it("distinguishes a saved server draft from live content and acknowledges an explicit draft save", async () => {
        serverRow = { ...serverRow, status: "draft", live_status: "published", has_draft: true };
        const request = deferPatch();
        const { client } = await mountEditor();
        const summary = screen.getByTestId("content-publication-summary");
        expect(screen.getByTestId("content-field-status")).toHaveValue("draft");
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Published$/);
        expect(summary).toHaveTextContent("A draft is saved on the server. The live version has not changed.");
        changeField("title", "Saved draft title");
        expect(editorAction("content-publish-saved-button")).toHaveAttribute("aria-disabled", "true");
        fireEvent.click(screen.getByTestId("content-save-button"));
        await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith("/admin/content/posts/post-1", expect.objectContaining({ title: "Saved draft title", status: "draft", save_as_draft: true })));
        await act(async () => { request.resolve({ ...serverRow, title: "Saved draft title" }); });
        await waitFor(() => expect(screen.getByTestId("content-save-status")).toHaveTextContent("Current content is saved on the server."));
        expect(client.getQueryData(["admin", "content", "posts", "post-1"])).toMatchObject({ title: "Saved draft title", live_status: "published", has_draft: true });
        expect(screen.queryByTestId("content-dirty-badge")).not.toBeInTheDocument();
        expect(editorAction("content-publish-saved-button")).toBeEnabled();
        expect(summary).toHaveTextContent("The live version has not changed.");
    });

    it("uses legacy string publication metadata until the server acknowledges a change", async () => {
        delete serverRow.live_status;
        await mountEditor();
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Published$/);
        expect(screen.getByTestId("content-publication-summary")).toHaveTextContent("The published version is live.");
        changeField("status", "draft");
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Published$/);
        expect(screen.getByTestId("content-publication-summary")).toHaveTextContent("The published version is live.");
        expect(screen.getByTestId("content-save-status")).toHaveTextContent("Changes are not saved to the server.");
        expect(mocks.patch).not.toHaveBeenCalled();
    });

    it("uses legacy boolean published metadata independently of a member's business status", async () => {
        serverRow = { id: "member-1", name: "Saved member", role: "lecturer", status: "active", published: true };
        await mountEditor({ resource: "members" });
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Published$/);
        fireEvent.click(screen.getByTestId("content-field-published"));
        expect(screen.getByTestId("content-field-published")).toHaveAttribute("aria-checked", "false");
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Published$/);
        expect(screen.getByTestId("content-publication-summary")).toHaveTextContent("The published version is live.");
        expect(screen.getByTestId("content-save-status")).toHaveTextContent("Changes are not saved to the server.");
        expect(mocks.patch).not.toHaveBeenCalled();
    });

    it("keeps a new item's badge neutral while create follows the chosen publication value", async () => {
        const request = deferred<Row>();
        mocks.post.mockImplementationOnce(async () => { serverRow = await request.promise; return serverRow; });
        await mountEditor({ isNew: true });
        const status = screen.getByTestId("content-save-status");
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Not saved$/);
        expect(status).toHaveTextContent("This item has not been saved to the server.");
        changeField("title", "New published item");
        changeField("status", "published");
        expect(screen.getByTestId("content-save-button")).toHaveTextContent("Create & Publish");
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Not saved$/);
        expect(status).toHaveTextContent("Changes are not saved to the server.");
        fireEvent.click(screen.getByTestId("content-save-button"));
        await waitFor(() => expect(mocks.post).toHaveBeenCalledWith("/admin/content/posts", expect.objectContaining({ title: "New published item", status: "published" })));
        expect(mocks.post.mock.lastCall?.[1]).not.toHaveProperty("save_as_draft");
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Not saved$/);
        expect(status).toHaveAttribute("aria-busy", "true");
        await act(async () => { request.resolve({ ...serverRow, id: "created-1", title: "New published item" }); });
        await waitFor(() => expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Published$/));
        expect(screen.getByTestId("content-field-title")).toHaveValue("New published item");
        expect(mocks.patch).not.toHaveBeenCalled();
    });

    it("translates a new item's unsaved feedback and create action into Indonesian", async () => {
        await mountEditor({ isNew: true, locale: "id" });
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Belum disimpan$/);
        expect(screen.getByTestId("content-save-status")).toHaveTextContent("Item ini belum disimpan ke server.");
        expect(screen.getByTestId("content-publication-summary")).toHaveTextContent("Item ini belum diterbitkan.");
        expect(screen.getByTestId("content-save-button")).toHaveTextContent(/Buat.*draf/i);
        changeField("title", "Judul baru");
        changeField("status", "published");
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Belum disimpan$/);
        expect(screen.getByTestId("content-save-status")).toHaveTextContent("Perubahan belum tersimpan ke server.");
        expect(screen.getByTestId("content-save-button")).toHaveTextContent(/Buat.*terbit/i);
        expect(mocks.post).not.toHaveBeenCalled();
    });

    it("writes only a browser copy after 5000ms and immediately withdraws the claim after another edit", async () => {
        await mountEditor();
        vi.useFakeTimers();
        changeField("title", "First edit");
        await advanceAutosave(4999);
        expect(localStorage.getItem(draftKey)).toBeNull();
        expect(screen.queryByTestId("content-autosave-indicator")).not.toBeInTheDocument();
        changeField("title", "Second edit");
        await advanceAutosave(4999);
        expect(localStorage.getItem(draftKey)).toBeNull();
        await advanceAutosave(1);
        expect(JSON.parse(localStorage.getItem(draftKey)!).form.title).toBe("Second edit");
        const copy = screen.getByTestId("content-autosave-indicator");
        expect(copy).toHaveTextContent("Recovery copy saved in this browser. These changes are not saved to the server.");
        expect(copy.closest('[role="status"], [aria-live]')).toBeNull();
        expect(copy).not.toHaveClass("hidden");
        expect(screen.getByTestId("content-save-status")).toHaveTextContent("Changes are not saved to the server.");

        changeField("title", "Third edit");
        expect(screen.queryByTestId("content-autosave-indicator")).not.toBeInTheDocument();
        expect(JSON.parse(localStorage.getItem(draftKey)!).form.title).toBe("Second edit");
        await advanceAutosave(4999);
        expect(screen.queryByTestId("content-autosave-indicator")).not.toBeInTheDocument();
        await advanceAutosave(1);
        expect(screen.getByTestId("content-autosave-indicator")).toHaveTextContent("Recovery copy saved in this browser.");
        expect(JSON.parse(localStorage.getItem(draftKey)!).form.title).toBe("Third edit");
        expect(mocks.patch).not.toHaveBeenCalled();
        expect(mocks.post).not.toHaveBeenCalled();
    });

    it("reports a failed browser write without presenting the older recovery copy as current", async () => {
        await mountEditor();
        vi.useFakeTimers();
        changeField("title", "Recoverable edit");
        await advanceAutosave();
        expect(screen.getByTestId("content-autosave-indicator")).toBeInTheDocument();
        vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new DOMException("Storage is full", "QuotaExceededError"); });
        changeField("title", "Edit that could not be copied");
        await advanceAutosave();
        expect(screen.getByTestId("content-browser-copy-error")).toHaveTextContent(/recovery copy could not be saved in this browser/i);
        expect(screen.queryByTestId("content-autosave-indicator")).not.toBeInTheDocument();
        expect(JSON.parse(localStorage.getItem(draftKey)!).form.title).toBe("Recoverable edit");
        expect(screen.getByTestId("content-field-title")).toHaveValue("Edit that could not be copied");
        changeField("title", "Next recoverable edit");
        await advanceAutosave();
        expect(screen.queryByTestId("content-browser-copy-error")).not.toBeInTheDocument();
        expect(screen.getByTestId("content-autosave-indicator")).toBeInTheDocument();
        expect(JSON.parse(localStorage.getItem(draftKey)!).form.title).toBe("Next recoverable edit");
        expect(mocks.patch).not.toHaveBeenCalled();
        expect(mocks.post).not.toHaveBeenCalled();
    });

    it("restores an English browser recovery copy into dirty fields without saving to the server", async () => {
        storeRecovery({ title: "Recovered title", body: "<p>Recovered body</p>" });
        await mountEditor();
        expect(await screen.findByTestId("content-draft-banner")).toHaveTextContent(/recovery copy is available in this browser/i);
        expect(screen.getByTestId("content-restore-draft-btn")).toHaveTextContent("Restore browser copy");
        expect(screen.queryByTestId("content-autosave-indicator")).not.toBeInTheDocument();
        const readsBeforeRestore = mocks.get.mock.calls.length;
        fireEvent.click(screen.getByTestId("content-restore-draft-btn"));
        expect(screen.getByTestId("content-field-title")).toHaveValue("Recovered title");
        expect(screen.getByTestId("content-field-body")).toHaveValue("<p>Recovered body</p>");
        expect(screen.getByTestId("content-dirty-badge")).toBeInTheDocument();
        expect(screen.getByTestId("content-save-status")).toHaveTextContent("Changes are not saved to the server.");
        expect(screen.getByTestId("content-autosave-indicator")).toHaveTextContent("Recovery copy saved in this browser.");
        expect(screen.queryByTestId("content-draft-banner")).not.toBeInTheDocument();
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Published$/);
        expect(mocks.get).toHaveBeenCalledTimes(readsBeforeRestore);
        expect(mocks.patch).not.toHaveBeenCalled();
        expect(mocks.post).not.toHaveBeenCalled();
    });

    it("translates saved draft, browser recovery, pending save and failure feedback into Indonesian", async () => {
        serverRow = { ...serverRow, status: "draft", has_draft: true };
        storeRecovery({ title: "Judul pemulihan" });
        const request = deferPatch();
        await mountEditor({ locale: "id" });
        expect(screen.getByTestId("content-save-status")).toHaveTextContent("Konten saat ini tersimpan di server.");
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Diterbitkan$/);
        expect(screen.getByTestId("content-publication-summary")).toHaveTextContent("Draf tersimpan di server. Versi publik belum berubah.");
        expect(await screen.findByTestId("content-draft-banner")).toHaveTextContent(/Salinan pemulihan tersedia di browser ini/);
        expect(screen.getByTestId("content-restore-draft-btn")).toHaveTextContent("Pulihkan salinan browser");
        fireEvent.click(screen.getByTestId("content-restore-draft-btn"));
        expect(screen.getByTestId("content-save-status")).toHaveTextContent("Perubahan belum tersimpan ke server.");
        expect(screen.getByTestId("content-autosave-indicator")).toHaveTextContent("Salinan pemulihan tersimpan di browser ini.");
        fireEvent.click(screen.getByTestId("content-save-button"));
        await waitFor(() => expect(mocks.patch).toHaveBeenCalledTimes(1));
        expect(screen.getByTestId("content-save-button")).toHaveTextContent("Menyimpan");
        expect(screen.getByTestId("content-save-status")).toHaveAttribute("aria-busy", "true");
        await act(async () => { request.reject(new ApiError(503, { detail: "Server sedang tidak tersedia." })); });
        expect(await screen.findByTestId("content-save-error")).toHaveTextContent("Server sedang tidak tersedia.");
        expect(screen.getByTestId("content-save-status")).toHaveTextContent("Operasi gagal.");
        expect(screen.getByTestId("content-save-retry")).toHaveTextContent("Coba lagi");
        expect(screen.getByTestId("content-field-title")).toHaveValue("Judul pemulihan");
    });

    it("persists the offered recovery copy when a newer edit has replaced browser storage", async () => {
        storeRecovery({ title: "Offered recovery copy" });
        await mountEditor();
        await screen.findByTestId("content-draft-banner");
        vi.useFakeTimers();
        changeField("title", "Newer browser copy");
        await advanceAutosave();
        expect(JSON.parse(localStorage.getItem(draftKey)!).form.title).toBe("Newer browser copy");
        fireEvent.click(screen.getByTestId("content-restore-draft-btn"));
        expect(screen.getByTestId("content-field-title")).toHaveValue("Offered recovery copy");
        expect(screen.getByTestId("content-autosave-indicator")).toBeInTheDocument();
        expect(JSON.parse(localStorage.getItem(draftKey)!).form.title).toBe("Offered recovery copy");
        expect(mocks.patch).not.toHaveBeenCalled();
    });

    it("does not claim restored recovery is persisted if rewriting the browser copy fails", async () => {
        storeRecovery({ title: "Offered recovery copy" });
        await mountEditor();
        await screen.findByTestId("content-draft-banner");
        vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new DOMException("Storage is full", "QuotaExceededError"); });
        fireEvent.click(screen.getByTestId("content-restore-draft-btn"));
        expect(screen.getByTestId("content-field-title")).toHaveValue("Offered recovery copy");
        expect(screen.queryByTestId("content-autosave-indicator")).not.toBeInTheDocument();
        expect(screen.getByTestId("content-browser-copy-error")).toBeInTheDocument();
        expect(mocks.patch).not.toHaveBeenCalled();
    });

    it("keeps a deferred save failure visible and retries the latest form instead of the failed snapshot", async () => {
        const first = deferPatch();
        await mountEditor();
        const status = screen.getByTestId("content-save-status");
        changeField("title", "First submitted title");
        fireEvent.click(screen.getByTestId("content-save-button"));
        await waitFor(() => expect(mocks.patch).toHaveBeenCalledTimes(1));
        expect(status).toHaveAttribute("aria-busy", "true");
        expect(screen.getByTestId("content-save-button")).toBeDisabled();
        changeField("title", "Typed during save");
        await act(async () => { first.reject(new ApiError(503, { detail: "Database temporarily unavailable." })); });
        const error = await screen.findByTestId("content-save-error");
        expect(error).toHaveTextContent("Database temporarily unavailable.");
        expect(screen.getByTestId("content-save-status")).toBe(status);
        expect(status).toHaveAttribute("aria-busy", "false");
        expect(screen.getByTestId("content-field-title")).toHaveValue("Typed during save");
        changeField("title", "Latest retry title");
        expect(screen.getByTestId("content-save-error")).toBe(error);
        const retry = deferPatch();
        fireEvent.click(screen.getByTestId("content-save-retry"));
        await waitFor(() => expect(mocks.patch).toHaveBeenCalledTimes(2));
        expect(mocks.patch).toHaveBeenLastCalledWith("/admin/content/posts/post-1", expect.objectContaining({ title: "Latest retry title", save_as_draft: true }));
        expect(status).toHaveAttribute("aria-busy", "true");
        await act(async () => { retry.resolve({ ...serverRow, title: "Latest retry title", has_draft: true }); });
        await waitFor(() => expect(status).toHaveTextContent("Current content is saved on the server."));
        expect(screen.queryByTestId("content-save-error")).not.toBeInTheDocument();
        expect(screen.queryByTestId("content-dirty-badge")).not.toBeInTheDocument();
        expect(screen.getByTestId("content-field-title")).toHaveValue("Latest retry title");
    });

    it("updates the acknowledged cache and snapshot without discarding fields typed during a successful save", async () => {
        const request = deferPatch();
        const { client } = await mountEditor();
        changeField("title", "Submitted title");
        fireEvent.click(screen.getByTestId("content-save-button"));
        await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith("/admin/content/posts/post-1", expect.objectContaining({ title: "Submitted title", body: "<p>Server body</p>" })));
        changeField("title", "Newer title");
        changeField("body", "<p>Newer body</p>");
        await act(async () => { request.resolve({ ...serverRow, title: "Submitted title", has_draft: true }); });
        await waitFor(() => expect(screen.getByTestId("content-save-button")).toBeEnabled());
        expect(screen.getByTestId("content-field-title")).toHaveValue("Newer title");
        expect(screen.getByTestId("content-field-body")).toHaveValue("<p>Newer body</p>");
        expect(client.getQueryData(["admin", "content", "posts", "post-1"])).toMatchObject({ title: "Submitted title", body: "<p>Server body</p>", live_status: "published", has_draft: true });
        expect(screen.getByTestId("content-save-status")).toHaveTextContent("Changes are not saved to the server.");
        expect(editorAction("content-publish-saved-button")).toHaveAttribute("aria-disabled", "true");

        changeField("title", "Submitted title");
        changeField("body", "<p>Server body</p>");
        expect(screen.queryByTestId("content-dirty-badge")).not.toBeInTheDocument();
        expect(editorAction("content-publish-saved-button")).toBeEnabled();
        changeField("title", "Future unsaved edit");
        expect(screen.getByTestId("content-dirty-badge")).toBeInTheDocument();
        expect(editorAction("content-publish-saved-button")).toHaveAttribute("aria-disabled", "true");
        expect(mocks.patch).toHaveBeenCalledTimes(1);
    });

    it("waits for publish acknowledgement and preserves edits when a status-only publish request fails", async () => {
        serverRow = { ...serverRow, status: "draft", live_status: "draft", has_draft: true };
        const request = deferPatch();
        await mountEditor();
        fireEvent.click(editorAction("content-publish-saved-button"));
        await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith("/admin/content/posts/post-1", { status: "published" }));
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Draft$/);
        expect(editorAction("content-publish-saved-button")).toHaveAttribute("aria-disabled", "true");
        expect(screen.getByTestId("content-publish-saved-button")).toHaveAttribute("aria-busy", "true");
        expect(screen.getByTestId("content-save-status")).toHaveAttribute("aria-busy", "true");
        changeField("title", "Typed while publishing");
        await act(async () => { request.reject(new ApiError(503, { detail: "Publishing service unavailable." })); });
        expect(await screen.findByTestId("content-save-error")).toHaveTextContent("Publishing service unavailable.");
        expect(screen.getByTestId("content-field-title")).toHaveValue("Typed while publishing");
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Draft$/);
        expect(screen.getByTestId("content-dirty-badge")).toBeInTheDocument();
        expect(editorAction("content-publish-saved-button")).toHaveAttribute("aria-disabled", "true");
        expect(screen.getByTestId("content-save-retry")).toBeDisabled();
        expect(screen.getByTestId("content-save-status")).toHaveAttribute("aria-busy", "false");
        expect(mocks.patch).toHaveBeenCalledTimes(1);

        changeField("title", "Server title");
        expect(screen.getByTestId("content-save-retry")).toBeEnabled();
        const retry = deferPatch();
        fireEvent.click(screen.getByTestId("content-save-retry"));
        await waitFor(() => expect(mocks.patch).toHaveBeenCalledTimes(2));
        expect(mocks.patch).toHaveBeenLastCalledWith("/admin/content/posts/post-1", { status: "published" });
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Draft$/);
        await act(async () => { retry.resolve({ ...serverRow, status: "published", live_status: "published", has_draft: false }); });
        await waitFor(() => expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Published$/));
        expect(screen.queryByTestId("content-save-error")).not.toBeInTheDocument();
        expect(screen.getByTestId("content-publication-summary")).toHaveTextContent("The published version is live.");
    });

    it("acknowledges boolean unpublishing only after success while retaining newer member edits", async () => {
        serverRow = { id: "member-1", name: "Saved member", role: "lecturer", status: "active", published: true, live_status: "published", has_draft: false };
        const request = deferPatch();
        const { client } = await mountEditor({ resource: "members" });
        fireEvent.click(editorAction("content-unpublish-button"));
        await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith("/admin/content/members/member-1", { published: false }));
        expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Published$/);
        expect(editorAction("content-unpublish-button")).toHaveAttribute("aria-disabled", "true");
        expect(screen.getByTestId("content-unpublish-button")).toHaveAttribute("aria-busy", "true");
        changeField("name", "Newer member name");
        await act(async () => { request.resolve({ ...serverRow, published: false, live_status: "draft" }); });
        await waitFor(() => expect(screen.getByTestId("content-editor-status")).toHaveTextContent(/^Draft$/));
        expect(screen.getByTestId("content-field-name")).toHaveValue("Newer member name");
        expect(screen.getByTestId("content-field-published")).toHaveAttribute("aria-checked", "false");
        expect(client.getQueryData(["admin", "content", "members", "member-1"])).toMatchObject({ name: "Saved member", status: "active", published: false, live_status: "draft" });
        expect(screen.getByTestId("content-publication-summary")).toHaveTextContent("This item is not published.");
        expect(screen.getByTestId("content-save-status")).toHaveTextContent("Changes are not saved to the server.");
        expect(screen.getByTestId("content-dirty-badge")).toBeInTheDocument();
        expect(mocks.patch).toHaveBeenCalledTimes(1);
    });
});
