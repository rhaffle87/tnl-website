import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";
import { LocaleContext, STRINGS, type Locale } from "@/lib/i18n/i18n";
import type { PageDoc } from "@/lib/types/types";
import PagesList from "@/pages/admin/PagesList";
import { KeyValueMapEditor } from "@/components/admin/repeaters/KeyValueMapEditor";

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock("@/lib/api/api", async (original) => ({ ...await original<typeof import("@/lib/api/api")>(), apiGet: mocks.get, apiPost: mocks.post, apiPatch: mocks.patch, apiDelete: mocks.remove }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const fixture: PageDoc = {
    id: "safe-page", slug: "safe-page", title: "Current title", title_id: "Judul sekarang", status: "draft", is_system: false,
    needs_review: false, issues: [], created_at: "2026-12-04T00:00:00Z", updated_at: "2026-12-04T00:00:00Z",
    blocks: [
        { id: "a", type: "rich_text", hidden: false, props: { heading: "Block A" } },
        { id: "b", type: "rich_text", hidden: false, props: { heading: "Block B" } },
    ],
};

function mount(ui = <PagesList />, locale: Locale = "en", owner?: string) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    if (owner) client.setQueryData(["auth", "me"], { id: owner, role: "editor" });
    const view = render(<QueryClientProvider client={client}><LocaleContext.Provider value={{ locale, setLocale: vi.fn(), t: (key) => STRINGS[locale][key] }}><AdminLocaleProvider>{ui}</AdminLocaleProvider></LocaleContext.Provider></QueryClientProvider>);
    return { ...view, client };
}
async function open(owner?: string) {
    const view = mount(<PagesList />, "en", owner);
    fireEvent.click(await screen.findByTestId("page-card-safe-page"));
    await screen.findByTestId("page-builder-safe-page");
    return view;
}
async function revisions() {
    fireEvent.click(screen.getByTestId("page-more-actions"));
    fireEvent.click(await screen.findByTestId("page-revisions-button"));
    await screen.findByTestId("revision-r1");
    fireEvent.click(screen.getByTestId("revision-restore-r1"));
    const confirm = await screen.findByTestId("revision-restore-r1-confirm");
    await act(async () => { fireEvent.click(confirm); });
}
function editA() {
    fireEvent.click(screen.getByTestId("block-edit-a"));
    fireEvent.change(screen.getByLabelText("Widget properties JSON"), { target: { value: '{"heading":"Unsaved A"}' } });
}
beforeEach(() => {
    vi.resetAllMocks();
    sessionStorage.clear();
    mocks.get.mockImplementation(async (url: string) => url === "/admin/pages" ? { items: [fixture], total: 1 } : url.endsWith("/revisions") ? { items: [{ id: "r1", saved_at: "2026-12-01T00:00:00Z", block_count: 2 }], total: 1 } : fixture);
    mocks.post.mockResolvedValue(fixture);
    mocks.patch.mockResolvedValue(fixture);
    vi.spyOn(window, "confirm").mockReturnValue(false);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("page builder protects local edits", () => {
    it("keeps dirty block text when switching or closing is cancelled", async () => {
        await open(); editA();
        fireEvent.click(screen.getByTestId("block-edit-b"));
        expect(window.confirm).toHaveBeenCalled();
        expect(screen.getByLabelText("Widget properties JSON")).toHaveValue('{"heading":"Unsaved A"}');
        expect(screen.getByTestId("block-props-save-a")).toBeInTheDocument();
        fireEvent.click(screen.getByTestId("block-edit-a"));
        expect(screen.getByLabelText("Widget properties JSON")).toHaveValue('{"heading":"Unsaved A"}');
    });

    it("guards all-pages navigation and permits an explicit discard", async () => {
        await open(); editA();
        fireEvent.click(screen.getByTestId("page-back-button"));
        expect(screen.getByTestId("page-builder-safe-page")).toBeInTheDocument();
        vi.mocked(window.confirm).mockReturnValue(true);
        fireEvent.click(screen.getByTestId("page-back-button"));
        expect(await screen.findByTestId("pages-list-page")).toBeInTheDocument();
    });

    it("warns before reload only while block edits are unsaved and clears after successful save", async () => {
        await open(); editA();
        const dirtyUnload = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(dirtyUnload);
        expect(dirtyUnload.defaultPrevented).toBe(true);
        mocks.patch.mockResolvedValueOnce({ ...fixture, blocks: [{ ...fixture.blocks[0], props: { heading: "Unsaved A" } }, fixture.blocks[1]] });
        fireEvent.click(screen.getByTestId("block-props-save-a"));
        await waitFor(() => expect(screen.getByTestId("block-props-save-a")).toBeEnabled());
        const cleanUnload = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(cleanUnload);
        expect(cleanUnload.defaultPrevented).toBe(false);
    });

    it("does not publish an older server draft while local changes remain", async () => {
        await open(); editA();
        expect(screen.getByTestId("page-publish-button")).toBeDisabled();
        expect(screen.getByTestId("page-local-unsaved")).toHaveTextContent("Changes are not saved to the server.");
    });

    it("restores metadata inputs and clears the obsolete block buffer only after success", async () => {
        await open();
        fireEvent.click(screen.getByText("Page details", { selector: "summary" }));
        editA();
        vi.mocked(window.confirm).mockReturnValue(true);
        mocks.post.mockResolvedValueOnce({ ...fixture, title: "Restored title", title_id: "Judul pulihan", meta_description: "Restored description", meta_description_id: "Deskripsi pulihan" });
        await revisions();
        await waitFor(() => expect(screen.getByLabelText("Title (English)")).toHaveValue("Restored title"));
        expect(screen.getByLabelText("Title (Bahasa Indonesia)")).toHaveValue("Judul pulihan");
        expect(screen.getByLabelText("Search description (English)")).toHaveValue("Restored description");
        expect(screen.queryByTestId("block-props-save-a")).not.toBeInTheDocument();
    });

    it("does not restore a revision when discarding unsaved metadata is declined", async () => {
        await open();
        fireEvent.change(screen.getByLabelText("Title (English)"), { target: { value: "Unsaved title" } });
        await revisions();
        expect(window.confirm).toHaveBeenCalled();
        expect(mocks.post).not.toHaveBeenCalled();
        expect(screen.getByLabelText("Title (English)")).toHaveValue("Unsaved title");
    });

    it("syncs clean server metadata while preserving dirty metadata across refetches", async () => {
        const { client } = await open();
        act(() => { client.setQueryData(["admin", "page", fixture.id], { ...fixture, title: "New server title" }); });
        await waitFor(() => expect(screen.getByLabelText("Title (English)")).toHaveValue("New server title"));
        fireEvent.change(screen.getByLabelText("Title (English)"), { target: { value: "Local title" } });
        act(() => { client.setQueryData(["admin", "page", fixture.id], { ...fixture, title: "Another server title" }); });
        await waitFor(() => expect(screen.getByTestId("page-builder-title")).toHaveTextContent("Another server title"));
        expect(screen.getByLabelText("Title (English)")).toHaveValue("Local title");
    });

    it("locks editing and navigation until the pending save finishes", async () => {
        await open(); editA();
        let finish!: (value: PageDoc) => void;
        mocks.patch.mockReturnValueOnce(new Promise<PageDoc>((resolve) => { finish = resolve; }));
        fireEvent.click(screen.getByTestId("block-props-save-a"));
        expect(screen.getByLabelText("Widget properties JSON")).toBeDisabled();
        expect(screen.getByTestId("block-edit-b")).toBeDisabled();
        expect(screen.getByTestId("page-back-button")).toBeDisabled();
        finish(fixture);
        await waitFor(() => expect(screen.getByTestId("page-back-button")).toBeEnabled());
    });

    it("keeps an invalid nested JSON edit when switching is declined", async () => {
        await open();
        fireEvent.click(screen.getByTestId("block-edit-a"));
        fireEvent.click(screen.getByTestId("block-props-a-raw-toggle"));
        fireEvent.change(screen.getByTestId("block-props-a-raw-textarea"), { target: { value: "{" } });
        fireEvent.click(screen.getByTestId("block-edit-b"));
        expect(window.confirm).toHaveBeenCalled();
        expect(screen.getByTestId("block-props-a-raw-textarea")).toHaveValue("{");
        expect(screen.getByTestId("block-props-save-a")).toBeDisabled();
    });

    it("preserves unsaved values after a failed block save or revision restore", async () => {
        await open(); editA();
        mocks.patch.mockRejectedValueOnce(new Error("offline"));
        fireEvent.click(screen.getByTestId("block-props-save-a"));
        await waitFor(() => expect(screen.getByTestId("block-props-save-a")).toBeEnabled());
        expect(screen.getByLabelText("Widget properties JSON")).toHaveValue('{"heading":"Unsaved A"}');
        vi.mocked(window.confirm).mockReturnValue(true);
        mocks.post.mockRejectedValueOnce(new Error("offline"));
        await revisions();
        await waitFor(() => expect(screen.getByTestId("block-props-save-a")).toBeEnabled());
        expect(screen.getByLabelText("Widget properties JSON")).toHaveValue('{"heading":"Unsaved A"}');
        expect(screen.getByTestId("page-publish-button")).toBeDisabled();
    });

    it("refreshes a clean block buffer without overwriting dirty edits", async () => {
        const { client } = await open();
        fireEvent.click(screen.getByTestId("block-edit-a"));
        act(() => { client.setQueryData(["admin", "page", fixture.id], { ...fixture, blocks: [{ ...fixture.blocks[0], props: { heading: "Server A" } }, fixture.blocks[1]] }); });
        await waitFor(() => expect(screen.getByLabelText("Widget properties JSON")).toHaveValue(JSON.stringify({ heading: "Server A" }, null, 2)));
        fireEvent.change(screen.getByLabelText("Widget properties JSON"), { target: { value: '{"heading":"Local A"}' } });
        act(() => { client.setQueryData(["admin", "page", fixture.id], { ...fixture, blocks: [{ ...fixture.blocks[0], props: { heading: "Another server A" } }, fixture.blocks[1]] }); });
        expect(screen.getByLabelText("Widget properties JSON")).toHaveValue('{"heading":"Local A"}');
    });

    it("saves bilingual metadata and clears only its dirty state", async () => {
        await open();
        fireEvent.change(screen.getByLabelText("Title (English)"), { target: { value: "Saved title" } });
        fireEvent.change(screen.getByLabelText("Search description (Bahasa Indonesia)"), { target: { value: "Deskripsi baru" } });
        mocks.patch.mockResolvedValueOnce({ ...fixture, title: "Saved title", meta_description_id: "Deskripsi baru" });
        fireEvent.submit(screen.getByRole("form", { name: "Page details", hidden: true }));
        await waitFor(() => expect(screen.getByTestId("page-publish-button")).toBeEnabled());
        expect(mocks.patch).toHaveBeenCalledWith("/admin/pages/safe-page", { title: "Saved title", title_id: "Judul sekarang", meta_description: "", meta_description_id: "Deskripsi baru" });
        expect(screen.getByLabelText("Title (English)")).toHaveValue("Saved title");
    });

    it("does not let an in-flight GET replace the saved mutation response", async () => {
        const { client } = await open(); editA();
        let finishGet!: (value: PageDoc) => void;
        const oldFetch = client.fetchQuery({ queryKey: ["admin", "page", fixture.id], queryFn: () => new Promise<PageDoc>((resolve) => { finishGet = resolve; }) }).catch(() => undefined);
        mocks.patch.mockResolvedValueOnce({ ...fixture, title: "Saved response", blocks: [{ ...fixture.blocks[0], props: { heading: "Unsaved A" } }, fixture.blocks[1]] });
        fireEvent.click(screen.getByTestId("block-props-save-a"));
        await waitFor(() => expect(screen.getByTestId("page-builder-title")).toHaveTextContent("Saved response"));
        await act(async () => { finishGet(fixture); await oldFetch; });
        expect(screen.getByTestId("page-builder-title")).toHaveTextContent("Saved response");
        expect(screen.getByLabelText("Widget properties JSON")).toHaveValue(JSON.stringify({ heading: "Unsaved A" }, null, 2));
    });

    it("offers explicit same-user recovery after unmount without exposing a different user's copy", async () => {
        const view = await open("editor-a"); editA();
        fireEvent.change(screen.getByLabelText("Title (English)"), { target: { value: "Unsaved metadata" } });
        await waitFor(() => expect(sessionStorage.getItem("tnl-page-recovery:editor-a:safe-page")).toContain("Unsaved metadata"));
        view.unmount();
        const other = await open("editor-b");
        expect(screen.queryByTestId("page-recovery-restore")).not.toBeInTheDocument();
        other.unmount();
        await open("editor-a");
        fireEvent.click(await screen.findByTestId("page-recovery-restore"));
        expect(screen.getByLabelText("Widget properties JSON")).toHaveValue('{"heading":"Unsaved A"}');
        expect(screen.getByLabelText("Title (English)")).toHaveValue("Unsaved metadata");
    });

    it("recovers invalid nested JSON verbatim and keeps saving blocked", async () => {
        const view = await open("editor-a");
        fireEvent.click(screen.getByTestId("block-edit-a"));
        fireEvent.click(screen.getByTestId("block-props-a-raw-toggle"));
        fireEvent.change(screen.getByTestId("block-props-a-raw-textarea"), { target: { value: "{invalid" } });
        await waitFor(() => expect(sessionStorage.getItem("tnl-page-recovery:editor-a:safe-page")).toContain("{invalid"));
        view.unmount(); await open("editor-a");
        fireEvent.click(await screen.findByTestId("page-recovery-restore"));
        expect(screen.getByTestId("block-props-a-raw-textarea")).toHaveValue("{invalid");
        expect(screen.getByTestId("block-props-save-a")).toBeDisabled();
    });

    it("keeps the dirty editor mounted after failed background refresh and retry", async () => {
        const { client } = await open(); editA();
        fireEvent.change(screen.getByLabelText("Title (English)"), { target: { value: "Local metadata" } });
        mocks.get.mockImplementation(async (url: string) => {
            if (url === `/admin/pages/${fixture.id}`) throw new Error("offline");
            return { items: [fixture], total: 1 };
        });
        await act(async () => { await client.refetchQueries({ queryKey: ["admin", "page", fixture.id], exact: true }); });
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not load this page.");
        expect(screen.getByLabelText("Title (English)")).toHaveValue("Local metadata");
        expect(screen.getByLabelText("Widget properties JSON")).toHaveValue('{"heading":"Unsaved A"}');
        mocks.get.mockResolvedValue(fixture);
        await act(async () => { await client.refetchQueries({ queryKey: ["admin", "page", fixture.id], exact: true }); });
        expect(screen.getByLabelText("Title (English)")).toHaveValue("Local metadata");
    });

    it("replaces the stale inner JSON buffer when the outer JSON becomes authoritative", async () => {
        await open();
        fireEvent.click(screen.getByTestId("block-edit-a"));
        fireEvent.click(screen.getByTestId("block-props-a-raw-toggle"));
        fireEvent.change(screen.getByLabelText("Widget properties JSON"), { target: { value: '{"heading":"New outer heading"}' } });
        expect(screen.queryByTestId("block-props-a-raw-textarea")).not.toBeInTheDocument();
        expect(screen.getByTestId("block-props-a-val-heading")).toHaveValue("New outer heading");
        fireEvent.click(screen.getByTestId("block-props-a-raw-toggle"));
        expect(screen.getByTestId("block-props-a-raw-textarea")).toHaveValue(JSON.stringify({ heading: "New outer heading" }, null, 2));
    });

    it("requires explicit discard before replacing invalid inner JSON from another edit source", async () => {
        await open();
        fireEvent.click(screen.getByTestId("block-edit-a"));
        fireEvent.click(screen.getByTestId("block-props-a-raw-toggle"));
        fireEvent.change(screen.getByTestId("block-props-a-raw-textarea"), { target: { value: "{unfinished" } });
        fireEvent.change(screen.getByLabelText("Widget properties JSON"), { target: { value: '{"heading":"Replacement"}' } });
        expect(window.confirm).toHaveBeenCalled();
        expect(screen.getByTestId("block-props-a-raw-textarea")).toHaveValue("{unfinished");
        vi.mocked(window.confirm).mockReturnValue(true);
        fireEvent.change(screen.getByLabelText("Widget properties JSON"), { target: { value: '{"heading":"Replacement"}' } });
        expect(screen.getByTestId("block-props-a-val-heading")).toHaveValue("Replacement");
    });

    it("retains invalid status for each recovered nested field until all are fixed", async () => {
        const nestedFixture = { ...fixture, blocks: [{ ...fixture.blocks[0], props: { first: { keep: true }, second: { keep: true } } }, fixture.blocks[1]] };
        mocks.get.mockImplementation(async (url: string) => url === "/admin/pages" ? { items: [nestedFixture], total: 1 } : nestedFixture);
        const view = await open("editor-a");
        fireEvent.click(screen.getByTestId("block-edit-a"));
        fireEvent.change(screen.getByTestId("block-props-a-val-first"), { target: { value: "{first unfinished" } });
        fireEvent.change(screen.getByTestId("block-props-a-val-second"), { target: { value: "{second unfinished" } });
        await waitFor(() => expect(sessionStorage.getItem("tnl-page-recovery:editor-a:safe-page")).toContain("second unfinished"));
        view.unmount(); await open("editor-a");
        fireEvent.click(await screen.findByTestId("page-recovery-restore"));
        fireEvent.change(screen.getByTestId("block-props-a-val-first"), { target: { value: '{"fixed":true}' } });
        expect(screen.getByTestId("block-props-save-a")).toBeDisabled();
        fireEvent.change(screen.getByTestId("block-props-a-val-second"), { target: { value: '{"fixed":true}' } });
        expect(screen.getByTestId("block-props-save-a")).toBeEnabled();
    });

    it("keeps the recovery copy readable when its widget was removed on the server", async () => {
        const view = await open("editor-a"); editA();
        await waitFor(() => expect(sessionStorage.getItem("tnl-page-recovery:editor-a:safe-page")).toContain("Unsaved A"));
        view.unmount();
        const removed = { ...fixture, blocks: [fixture.blocks[1]] };
        mocks.get.mockImplementation(async (url: string) => url === "/admin/pages" ? { items: [removed], total: 1 } : removed);
        await open("editor-a");
        expect(await screen.findByTestId("page-recovery-restore")).toBeDisabled();
        expect((screen.getByLabelText("Recovered widget settings") as HTMLTextAreaElement).value).toContain("Unsaved A");
        fireEvent.click(screen.getByTestId("page-recovery-discard"));
        expect(sessionStorage.getItem("tnl-page-recovery:editor-a:safe-page")).toBeNull();
    });

    it("does not replace new local edits from a pending recovery without confirmation", async () => {
        const view = await open("editor-a"); editA();
        await waitFor(() => expect(sessionStorage.getItem("tnl-page-recovery:editor-a:safe-page")).toContain("Unsaved A"));
        view.unmount(); await open("editor-a");
        fireEvent.change(screen.getByLabelText("Title (English)"), { target: { value: "New local title" } });
        fireEvent.click(await screen.findByTestId("page-recovery-restore"));
        expect(window.confirm).toHaveBeenCalled();
        expect(screen.getByLabelText("Title (English)")).toHaveValue("New local title");
        expect(screen.getByTestId("page-recovery-restore")).toBeInTheDocument();
    });
});

describe("generic property editor locale", () => {
    it.each(["en", "id"] as const)("translates visual/raw controls and validation in %s", (locale) => {
        const id = locale === "id";
        mount(<KeyValueMapEditor value={{ heading: "CMS authored heading" }} onChange={vi.fn()} testId="props" />, locale);
        expect(screen.getByText(id ? "Properti" : "Properties")).toBeInTheDocument();
        expect(screen.getByTestId("props-add-custom")).toHaveTextContent(id ? "Tambah properti" : "Add Property");
        expect(screen.getByTestId("props-key-heading")).toHaveAttribute("placeholder", id ? "Kunci properti" : "Property key");
        expect(screen.getByTestId("props-raw-toggle")).toHaveTextContent(id ? "JSON mentah" : "Raw JSON");
        fireEvent.click(screen.getByTestId("props-raw-toggle"));
        expect(screen.getByTestId("props-raw-toggle")).toHaveTextContent(id ? "Editor visual" : "Visual Editor");
        fireEvent.change(screen.getByTestId("props-raw-textarea"), { target: { value: "[]" } });
        expect(screen.getByRole("alert")).toHaveTextContent(id ? "Properti harus berupa objek JSON." : "Properties must be a JSON object.");
        fireEvent.change(screen.getByTestId("props-raw-textarea"), { target: { value: "{" } });
        expect(screen.getByRole("alert")).toHaveTextContent(id ? "JSON tidak valid" : "Invalid JSON");
    });
});
