import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation } from "react-router-dom";
import { LocaleProvider } from "@/components/site/SiteLayout";
import AdminDashboard from "@/pages/admin/AdminDashboard";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";
import type { AuthUser } from "@/lib/types/types";

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/api/api", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/lib/api/api")>(), apiGet: mocks.get,
}));

let client: QueryClient;
function CurrentPath() {
    return <output data-testid="current-path">{useLocation().pathname}</output>;
}

async function mount(role: AuthUser["role"] = "editor", locale: "en" | "id" = "en") {
    localStorage.setItem("tnl-locale", locale);
    mocks.get.mockImplementation(async (path: string) => {
        if (path === "/auth/me") return { id: "dashboard-test", role, email: "dashboard@example.test", divisions: [] };
        if (path === "/admin/dashboard") return { published_posts: 12, posts: 15, members: 8, open_events: 2, events: 4, registrations: 19, pending_registrations: 1, new_messages: 3, needs_review: 2 };
        if (path.startsWith("/admin/audit")) return { items: [], total: 0 };
        throw new Error(`Unexpected request: ${path}`);
    });
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={["/admin"]}>
                <LocaleProvider><AdminLocaleProvider><AdminDashboard /><CurrentPath /></AdminLocaleProvider></LocaleProvider>
            </MemoryRouter>
        </QueryClientProvider>,
    );
    await screen.findByTestId("dashboard-more-actions");
    return userEvent.setup();
}

beforeEach(() => { mocks.get.mockReset(); localStorage.clear(); });
afterEach(() => { cleanup(); client?.clear(); });

describe("Dashboard action groups", () => {
    it("reduces eight editor shortcuts to two menus and Collections while keeping metrics", async () => {
        await mount();
        const bar = screen.getByTestId("dashboard-quick-actions");
        expect(within(bar).getAllByRole("button")).toHaveLength(2);
        expect(within(bar).getAllByRole("link")).toHaveLength(1);
        expect(within(bar).getByRole("link", { name: "Collections" })).toHaveAttribute("href", "/admin/content/collections");
        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
        expect(screen.queryByText("New News")).not.toBeInTheDocument();
        expect(within(screen.getByTestId("dashboard-metrics-grid")).getAllByRole("link")).toHaveLength(6);
        expect(screen.getByTestId("dashboard-card-posts")).toHaveTextContent("12 / 15");
    });

    it("supports arrow-key menu navigation, Escape and focus return", async () => {
        const user = await mount();
        const trigger = screen.getByTestId("dashboard-create");
        trigger.focus();
        await user.keyboard("{ArrowDown}");
        const first = await screen.findByRole("menuitem", { name: "New News" });
        await waitFor(() => expect(first).toHaveFocus());
        await user.keyboard("{ArrowDown}");
        expect(screen.getByRole("menuitem", { name: "New Event" })).toHaveFocus();
        await user.keyboard("{Escape}");
        await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
        expect(trigger).toHaveFocus();
        expect(trigger).toHaveAttribute("aria-expanded", "false");
    });

    it("retains all create destinations and closes the menu on navigation", async () => {
        const user = await mount();
        await user.click(screen.getByTestId("dashboard-create"));
        const menu = await screen.findByRole("menu");
        expect(within(menu).getByRole("menuitem", { name: "New News" })).toHaveAttribute("href", "/admin/content/posts/new");
        expect(within(menu).getByRole("menuitem", { name: "New Event" })).toHaveAttribute("href", "/admin/content/events/new");
        await user.click(within(menu).getByRole("menuitem", { name: "New Member" }));
        expect(screen.getByTestId("current-path")).toHaveTextContent("/admin/content/members/new");
        await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    });

    it("retains all secondary destinations and dismisses on outside interaction", async () => {
        const user = await mount();
        const trigger = screen.getByTestId("dashboard-more-actions");
        await user.click(trigger);
        const menu = await screen.findByRole("menu");
        for (const [name, path] of [
            ["Registrations Desk", "/admin/registrations"], ["Upload Media", "/admin/media"],
            ["Site colours", "/admin/theme"], ["Maintainer guide", "/admin/guide"],
        ]) expect(within(menu).getByRole("menuitem", { name })).toHaveAttribute("href", path);
        await user.click(screen.getByRole("heading", { name: "Dashboard" }));
        await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
        expect(trigger).toHaveAttribute("aria-expanded", "false");
    });

    it.each([
        ["super_admin", true, true, ["Registrations Desk", "Upload Media", "Site colours", "Maintainer guide"]],
        ["editor", true, true, ["Registrations Desk", "Upload Media", "Site colours", "Maintainer guide"]],
        ["contributor", true, true, ["Upload Media", "Maintainer guide"]],
        ["registrar", false, false, ["Registrations Desk", "Maintainer guide"]],
        ["viewer", false, true, ["Maintainer guide"]],
    ] as const)("shows only permitted actions for %s", async (role, create, collections, options) => {
        const user = await mount(role);
        expect(Boolean(screen.queryByTestId("dashboard-create"))).toBe(create);
        expect(Boolean(screen.queryByTestId("dashboard-collections"))).toBe(collections);
        await user.click(screen.getByTestId("dashboard-more-actions"));
        const menu = await screen.findByRole("menu");
        expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual(options);
    });

    it("translates menu controls and options into Indonesian", async () => {
        const user = await mount("editor", "id");
        expect(screen.getByTestId("dashboard-create")).toHaveTextContent("Buat");
        expect(screen.getByTestId("dashboard-more-actions")).toHaveTextContent("Aksi cepat");
        expect(screen.getByTestId("dashboard-collections")).toHaveTextContent("Koleksi");
        await user.click(screen.getByTestId("dashboard-create"));
        expect(await screen.findByRole("menuitem", { name: "Berita baru" })).toBeInTheDocument();
        expect(screen.getByRole("menuitem", { name: "Acara baru" })).toBeInTheDocument();
        expect(screen.getByRole("menuitem", { name: "Anggota baru" })).toBeInTheDocument();
    });
});
