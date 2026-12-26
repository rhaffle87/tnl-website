import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { AdminActionMenu, type AdminAction } from "@/components/admin/AdminActions";
import { AdminSelect, AdminSwitch, ConfirmButton } from "@/pages/admin/AdminUI";

afterEach(cleanup);

function mount(items: AdminAction[]) {
    render(<MemoryRouter><AdminActionMenu label="Entry actions" items={items} testId="actions" iconOnly /><button type="button">Next control</button></MemoryRouter>);
    return userEvent.setup();
}

describe("shared admin action menus", () => {
    it("supports Enter, arrows, Home/End and Escape with trigger focus restored", async () => {
        const user = mount([{ id: "one", label: "First" }, { id: "two", label: "Second" }, { id: "three", label: "Last" }]);
        const trigger = screen.getByRole("button", { name: "Entry actions" });
        expect(trigger).toHaveAttribute("aria-haspopup", "menu");
        trigger.focus();
        await user.keyboard("{Enter}");
        await waitFor(() => expect(screen.getByRole("menuitem", { name: "First" })).toHaveFocus());
        await user.keyboard("{ArrowDown}");
        expect(screen.getByRole("menuitem", { name: "Second" })).toHaveFocus();
        await user.keyboard("{End}");
        expect(screen.getByRole("menuitem", { name: "Last" })).toHaveFocus();
        await user.keyboard("{ArrowUp}");
        expect(screen.getByRole("menuitem", { name: "Second" })).toHaveFocus();
        await user.keyboard("{Home}{Escape}");
        await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
        expect(trigger).toHaveFocus();
        expect(trigger).toHaveAttribute("aria-expanded", "false");
    });

    it("opens with Space and leaves the menu through Tab", async () => {
        const user = mount([{ id: "one", label: "First" }]);
        screen.getByTestId("actions").focus();
        await user.keyboard(" ");
        await waitFor(() => expect(screen.getByRole("menuitem")).toHaveFocus());
        await user.tab();
        await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
        expect(screen.getByRole("button", { name: "Next control" })).toHaveFocus();
    });

    it("keeps destinations, downloads, and separators while disabling unavailable links", async () => {
        const user = mount([
            { id: "edit", label: "Edit", to: "/admin/content/events/event-1" },
            { id: "qr", label: "QR", href: "/api/admin/registrations/r1/qr", download: "qr-r1.png" },
            { id: "disabled", label: "Unavailable export", href: "/api/export", disabled: true },
            { id: "delete", label: "Delete", danger: true, separatorBefore: true },
        ]);
        await user.click(screen.getByTestId("actions"));
        expect(await screen.findByRole("menuitem", { name: "Edit" })).toHaveAttribute("href", "/admin/content/events/event-1");
        expect(screen.getByRole("menuitem", { name: "QR" })).toHaveAttribute("download", "qr-r1.png");
        expect(screen.getByRole("menuitem", { name: "Unavailable export" })).toHaveAttribute("aria-disabled", "true");
        expect(screen.getByRole("menuitem", { name: "Unavailable export" })).not.toHaveAttribute("href");
        expect(screen.getAllByRole("separator")).toHaveLength(1);
        expect(screen.getByRole("menuitem", { name: "Delete" })).toHaveClass("text-[var(--tnl-danger)]");
    });

    it("focuses Cancel before destructive confirmation and restores the overflow trigger", async () => {
        const remove = vi.fn();
        const user = mount([{ id: "delete", testId: "delete-item", label: "Delete", danger: true, onSelect: remove, confirm: { question: "Delete this entry?", confirmLabel: "Delete entry" } }]);
        const trigger = screen.getByTestId("actions");
        await user.click(trigger);
        await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
        const dialog = await screen.findByRole("dialog", { name: "Delete" });
        expect(remove).not.toHaveBeenCalled();
        await waitFor(() => expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus());
        await user.keyboard("{Escape}");
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
        expect(remove).not.toHaveBeenCalled();
        await waitFor(() => expect(trigger).toHaveFocus());
    });

    it("waits for the mutation and blocks repeated confirmation while pending", async () => {
        let finish!: () => void;
        const remove = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
        const user = mount([{ id: "delete", testId: "delete-item", label: "Delete", danger: true, onSelect: remove, confirm: { question: "Delete this entry?", confirmLabel: "Delete entry" } }]);
        await user.click(screen.getByTestId("actions"));
        await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
        expect(screen.queryByTestId("delete-item-confirm")).not.toBeInTheDocument();
        const thumb = await screen.findByTestId("delete-item-slide-thumb");
        await user.keyboard("{Tab}");
        thumb.focus();
        await user.keyboard("{End}");
        expect(remove).toHaveBeenCalledTimes(1);
        expect(await screen.findByTestId("delete-item-slide-thumb")).toBeDisabled();
        expect(screen.getByTestId("delete-item-cancel")).toBeDisabled();
        await user.keyboard("{Escape}");
        expect(screen.getByRole("dialog")).toBeInTheDocument();
        finish();
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });

    it("keeps failed confirmation open with a retry and no unhandled rejection", async () => {
        const remove = vi.fn().mockRejectedValueOnce(new Error("Server failure")).mockResolvedValueOnce(undefined);
        const user = mount([{ id: "delete", testId: "delete-item", label: "Delete", danger: true, onSelect: remove, confirm: { question: "Delete this entry?", confirmLabel: "Delete entry" } }]);
        await user.click(screen.getByTestId("actions"));
        await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
        const thumb = await screen.findByTestId("delete-item-slide-thumb");
        thumb.focus();
        await user.keyboard("{End}");
        expect(await screen.findByRole("alert")).toHaveTextContent("The action could not be completed. Try again.");
        expect(screen.getByRole("dialog")).toBeInTheDocument();
        const retryThumb = await screen.findByTestId("delete-item-slide-thumb");
        expect(retryThumb).toBeEnabled();
        retryThumb.focus();
        await user.keyboard("{End}");
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
        expect(remove).toHaveBeenCalledTimes(2);
    });

    it("uses the latest parent value when confirming after an upload completes", async () => {
        const change = vi.fn();
        function Field({ uploaded }: { uploaded: boolean }) {
            const rows = [{ id: "a", file_url: uploaded ? "/completed.pdf" : "" }, { id: "b", file_url: "" }];
            return <MemoryRouter><AdminActionMenu label="Entry actions" testId="actions" items={[{
                id: "delete-b", label: "Delete", onSelect: () => change(rows.filter((row) => row.id !== "b")),
                confirm: { question: "Delete B?", confirmLabel: "Delete entry" },
            }]} /></MemoryRouter>;
        }
        const view = render(<Field uploaded={false} />);
        const user = userEvent.setup();
        await user.click(screen.getByTestId("actions"));
        await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
        await screen.findByRole("dialog");
        view.rerender(<Field uploaded />);
        await user.click(screen.getByRole("button", { name: "Delete entry" }));
        await waitFor(() => expect(change).toHaveBeenCalledWith([{ id: "a", file_url: "/completed.pdf" }]));
    });

    it.each(["disabled", "busy", "removed", "menu-disabled"])("does not confirm an action that becomes %s", async (state) => {
        const remove = vi.fn();
        const action: AdminAction = { id: "delete", label: "Delete", onSelect: remove, confirm: { question: "Delete this entry?", confirmLabel: "Delete entry" } };
        const view = render(<MemoryRouter><AdminActionMenu label="Entry actions" testId="actions" items={[action]} /></MemoryRouter>);
        const user = userEvent.setup();
        await user.click(screen.getByTestId("actions"));
        await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
        await screen.findByRole("dialog");
        const items = state === "removed" ? [{ id: "other", label: "Other" }] : [{ ...action, disabled: state === "disabled", busy: state === "busy" }];
        view.rerender(<MemoryRouter><AdminActionMenu label="Entry actions" testId="actions" items={items} disabled={state === "menu-disabled"} /></MemoryRouter>);
        expect(screen.getByRole("button", { name: "Delete entry" })).toBeDisabled();
        await user.click(screen.getByRole("button", { name: "Delete entry" }));
        expect(remove).not.toHaveBeenCalled();
        await user.click(screen.getByRole("button", { name: "Cancel" }));
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });
});

describe("shared admin control consistency", () => {
    it("starts existing destructive confirmations on Cancel and safely closes with Enter", async () => {
        const remove = vi.fn();
        const user = userEvent.setup();
        render(<ConfirmButton label="Delete" question="Delete this entry?" confirmLabel="Delete entry" onConfirm={remove} testId="existing-delete" />);
        await user.click(screen.getByTestId("existing-delete"));
        await waitFor(() => expect(screen.getByTestId("existing-delete-cancel")).toHaveFocus());
        await user.keyboard("{Enter}");
        expect(remove).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.getByTestId("existing-delete")).toHaveFocus());
    });

    it("retains existing confirmation failures for retry instead of rejecting an event handler", async () => {
        const remove = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined);
        const user = userEvent.setup();
        render(<ConfirmButton label="Delete" question="Delete this entry?" confirmLabel="Delete entry" onConfirm={remove} testId="existing-delete" />);
        await user.click(screen.getByTestId("existing-delete"));
        await user.click(screen.getByTestId("existing-delete-confirm"));
        expect(await screen.findByRole("alert")).toHaveTextContent("The action could not be completed. Try again.");
        expect(screen.getByRole("dialog")).toBeInTheDocument();
        await user.click(screen.getByTestId("existing-delete-confirm"));
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
        expect(remove).toHaveBeenCalledTimes(2);
    });

    it("keeps native select and switch behavior inside the standard control targets", async () => {
        const change = vi.fn();
        const toggle = vi.fn();
        const user = userEvent.setup();
        render(<><AdminSelect aria-label="State" defaultValue="draft" onChange={(event) => change(event.target.value)}><option value="draft">Draft</option><option value="published">Published</option></AdminSelect><AdminSwitch label="Published" checked={false} onCheckedChange={toggle} /></>);
        expect(screen.getByRole("combobox")).toHaveClass("min-h-11");
        expect(screen.getByRole("switch")).toHaveClass("h-11", "w-11");
        await user.selectOptions(screen.getByRole("combobox"), "published");
        expect(change).toHaveBeenCalledWith("published");
        await user.click(screen.getByRole("switch"));
        expect(toggle).toHaveBeenCalledWith(true);
    });
});
