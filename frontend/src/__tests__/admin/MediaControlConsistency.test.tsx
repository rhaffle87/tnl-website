import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InlineMediaField } from "@/components/admin/media/InlineMediaField";
import { MultiMediaField } from "@/components/admin/media/MultiMediaField";
import { MediaPickerModal } from "@/components/admin/media/MediaPickerModal";
import { ImageCropDialog } from "@/components/admin/media/ImageCropDialog";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";
import { LocaleContext, STRINGS, type Locale } from "@/lib/i18n/i18n";
import type { MediaAsset } from "@/lib/types/types";

const mocks = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), fetch: vi.fn(), success: vi.fn(), error: vi.fn(), createUrl: vi.fn(), revokeUrl: vi.fn() }));
vi.mock("@/lib/api/api", () => ({ apiGet: mocks.get, apiPatch: mocks.patch }));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }));

const asset: MediaAsset = {
    id: "rack", filename: "rack.webp", original_name: "Authored rack.png", key: "equipment/rack.webp",
    url: "/api/media-files/equipment/rack.webp", alt: "Authored rack description", folder: "equipment",
    kind: "image", content_type: "image/webp", bytes: 1024, created_at: "2026-11-30T00:00:00Z",
};
const secondAsset: MediaAsset = { ...asset, id: "poster", filename: "poster.webp", url: "/api/media-files/events/poster.webp", alt: "Authored event poster" };
const gallery = ["/first.webp", "/second.webp", "/third.webp"];
const cropSource = { url: "/rack.png", suggestedName: "Authored rack.png" };
const clients: QueryClient[] = [];
const canvasContext = { clearRect: vi.fn(), drawImage: vi.fn(), fillRect: vi.fn(), strokeRect: vi.fn() };

function mount(ui: ReactNode, locale: Locale = "en") {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    clients.push(client);
    return render(
        <QueryClientProvider client={client}>
            <LocaleContext.Provider value={{ locale, setLocale: vi.fn(), t: (key) => STRINGS[locale][key] }}>
                <AdminLocaleProvider>{ui}</AdminLocaleProvider>
            </LocaleContext.Provider>
        </QueryClientProvider>,
    );
}

async function openMenu(testId: string) {
    await userEvent.click(screen.getByTestId(testId));
    return screen.findByTestId(`${testId}-menu`);
}

beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue({ items: [asset, secondAsset], total: 3, folders: ["equipment", "events"], limit: 48, offset: 0 });
    mocks.patch.mockImplementation(async (_path, value) => ({ ...asset, ...value }));
    mocks.fetch.mockResolvedValue(new Response(JSON.stringify(asset), { status: 201 }));
    mocks.createUrl.mockReturnValue("blob:media-control-preview");
    vi.stubGlobal("fetch", mocks.fetch);
    vi.stubGlobal("URL", Object.assign(class extends URL {}, { createObjectURL: mocks.createUrl, revokeObjectURL: mocks.revokeUrl }));
    class LoadedImage {
        crossOrigin = "";
        naturalWidth = 800;
        naturalHeight = 600;
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_value: string) { queueMicrotask(() => this.onload?.()); }
    }
    vi.stubGlobal("Image", LoadedImage);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(canvasContext as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) => callback(new Blob(["webp"], { type: "image/webp" })));
});

afterEach(() => {
    cleanup();
    clients.splice(0).forEach((client) => client.clear());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("Inline media controls", () => {
    it("shows two safe actions and one overflow at 44px and preserves the native view link", async () => {
        mount(<InlineMediaField label="Cover" value={asset.url} onChange={vi.fn()} testId="cover" />);
        const row = screen.getByTestId("cover-actions-row");
        expect(within(row).getAllByRole("button")).toHaveLength(3);
        for (const button of within(row).getAllByRole("button")) expect(button).toHaveClass("h-11", "min-h-11");
        expect(screen.queryByTestId("cover-remove-btn")).not.toBeInTheDocument();
        const menu = await openMenu("cover-actions");
        expect(within(menu).getAllByRole("menuitem")).toHaveLength(3);
        expect(screen.getByTestId("cover-view-link")).toHaveAttribute("href", asset.url);
        expect(screen.getByTestId("cover-view-link")).toHaveAttribute("target", "_blank");
        expect(screen.getByTestId("cover-view-link")).toHaveAttribute("rel", "noreferrer");
        expect(within(menu).getAllByRole("separator")).toHaveLength(1);
    });

    it("clears only the reversible draft URL from More without a needless confirmation", async () => {
        const onChange = vi.fn();
        mount(<InlineMediaField value={asset.url} onChange={onChange} testId="cover" />);
        await openMenu("cover-actions");
        await userEvent.click(screen.getByTestId("cover-remove-btn"));
        expect(onChange).toHaveBeenCalledExactlyOnceWith("");
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(mocks.fetch).not.toHaveBeenCalled();
        expect(mocks.patch).not.toHaveBeenCalled();
    });

    it("preserves selected URLs and authored alt text when replacing from the library", async () => {
        const onChange = vi.fn();
        const onAltChange = vi.fn();
        mount(<InlineMediaField value="/old.webp" onChange={onChange} onAltChange={onAltChange} testId="cover" />);
        await userEvent.click(screen.getByTestId("cover-replace-btn"));
        await userEvent.click(await screen.findByTestId("media-item-rack"));
        await userEvent.click(screen.getByTestId("media-picker-insert-button"));
        expect(onChange).toHaveBeenCalledExactlyOnceWith(asset.url);
        expect(onAltChange).toHaveBeenCalledExactlyOnceWith(asset.alt);
    });

    it("keeps manual URL editing exact and gives the control a translated name", async () => {
        const onChange = vi.fn();
        mount(<InlineMediaField label="Foto sampul" value="/old.webp" onChange={onChange} testId="cover" />, "id");
        const toggle = screen.getByTestId("cover-manual-toggle");
        expect(toggle).toHaveClass("min-h-11");
        expect(toggle).toHaveAccessibleName("Tempel URL secara manual");
        await userEvent.click(toggle);
        expect(toggle).toHaveAttribute("aria-expanded", "true");
        const input = screen.getByRole("textbox", { name: "URL media: Foto sampul" });
        fireEvent.change(input, { target: { value: "https://example.test/authored.png?size=2" } });
        expect(onChange).toHaveBeenCalledWith("https://example.test/authored.png?size=2");
        expect(input).toHaveClass("h-11");
    });

    it("preserves direct upload metadata and disables competing field actions while uploading", async () => {
        let finish!: (value: Response) => void;
        mocks.fetch.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
        const onChange = vi.fn();
        const onAltChange = vi.fn();
        mount(<InlineMediaField label="Document" accept="document" value="/old.pdf" altValue="Authored alternative" onChange={onChange} onAltChange={onAltChange} defaultFolder="posts" attachedTo={{ resource: "posts", item_id: "post-1" }} testId="cover" />);
        fireEvent.change(screen.getByTestId("cover-file-input"), { target: { files: [new File(["pdf"], "authored.pdf", { type: "application/pdf" })] } });
        await waitFor(() => expect(mocks.fetch).toHaveBeenCalledOnce());
        expect(screen.getByTestId("cover-replace-btn")).toBeDisabled();
        expect(screen.getByTestId("cover-upload-btn")).toBeDisabled();
        expect(screen.getByTestId("cover-actions")).toBeDisabled();
        const payload = mocks.fetch.mock.calls[0][1].body as FormData;
        expect(payload.get("folder")).toBe("posts");
        expect(payload.get("alt")).toBe("Authored alternative");
        expect(payload.get("attached_resource")).toBe("posts");
        expect(payload.get("attached_item_id")).toBe("post-1");
        expect(payload.get("optimize")).toBe("true");
        expect(payload.get("auto_alt")).toBe("true");
        await act(async () => finish(new Response(JSON.stringify(asset), { status: 201 })));
        await waitFor(() => expect(onChange).toHaveBeenCalledWith(asset.url));
        expect(onAltChange).toHaveBeenCalledWith(asset.alt);
        expect(screen.getByTestId("cover-upload-btn")).toBeEnabled();
    });

    it("keeps disabled fields read-only for file drops as well as visible actions", () => {
        const onChange = vi.fn();
        mount(<InlineMediaField disabled value="" onChange={onChange} testId="cover" />);
        expect(screen.getByTestId("cover-direct-upload-btn")).toBeDisabled();
        expect(screen.getByTestId("cover-choose-library-btn")).toBeDisabled();
        fireEvent.drop(screen.getByTestId("cover-dropzone"), { dataTransfer: { files: [new File(["x"], "ignored.png", { type: "image/png" })] } });
        expect(mocks.fetch).not.toHaveBeenCalled();
        expect(onChange).not.toHaveBeenCalled();
        expect(screen.queryByTestId("image-crop-dialog")).not.toBeInTheDocument();
    });
});

describe("Gallery media controls", () => {
    it("keeps two safe reorder controls and one overflow per thumbnail", () => {
        mount(<MultiMediaField value={gallery} onChange={vi.fn()} testId="gallery" />);
        for (let index = 0; index < gallery.length; index++) {
            const row = screen.getByTestId(`gallery-controls-${index}`);
            expect(within(row).getAllByRole("button")).toHaveLength(3);
            for (const button of within(row).getAllByRole("button")) expect(button).toHaveClass("h-11", "min-h-11", "w-11");
            expect(within(row).queryByRole("link")).not.toBeInTheDocument();
        }
        expect(screen.getByTestId("gallery-move-left-0")).toBeDisabled();
        expect(screen.getByTestId("gallery-move-right-2")).toBeDisabled();
        expect(screen.getByTestId("gallery-upload-btn")).toHaveClass("h-11");
        expect(screen.getByTestId("gallery-add-library-btn")).toHaveClass("h-11");
    });

    it.each([false, true])("preserves ordering and the rawString=%s payload contract", async (rawString) => {
        const onChange = vi.fn();
        mount(<MultiMediaField value={rawString ? gallery.join(", ") : gallery} rawString={rawString} onChange={onChange} testId="gallery" />);
        await userEvent.click(screen.getByTestId("gallery-move-right-0"));
        const reordered = [gallery[1], gallery[0], gallery[2]];
        expect(onChange).toHaveBeenLastCalledWith(rawString ? reordered.join(", ") : reordered);
        await userEvent.click(screen.getByTestId("gallery-raw-toggle"));
        fireEvent.change(screen.getByTestId("gallery-raw-textarea"), { target: { value: "/authored-b.webp, /authored-a.webp" } });
        expect(onChange).toHaveBeenLastCalledWith(rawString ? "/authored-b.webp, /authored-a.webp" : ["/authored-b.webp", "/authored-a.webp"]);
    });

    it("confirms removal, preserves the gallery on cancel, and never deletes the library file", async () => {
        const onChange = vi.fn();
        mount(<MultiMediaField value={gallery} onChange={onChange} testId="gallery" />);
        const menu = await openMenu("gallery-actions-1");
        expect(screen.getByTestId("gallery-view-1")).toHaveAttribute("href", gallery[1]);
        expect(screen.getByTestId("gallery-view-1")).toHaveAttribute("target", "_blank");
        expect(within(menu).getAllByRole("separator")).toHaveLength(1);
        await userEvent.click(screen.getByTestId("gallery-remove-1"));
        expect(onChange).not.toHaveBeenCalled();
        expect(screen.getByRole("dialog")).toHaveTextContent("The media file will stay in the library.");
        await userEvent.click(screen.getByTestId("gallery-remove-1-cancel"));
        expect(onChange).not.toHaveBeenCalled();
        await openMenu("gallery-actions-1");
        await userEvent.click(screen.getByTestId("gallery-remove-1"));
        fireEvent.keyDown(await screen.findByTestId("gallery-remove-1-slide-thumb"), { key: "End" });
        expect(onChange).toHaveBeenCalledExactlyOnceWith([gallery[0], gallery[2]]);
        expect(mocks.fetch).not.toHaveBeenCalled();
        expect(mocks.patch).not.toHaveBeenCalled();
    });

    it("appends picker selections without duplicating an existing gallery URL", async () => {
        const onChange = vi.fn();
        mount(<MultiMediaField value={[asset.url]} onChange={onChange} testId="gallery" />);
        await userEvent.click(screen.getByTestId("gallery-add-library-btn"));
        const existing = await screen.findByTestId("media-item-rack");
        await waitFor(() => expect(existing).toHaveAttribute("aria-pressed", "true"));
        await userEvent.click(screen.getByTestId("media-item-poster"));
        await userEvent.click(screen.getByTestId("media-picker-insert-button"));
        expect(onChange).toHaveBeenCalledExactlyOnceWith([asset.url, secondAsset.url]);
    });

    it("translates gallery movement and its removal confirmation", async () => {
        mount(<MultiMediaField value={gallery} onChange={vi.fn()} testId="gallery" />, "id");
        expect(screen.getByTestId("gallery-move-right-0")).toHaveAccessibleName("Pindahkan gambar 1 lebih akhir");
        expect(screen.getByTestId("gallery-actions-0")).toHaveAccessibleName("Aksi untuk gambar 1");
        await openMenu("gallery-actions-0");
        await userEvent.click(screen.getByTestId("gallery-remove-0"));
        expect(screen.getByRole("dialog")).toHaveTextContent("Hapus gambar 1 dari galeri ini? Berkas media tetap tersimpan di pustaka.");
    });

    it("preserves upload append order and multipart folder/attachment fields", async () => {
        const onChange = vi.fn();
        mount(<MultiMediaField value={gallery} onChange={onChange} defaultFolder="events" attachedTo={{ resource: "events", item_id: "event-1" }} testId="gallery" />);
        fireEvent.change(screen.getByTestId("gallery-file-input"), { target: { files: [new File(["x"], "photo.webp", { type: "image/webp" })] } });
        await waitFor(() => expect(onChange).toHaveBeenCalledWith([...gallery, asset.url]));
        const payload = mocks.fetch.mock.calls[0][1].body as FormData;
        expect(payload.get("folder")).toBe("events");
        expect(payload.get("attached_resource")).toBe("events");
        expect(payload.get("attached_item_id")).toBe("event-1");
        expect(payload.get("optimize")).toBe("true");
        expect(payload.get("auto_alt")).toBe("true");
    });
});

describe("Media picker control sizing", () => {
    it("keeps exactly three header controls and normalizes toolbar and footer targets", async () => {
        mount(<MediaPickerModal open onOpenChange={vi.fn()} onSelect={vi.fn()} />);
        await screen.findByTestId("media-item-rack");
        const header = screen.getByTestId("media-picker-header");
        expect(within(header).getAllByRole("button")).toHaveLength(3);
        for (const button of within(header).getAllByRole("button")) expect(button).toHaveClass("h-11", "min-h-11");
        for (const id of ["media-picker-search", "media-picker-refresh", "load-more-media", "media-picker-cancel", "media-picker-insert-button"]) expect(screen.getByTestId(id)).toHaveClass("h-11", "min-h-11");
        fireEvent.change(screen.getByTestId("media-picker-search"), { target: { value: "rack" } });
        const clear = screen.getByRole("button", { name: "Clear search" });
        expect(clear).toHaveClass("h-11", "w-11");
        await userEvent.click(clear);
        expect(screen.getByTestId("media-picker-search")).toHaveValue("");
        expect(screen.queryByRole("button", { name: /^Delete/ })).not.toBeInTheDocument();
    });

    it("preserves alt edits and selection payloads after the control changes", async () => {
        const onSelect = vi.fn();
        mount(<MediaPickerModal open onOpenChange={vi.fn()} onSelect={onSelect} />);
        await userEvent.click(await screen.findByTestId("media-item-rack"));
        fireEvent.change(screen.getByTestId("media-picker-alt-input"), { target: { value: "  Revised authored description  " } });
        expect(screen.getByTestId("media-picker-save-alt")).toHaveClass("h-11", "min-h-11");
        await userEvent.click(screen.getByTestId("media-picker-save-alt"));
        await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith("/admin/media/rack", { alt: "Revised authored description" }));
        await userEvent.click(screen.getByTestId("media-picker-insert-button"));
        expect(onSelect).toHaveBeenCalledWith([{ ...asset, alt: "Revised authored description" }]);
    });

    it("keeps queued removal reversible and blocks it while the existing upload is pending", async () => {
        const onSelect = vi.fn();
        mount(<MediaPickerModal open mode="multiple" defaultFolder="events" attachedTo={{ resource: "events", item_id: "event-1" }} onOpenChange={vi.fn()} onSelect={onSelect} />);
        await screen.findByTestId("media-item-rack");
        await userEvent.click(screen.getByTestId("media-picker-tab-upload"));
        expect(screen.getByTestId("media-picker-upload-alt")).toHaveClass("h-11", "min-h-11");
        const file = new File(["image"], "authored.png", { type: "image/png" });
        fireEvent.change(screen.getByTestId("media-picker-file-input"), { target: { files: [file] } });
        const remove = screen.getByRole("button", { name: "Remove from queue: authored.png" });
        expect(remove).toHaveClass("h-11", "w-11");
        await userEvent.click(remove);
        expect(screen.queryByRole("button", { name: "Remove from queue: authored.png" })).not.toBeInTheDocument();
        expect(mocks.fetch).not.toHaveBeenCalled();
        expect(mocks.revokeUrl).toHaveBeenCalledWith("blob:media-control-preview");
        fireEvent.change(screen.getByTestId("media-picker-file-input"), { target: { files: [file] } });
        let finish!: (value: Response) => void;
        mocks.fetch.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
        await userEvent.click(screen.getByTestId("media-picker-upload-submit"));
        expect(screen.getByRole("button", { name: "Remove from queue: authored.png" })).toBeDisabled();
        const payload = mocks.fetch.mock.calls[0][1].body as FormData;
        expect(payload.get("folder")).toBe("events");
        expect(payload.get("attached_resource")).toBe("events");
        expect(payload.get("attached_item_id")).toBe("event-1");
        expect(payload.get("auto_alt")).toBe("true");
        expect(payload.get("optimize")).toBe("true");
        await act(async () => finish(new Response(JSON.stringify(asset), { status: 201 })));
        await waitFor(() => expect(onSelect).toHaveBeenCalledWith([asset]));
    });

    it("retains the library error and a full-size Retry action", async () => {
        mocks.get.mockRejectedValueOnce(new Error("Library unavailable"));
        mount(<MediaPickerModal open onOpenChange={vi.fn()} onSelect={vi.fn()} />);
        await screen.findByTestId("media-picker-error");
        expect(screen.getByRole("button", { name: "Retry" })).toHaveClass("h-11", "min-h-11");
        await userEvent.click(screen.getByRole("button", { name: "Retry" }));
        expect(await screen.findByTestId("media-item-rack")).toBeInTheDocument();
    });
});

describe("Crop modal behavior", () => {
    it("opens from the field overflow with a name, safe focus and full-size controls", async () => {
        mount(<InlineMediaField value={asset.url} onChange={vi.fn()} testId="cover" />);
        await openMenu("cover-actions");
        await userEvent.click(screen.getByTestId("cover-crop-btn"));
        const dialog = await screen.findByRole("dialog", { name: "Crop & convert to WebP" });
        expect(dialog).toHaveAttribute("aria-modal", "true");
        expect(dialog).toHaveAccessibleDescription("Drag the frame, pick a ratio, then apply. Output: WebP (q85).");
        await waitFor(() => expect(canvasContext.clearRect).toHaveBeenCalled());
        await waitFor(() => expect(screen.getByTestId("image-crop-close")).toHaveFocus());
        for (const button of within(dialog).getAllByRole("button")) expect(button).toHaveClass("h-11", "min-h-11");
    });

    it("contains keyboard focus and restores the opener on Escape", async () => {
        function Harness() {
            const [open, setOpen] = useState(false);
            return <><button type="button" onClick={() => setOpen(true)}>Open crop</button><ImageCropDialog open={open} source={cropSource} onOpenChange={setOpen} onDone={vi.fn()} /></>;
        }
        mount(<Harness />);
        const user = userEvent.setup();
        const opener = screen.getByRole("button", { name: "Open crop" });
        await user.click(opener);
        await waitFor(() => expect(canvasContext.clearRect).toHaveBeenCalled());
        await waitFor(() => expect(screen.getByTestId("image-crop-close")).toHaveFocus());
        await user.tab({ shift: true });
        await waitFor(() => expect(screen.getByTestId("image-crop-apply")).toHaveFocus());
        await user.tab();
        await waitFor(() => expect(screen.getByTestId("image-crop-close")).toHaveFocus());
        await user.keyboard("{Escape}");
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
        await waitFor(() => expect(opener).toHaveFocus());
    });

    it("closes only the cropper on nested Escape and returns focus inside the parent", async () => {
        const parentChange = vi.fn();
        function NestedHarness() {
            const [open, setOpen] = useState(false);
            return <Dialog open onOpenChange={parentChange}><DialogContent showCloseButton={false}><DialogTitle>Parent media editor</DialogTitle><button type="button" onClick={() => setOpen(true)}>Open nested crop</button><ImageCropDialog open={open} source={cropSource} onOpenChange={setOpen} onDone={vi.fn()} /></DialogContent></Dialog>;
        }
        mount(<NestedHarness />);
        const opener = screen.getByRole("button", { name: "Open nested crop" });
        await userEvent.click(opener);
        await waitFor(() => expect(canvasContext.clearRect).toHaveBeenCalled());
        await waitFor(() => expect(screen.getByTestId("image-crop-close")).toHaveFocus());
        await userEvent.keyboard("{Escape}");
        await waitFor(() => expect(screen.queryByTestId("image-crop-dialog")).not.toBeInTheDocument());
        expect(parentChange).not.toHaveBeenCalled();
        expect(screen.getByRole("dialog", { name: "Parent media editor" })).toBeInTheDocument();
        await waitFor(() => expect(opener).toHaveFocus());
    });

    it("preserves crop presets, keyboard movement and WebP output math", async () => {
        const onDone = vi.fn();
        const onOpenChange = vi.fn();
        mount(<ImageCropDialog open source={cropSource} onOpenChange={onOpenChange} onDone={onDone} />);
        await waitFor(() => expect(canvasContext.clearRect).toHaveBeenCalled());
        const canvas = screen.getByTestId("image-crop-canvas");
        fireEvent.click(screen.getByTestId("image-crop-preset-11"));
        expect(screen.getByTestId("image-crop-preset-11")).toHaveAttribute("aria-pressed", "true");
        expect(canvas).toHaveAccessibleName(/x 60 y 0/);
        fireEvent.keyDown(canvas, { key: "ArrowRight" });
        expect(canvas).toHaveAccessibleName(/x 61 y 0/);
        await userEvent.click(screen.getByTestId("image-crop-apply"));
        expect(HTMLCanvasElement.prototype.toBlob).toHaveBeenCalledWith(expect.any(Function), "image/webp", 0.85);
        expect(canvasContext.drawImage).toHaveBeenLastCalledWith(expect.objectContaining({ naturalWidth: 800, naturalHeight: 600 }), 102, 0, 600, 600, 0, 0, 600, 600);
        expect(onOpenChange).toHaveBeenCalledWith(false);
        expect(onDone).toHaveBeenCalledOnce();
        const file = onDone.mock.calls[0][0] as File;
        expect(file.name).toBe("Authored rack.webp");
        expect(file.type).toBe("image/webp");
    });

    it("keeps close safe and never produces a file when the cropper is dismissed", async () => {
        const onDone = vi.fn();
        const onOpenChange = vi.fn();
        mount(<ImageCropDialog open source={cropSource} onOpenChange={onOpenChange} onDone={onDone} />);
        await waitFor(() => expect(canvasContext.clearRect).toHaveBeenCalled());
        await userEvent.click(screen.getByTestId("image-crop-close"));
        expect(onOpenChange).toHaveBeenCalledWith(false);
        expect(onDone).not.toHaveBeenCalled();
        expect(HTMLCanvasElement.prototype.toBlob).not.toHaveBeenCalled();
    });

    it("translates the modal title, close, presets and frame instructions", async () => {
        mount(<ImageCropDialog open source={cropSource} onOpenChange={vi.fn()} onDone={vi.fn()} />, "id");
        expect(screen.getByRole("dialog", { name: "Pangkas dan konversi ke WebP" })).toBeInTheDocument();
        await waitFor(() => expect(canvasContext.clearRect).toHaveBeenCalled());
        expect(screen.getByTestId("image-crop-close")).toHaveAccessibleName("Tutup dialog pangkas");
        expect(screen.getByTestId("image-crop-preset-free")).toHaveAccessibleName("Bebas");
        expect(screen.getByTestId("image-crop-canvas")).toHaveAccessibleName(/Bingkai pangkas pada x 0 y 0/);
        expect(screen.getByTestId("image-crop-apply")).toHaveAccessibleName("Terapkan pangkasan");
    });
});
