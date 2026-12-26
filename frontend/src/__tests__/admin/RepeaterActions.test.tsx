import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { FormFieldsBuilder } from "@/components/admin/repeaters/FormFieldsBuilder";
import { KeyValueMapEditor } from "@/components/admin/repeaters/KeyValueMapEditor";
import { ObjectListRepeater, type RepeaterFieldSpec } from "@/components/admin/repeaters/ObjectListRepeater";
import { JsonValueField } from "@/components/admin/JsonValueField";
import { ADMIN_REPEATER_CONTROLS_STRINGS } from "@/lib/i18n/admin-repeater-controls-strings";
import type { FormField } from "@/lib/types/types";

afterEach(cleanup);

const fields: RepeaterFieldSpec[] = [
    { key: "title", label: "Title", type: "text" },
    { key: "detail", label: "Detail", type: "textarea" },
];

function ObjectHarness() {
    const [items, setItems] = useState<Array<Record<string, unknown>>>([
        { title: "First", detail: "Authored first", metadata: { keep: true } },
        { title: "Second", detail: "Authored second", metadata: { keep: false } },
    ]);
    return <><ObjectListRepeater value={items} fields={fields} onChange={setItems} testId="objects" /><output data-testid="objects-value">{JSON.stringify(items)}</output></>;
}

function FormHarness() {
    const [items, setItems] = useState<FormField[]>([
        { type: "text", label: "First question", required: false, options: [] },
        { type: "email", label: "Second question", required: true, options: [] },
    ]);
    return <><FormFieldsBuilder value={items} onChange={setItems} testId="form" /><output data-testid="form-value">{JSON.stringify(items)}</output></>;
}

function MapHarness() {
    const [value, setValue] = useState<Record<string, unknown>>({ keep: "authored", custom: { enabled: true } });
    return <><KeyValueMapEditor value={value} onChange={setValue} testId="map" /><output data-testid="map-value">{JSON.stringify(value)}</output></>;
}

describe("repeater action safety and payloads", () => {
    it("uses keyboard-safe card headers and preserves reorder, duplicate, and authored values", async () => {
        const user = userEvent.setup();
        render(<MemoryRouter><ObjectHarness /></MemoryRouter>);
        const header = screen.getByTestId("objects-card-toggle-0");
        expect(header).toHaveAttribute("aria-expanded", "true");
        await user.click(header);
        expect(header).toHaveAttribute("aria-expanded", "false");
        await user.keyboard(" ");
        expect(header).toHaveAttribute("aria-expanded", "true");

        await user.click(screen.getByTestId("objects-card-down-0"));
        expect(JSON.parse(screen.getByTestId("objects-value").textContent!)).toEqual([
            { title: "Second", detail: "Authored second", metadata: { keep: false } },
            { title: "First", detail: "Authored first", metadata: { keep: true } },
        ]);

        await user.click(screen.getByTestId("objects-card-actions-0"));
        await user.click(await screen.findByTestId("objects-card-dup-0"));
        expect(JSON.parse(screen.getByTestId("objects-value").textContent!)).toHaveLength(3);
        expect(JSON.parse(screen.getByTestId("objects-value").textContent!)[1]).toEqual({ title: "Second", detail: "Authored second", metadata: { keep: false } });
    });

    it("keeps ObjectList removal behind confirmation and preserves the remaining authored object", async () => {
        const user = userEvent.setup();
        render(<MemoryRouter><ObjectHarness /></MemoryRouter>);
        await user.click(screen.getByTestId("objects-card-actions-0"));
        await user.click(await screen.findByTestId("objects-card-remove-0"));
        expect(JSON.parse(screen.getByTestId("objects-value").textContent!)).toHaveLength(2);
        fireEvent.keyDown(await screen.findByTestId("objects-card-remove-0-slide-thumb"), { key: "End" });
        await waitFor(() => expect(JSON.parse(screen.getByTestId("objects-value").textContent!)).toEqual([
            { title: "Second", detail: "Authored second", metadata: { keep: false } },
        ]));
    });

    it("uses a keyboard-safe form-question header and confirms removal without changing payload early", async () => {
        const user = userEvent.setup();
        render(<MemoryRouter><FormHarness /></MemoryRouter>);
        const header = screen.getByTestId("form-question-toggle-0");
        await user.click(header);
        expect(header).toHaveAttribute("aria-expanded", "false");
        await user.keyboard("{Enter}");
        expect(header).toHaveAttribute("aria-expanded", "true");

        await user.click(screen.getByTestId("form-question-actions-0"));
        await user.click(await screen.findByTestId("form-question-remove-0"));
        expect(JSON.parse(screen.getByTestId("form-value").textContent!)).toHaveLength(2);
        fireEvent.keyDown(await screen.findByTestId("form-question-remove-0-slide-thumb"), { key: "End" });
        await waitFor(() => expect(JSON.parse(screen.getByTestId("form-value").textContent!)).toEqual([
            { type: "email", label: "Second question", required: true, options: [] },
        ]));
    });

    it("confirms custom-property removal and keeps unrelated JSON values unchanged", async () => {
        const user = userEvent.setup();
        render(<MemoryRouter><MapHarness /></MemoryRouter>);
        await user.click(screen.getByTestId("map-actions-custom"));
        await user.click(await screen.findByTestId("map-remove-custom"));
        expect(JSON.parse(screen.getByTestId("map-value").textContent!)).toEqual({ keep: "authored", custom: { enabled: true } });
        fireEvent.keyDown(await screen.findByTestId("map-remove-custom-slide-thumb"), { key: "End" });
        await waitFor(() => expect(JSON.parse(screen.getByTestId("map-value").textContent!)).toEqual({ keep: "authored" }));
    });

    it("uses the shared switch for booleans while preserving the boolean value type", async () => {
        const user = userEvent.setup();
        let current: unknown = false;
        render(<JsonValueField value={current} onChange={(next) => { current = next; }} label="Enabled" testId="json-enabled" />);
        const toggle = screen.getByTestId("json-enabled");
        expect(toggle).toHaveAttribute("role", "switch");
        await user.click(toggle);
        expect(current).toBe(true);
        expect(typeof current).toBe("boolean");
    });
});

describe("repeater control strings", () => {
    it("exports distinct English and Indonesian safety copy", () => {
        expect(ADMIN_REPEATER_CONTROLS_STRINGS.en.adminRepeaterActions).toBe("Actions");
        expect(ADMIN_REPEATER_CONTROLS_STRINGS.id.adminRepeaterActions).toBe("Tindakan");
        expect(ADMIN_REPEATER_CONTROLS_STRINGS.en.adminRepeaterRemovePropertyQuestion).not.toBe(ADMIN_REPEATER_CONTROLS_STRINGS.id.adminRepeaterRemovePropertyQuestion);
    });
});
