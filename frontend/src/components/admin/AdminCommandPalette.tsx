import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, Calendar, Globe, Moon, Plus, Search, Sun, UserPlus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { canAccessScope } from "@/lib/auth/rbac";
import { useAdminLocale, useAdminT } from "@/lib/i18n/admin-i18n";
import { useThemeMode } from "@/lib/theme/theme";
import type { AuthUser } from "@/lib/types/types";
import type { NavGroup } from "@/pages/admin/AdminLayout";

interface CommandEntry {
    id: string;
    label: string;
    group: string;
    keywords?: string;
    icon: typeof Search;
    run: () => void;
    shortcut?: string;
}

export function AdminCommandPalette({
    open,
    onOpenChange,
    user,
    navGroups,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    user: AuthUser;
    navGroups: NavGroup[];
}) {
    const navigate = useNavigate();
    const { locale, setLocale } = useAdminLocale();
    const { isDark, toggleTheme } = useThemeMode();
    const t = useAdminT();
    const inputRef = useRef<HTMLInputElement>(null);
    const [query, setQuery] = useState("");
    const [activeIndex, setActiveIndex] = useState(0);

    // Reset query whenever dialog opens
    const [prevOpen, setPrevOpen] = useState(open);
    if (open !== prevOpen) {
        setPrevOpen(open);
        if (open) {
            setQuery("");
            setActiveIndex(0);
        }
    }

    // Global Ctrl+K / Cmd+K shortcut
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                onOpenChange(!open);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [open, onOpenChange]);

    const commands = useMemo<CommandEntry[]>(() => {
        const list: CommandEntry[] = [];
        for (const group of navGroups) {
            const groupLabel = group.labelKey ? t(group.labelKey) : group.label || t("adminCmdGroupNavigate");
            for (const item of group.items) {
                if (!item.roles.includes(user.role) || !canAccessScope(user, item.scope)) continue;
                list.push({
                    id: `nav:${item.to}`,
                    label: item.labelKey ? t(item.labelKey) : item.label,
                    group: groupLabel,
                    keywords: `${item.label} ${item.to}`,
                    icon: item.icon,
                    run: () => navigate(item.to),
                });
            }
        }

        const canCreate = ["super_admin", "editor", "contributor"].includes(user.role);
        if (canCreate) {
            if (canAccessScope(user, "posts")) {
                list.push({
                    id: "act:new-post",
                    label: t("adminDashboardNewNews"),
                    group: t("adminCmdGroupActions"),
                    keywords: "new create news post artikel berita baru",
                    icon: Plus,
                    run: () => navigate("/admin/content/posts/new"),
                });
            }
            if (canAccessScope(user, "events")) {
                list.push({
                    id: "act:new-event",
                    label: t("adminDashboardNewEvent"),
                    group: t("adminCmdGroupActions"),
                    keywords: "new create event acara baru",
                    icon: Calendar,
                    run: () => navigate("/admin/content/events/new"),
                });
            }
            if (canAccessScope(user, "members")) {
                list.push({
                    id: "act:new-member",
                    label: t("adminDashboardNewMember"),
                    group: t("adminCmdGroupActions"),
                    keywords: "new create member anggota baru",
                    icon: UserPlus,
                    run: () => navigate("/admin/content/members/new"),
                });
            }
        }

        list.push(
            {
                id: "pref:theme",
                label: isDark ? t("adminLightMode") : t("adminDarkMode"),
                group: t("adminCmdGroupPreferences"),
                keywords: "theme dark light mode tema gelap terang",
                icon: isDark ? Sun : Moon,
                run: () => toggleTheme(),
            },
            {
                id: "pref:locale",
                label: t("adminCmdSwitchLocale"),
                group: t("adminCmdGroupPreferences"),
                keywords: "language locale bahasa english indonesia en id",
                icon: Globe,
                run: () => setLocale(locale === "id" ? "en" : "id"),
            },
            {
                id: "link:live-site",
                label: t("adminLiveSite"),
                group: t("adminCmdGroupPreferences"),
                keywords: "public live site open website situs publik",
                icon: ArrowUpRight,
                run: () => {
                    window.open("/", "_blank", "noopener,noreferrer");
                },
            },
        );
        return list;
    }, [navGroups, user, t, navigate, isDark, toggleTheme, locale, setLocale]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return commands;
        return commands.filter(
            (c) =>
                c.label.toLowerCase().includes(q) ||
                c.group.toLowerCase().includes(q) ||
                (c.keywords ?? "").toLowerCase().includes(q),
        );
    }, [commands, query]);

    const safeActive = filtered.length ? Math.min(activeIndex, filtered.length - 1) : 0;

    const execute = (entry: CommandEntry | undefined) => {
        if (!entry) return;
        onOpenChange(false);
        entry.run();
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                size="lg"
                showCloseButton={false}
                initialFocus={inputRef}
                className="overflow-hidden p-0 gap-0"
                data-testid="admin-command-palette"
            >
                <DialogTitle className="sr-only">{t("adminCmdTitle")}</DialogTitle>
                <DialogDescription className="sr-only">{t("adminCmdDescription")}</DialogDescription>

                <div className="flex items-center gap-2.5 border-b border-[var(--tnl-border)] px-4 py-3">
                    <Search className="h-4 w-4 shrink-0 text-[var(--tnl-muted)]" aria-hidden="true" />
                    <input
                        ref={inputRef}
                        type="text"
                        role="combobox"
                        aria-expanded="true"
                        aria-controls="admin-command-listbox"
                        aria-activedescendant={filtered[safeActive] ? `cmd-opt-${filtered[safeActive].id}` : undefined}
                        aria-label={t("adminCmdTitle")}
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setActiveIndex(0);
                        }}
                        onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing) return;
                            if (e.key === "ArrowDown") {
                                e.preventDefault();
                                setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
                            } else if (e.key === "ArrowUp") {
                                e.preventDefault();
                                setActiveIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
                            } else if (e.key === "Enter") {
                                e.preventDefault();
                                execute(filtered[safeActive]);
                            }
                        }}
                        placeholder={t("adminCmdPlaceholder")}
                        className="w-full bg-transparent text-sm text-[var(--tnl-heading)] placeholder:text-[var(--tnl-muted)] focus:outline-none"
                        data-testid="admin-command-input"
                    />
                    <kbd className="hidden sm:inline-flex shrink-0 items-center rounded border border-[var(--tnl-border)] bg-[var(--tnl-surface-2,var(--muted))] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--tnl-muted)]">
                        Esc
                    </kbd>
                </div>

                <ul
                    id="admin-command-listbox"
                    role="listbox"
                    aria-label={t("adminCmdTitle")}
                    className="max-h-[min(60vh,24rem)] overflow-y-auto overscroll-contain p-2 space-y-0.5"
                >
                    {filtered.length === 0 ? (
                        <li className="px-3 py-8 text-center text-sm text-[var(--tnl-muted)]" role="option" aria-selected="false">
                            {t("adminCmdEmpty")}
                        </li>
                    ) : (
                        filtered.map((entry, idx) => {
                            const Icon = entry.icon;
                            const isSelected = idx === safeActive;
                            return (
                                <li key={entry.id} role="option" id={`cmd-opt-${entry.id}`} aria-selected={isSelected}>
                                    <button
                                        type="button"
                                        onMouseEnter={() => setActiveIndex(idx)}
                                        onClick={() => execute(entry)}
                                        className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                                            isSelected
                                                ? "bg-[color-mix(in_srgb,var(--gsm-primary)_14%,var(--card))] text-[var(--tnl-heading)]"
                                                : "text-[var(--tnl-body)] hover:bg-[var(--tnl-surface-2,var(--muted))]"
                                        }`}
                                        data-testid={`admin-command-item-${entry.id}`}
                                    >
                                        <Icon className="h-4 w-4 shrink-0 text-[var(--tnl-tan-text)]" aria-hidden="true" />
                                        <span className="min-w-0 flex-1 truncate font-medium">{entry.label}</span>
                                        <span className="shrink-0 text-[11px] font-mono text-[var(--tnl-muted)]">{entry.group}</span>
                                    </button>
                                </li>
                            );
                        })
                    )}
                </ul>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--tnl-border)] bg-[var(--tnl-surface)] px-4 py-2 text-[11px] text-[var(--tnl-muted)]">
                    <span>{t("adminCmdHint")}</span>
                    <span className="font-mono">Ctrl / ⌘ + K</span>
                </div>
            </DialogContent>
        </Dialog>
    );
}
