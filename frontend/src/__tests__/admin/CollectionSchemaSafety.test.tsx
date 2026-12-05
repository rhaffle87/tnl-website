import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { CollectionsManager } from "@/components/admin/CollectionsManager";

const api = vi.hoisted(() => ({ get: vi.fn(async () => ({ items: [] })), post: vi.fn() }));
vi.mock("@/lib/api/api", () => ({ apiGet: api.get, apiPost: api.post, apiPatch: vi.fn(), apiDelete: vi.fn() }));
vi.mock("@/lib/api/hooks", () => ({ useMe: () => ({ data: { role: "super_admin" } }) }));
const clients: QueryClient[] = [];

function mount() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    clients.push(client);
    render(<QueryClientProvider client={client}><CollectionsManager /></QueryClientProvider>);
}

afterEach(() => {
    cleanup();
    clients.splice(0).forEach((client) => client.clear());
    vi.clearAllMocks();
});

describe("visual collection schema", () => {
    it.each(["[null]", "{}", "[{\"key\":\"item\",\"label\":{},\"type\":\"text\"}]", "[", '[{"key":"old","label":"Unsupported JSON","type":"json"}]', '[{"key":"photo","label":"Unsupported Image","type":"image"}]'])("keeps invalid raw JSON editable without crashing or replacing it: %s", async (raw) => {
        mount();
        const input = screen.getByLabelText("Fields (JSON array)");
        fireEvent.change(input, { target: { value: raw } });
        expect(input).toHaveValue(raw);
        expect(await screen.findByTestId("collection-schema-error")).toHaveAttribute("role", "alert");
        expect(screen.getByTestId("collection-add-field-button")).toBeDisabled();
        expect(api.post).not.toHaveBeenCalled();
        fireEvent.change(input, { target: { value: "[]" } });
        await waitFor(() => expect(screen.queryByTestId("collection-schema-error")).not.toBeInTheDocument());
        expect(screen.getByTestId("collection-add-field-button")).toBeEnabled();
    });

    it("labels its visual fields, preserves 44px controls and generates unused field keys", async () => {
        mount();
        const raw = screen.getByLabelText("Fields (JSON array)");
        fireEvent.change(raw, { target: { value: '[{"key":"field_2","label":"Existing","type":"text"}]' } });
        await userEvent.click(screen.getByTestId("collection-add-field-button"));
        expect(screen.getAllByLabelText("Label")).toHaveLength(2);
        expect(screen.getAllByLabelText("Field ID")).toHaveLength(2);
        const keys = JSON.parse((raw as HTMLTextAreaElement).value).map((entry: { key: string }) => entry.key);
        expect(new Set(keys).size).toBe(2);
        expect(screen.getAllByLabelText("Type")).toHaveLength(2);
        for (const control of screen.getAllByRole("button", { name: /Add field|Move field|Remove field/ })) {
            expect(control).toHaveClass("min-h-11");
        }
    });

    it("lets authors type separated dropdown choices without losing the comma", async () => {
        mount();
        const raw = screen.getByLabelText("Fields (JSON array)");
        fireEvent.change(raw, { target: { value: '[{"key":"choice","label":"Track","type":"select"}]' } });
        await userEvent.type(screen.getByRole("textbox", { name: "Options: Track" }), "Research, Training");
        expect(screen.getByRole("textbox", { name: "Options: Track" })).toHaveValue("Research, Training");
        expect(JSON.parse((raw as HTMLTextAreaElement).value)[0].options).toEqual(["Research", "Training"]);
    });

    it("edits and saves every existing backend field type without dropping its schema", async () => {
        const types = ["text", "textarea", "html", "number", "boolean", "checkbox", "select", "tags", "url", "media", "date"];
        const fields = types.map((type) => ({ key: `value_${type}`, label: type, type, required: false, options: type === "select" ? ["Research"] : [] }));
        api.post.mockResolvedValueOnce({ id: "collection-1", name: "Legacy library", key: "legacy_library", fields, template: "cards" });
        mount();
        fireEvent.change(screen.getByLabelText("Fields (JSON array)"), { target: { value: JSON.stringify(fields) } });
        expect(screen.queryByTestId("collection-schema-error")).not.toBeInTheDocument();
        const typeInputs = screen.getAllByLabelText("Type") as HTMLSelectElement[];
        expect(typeInputs.map((input) => input.value)).toEqual(types);
        expect(Array.from(typeInputs[0].options).map((option) => option.value).sort()).toEqual([...types].sort());
        fireEvent.change(document.getElementById("collection-name")!, { target: { value: "Legacy library" } });
        fireEvent.submit(document.querySelector("form")!);
        await waitFor(() => expect(api.post).toHaveBeenCalledWith("/admin/collections", { name: "Legacy library", key: "legacy_library", fields, template: "cards" }));
    });
});
