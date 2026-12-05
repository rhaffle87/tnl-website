import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { MediaLibrary } from "@/pages/admin/screens/MediaLibraryPage";

const api = vi.hoisted(() => ({
    get: vi.fn(async () => ({ items: [{
        id: "reg::row-1::upload", filename: "proof.png", alt: "Participant attachment", folder: "registrations",
        url: "/api/media-files/registrations/proof.png", kind: "image", readonly: true,
    }], folders: ["registrations"], total: 1, limit: 48, offset: 0 })),
    patch: vi.fn(), post: vi.fn(), remove: vi.fn(),
}));
vi.mock("@/lib/api/api", () => ({ apiGet: api.get, apiPost: api.post, apiPatch: api.patch, apiDelete: api.remove }));
const clients: QueryClient[] = [];
afterEach(() => {
    cleanup(); clients.splice(0).forEach((client) => client.clear()); vi.clearAllMocks();
});

describe("private registrant media preview", () => {
    it("keeps attachments read-only and restores the thumbnail focus on Escape", async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
        clients.push(client);
        render(<QueryClientProvider client={client}><MediaLibrary /></QueryClientProvider>);
        const trigger = await screen.findByTestId("media-preview-trigger-reg::row-1::upload");
        expect(screen.queryByTestId("media-alt-reg::row-1::upload")).not.toBeInTheDocument();
        expect(screen.queryByTestId("media-delete-reg::row-1::upload")).not.toBeInTheDocument();
        await userEvent.click(trigger);
        const dialog = await screen.findByRole("dialog", { name: "proof.png" });
        expect(dialog).toHaveAccessibleDescription("Participant attachment");
        expect(within(dialog).getByRole("img")).toHaveAttribute("src", "/api/media-files/registrations/proof.png");
        expect(dialog).toHaveClass("max-h-[85dvh]", "overflow-y-auto");
        await userEvent.keyboard("{Escape}");
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
        expect(trigger).toHaveFocus();
        expect(api.patch).not.toHaveBeenCalled();
        expect(api.remove).not.toHaveBeenCalled();
    });
});
