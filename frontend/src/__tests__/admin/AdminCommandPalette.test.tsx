import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LayoutDashboard, Users } from "lucide-react";
import { AdminCommandPalette } from "@/components/admin/AdminCommandPalette";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";
import { LocaleContext, STRINGS } from "@/lib/i18n/i18n";
import type { AuthUser } from "@/lib/types/types";

const navGroups = [
    {
        id: "main",
        label: "Navigation",
        items: [
            { to: "/admin", label: "Dashboard", icon: LayoutDashboard, roles: ["super_admin", "editor", "contributor", "registrar", "viewer"] as AuthUser["role"][], end: true },
            { to: "/admin/users", label: "People & access", icon: Users, roles: ["super_admin"] as AuthUser["role"][] },
        ],
    },
];

function renderPalette(user: AuthUser, open = true, onOpenChange = vi.fn()) {
    return render(
        <MemoryRouter>
            <LocaleContext value={{ locale: "en", setLocale: vi.fn(), t: (k) => STRINGS.en[k] }}>
                <AdminLocaleProvider>
                    <AdminCommandPalette open={open} onOpenChange={onOpenChange} user={user} navGroups={navGroups} />
                </AdminLocaleProvider>
            </LocaleContext>
        </MemoryRouter>,
    );
}

describe("AdminCommandPalette", () => {
    it("filters navigation commands by role permissions and search query", () => {
        const contributor: AuthUser = {
            id: "u1",
            email: "c@labtnl.site",
            name: "Contributor",
            role: "contributor",
            divisions: ["Academic"],
            active: true,
            totp_enabled: false,
        };
        renderPalette(contributor);
        expect(screen.getByTestId("admin-command-palette")).toBeInTheDocument();
        expect(screen.getByTestId("admin-command-item-nav:/admin")).toBeInTheDocument();
        expect(screen.queryByTestId("admin-command-item-nav:/admin/users")).not.toBeInTheDocument();

        fireEvent.change(screen.getByTestId("admin-command-input"), { target: { value: "dashboard" } });
        expect(screen.getByTestId("admin-command-item-nav:/admin")).toBeInTheDocument();
        expect(screen.queryByTestId("admin-command-item-pref:theme")).not.toBeInTheDocument();
    });

    it("toggles via Ctrl+K keyboard shortcut", () => {
        const onOpenChange = vi.fn();
        const admin: AuthUser = {
            id: "u0",
            email: "admin",
            name: "Admin",
            role: "super_admin",
            divisions: [],
            active: true,
            totp_enabled: false,
        };
        renderPalette(admin, false, onOpenChange);
        fireEvent.keyDown(window, { key: "k", ctrlKey: true });
        expect(onOpenChange).toHaveBeenCalledWith(true);
    });
});
