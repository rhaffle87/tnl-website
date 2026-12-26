// Admin shell: auth guard, categorized dual-scroll layout with viewport-locked shell.
// Independent scroll between sidebar navigation and main content canvas.

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
    ArrowLeft,
    ArrowUpRight,
    CalendarCheck,
    CalendarDays,
    Camera,
    ChevronDown,
    ClipboardCheck,
    ClipboardList,
    Cpu,
    FileStack,
    FolderKanban,
    GraduationCap,
    Handshake,
    Image,
    Inbox,
    KeyRound,
    Layers,
    LayoutDashboard,
    Library,
    LifeBuoy,
    LogOut,
    Menu,
    Moon,
    Newspaper,
    Palette,
    ScrollText,
    Search,
    Settings,
    Sun,
    UserCog,
    Users,
    X,
} from "lucide-react";
import { useMe } from "@/lib/api/hooks";
import { canAccessScope } from "@/lib/auth/rbac";
import { useAdminLocale, useAdminT, type AdminStringKey } from "@/lib/i18n/admin-i18n";
import { useFocusTrap } from "@/lib/a11y/useFocusTrap";
import { useApplyThemeTokens, useThemeMode } from "@/lib/theme/theme";
import { endSession } from "@/lib/api/session";
import { Spinner } from "@/components/site/Primitives";
import { TnlLogo } from "@/components/site/TnlLogo";
import { AdminCommandPalette } from "@/components/admin/AdminCommandPalette";
import type { AuthUser } from "@/lib/types/types";

const ROLE_LABEL_KEYS: Record<AuthUser["role"], AdminStringKey> = {
    super_admin: "adminRoleSuperAdmin",
    editor: "adminRoleEditor",
    contributor: "adminRoleContributor",
    registrar: "adminRoleRegistrar",
    viewer: "adminRoleViewer",
};

export interface NavItem {
    to: string;
    label: string;
    labelKey?: AdminStringKey;
    icon: typeof LayoutDashboard;
    roles: AuthUser["role"][];
    scope?: string;
    end?: boolean;
}

export interface NavGroup {
    id: string;
    label?: string; // undefined for pinned top (Dashboard)
    labelKey?: AdminStringKey;
    items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
    {
        id: "pinned",
        items: [
            { to: "/admin", label: "Dashboard", labelKey: "adminNavDashboard", icon: LayoutDashboard, roles: ["super_admin", "editor", "contributor", "registrar", "viewer"], end: true },
        ],
    },
    {
        id: "content-editorial",
        label: "Content & Editorial",
        labelKey: "adminNavGroupContentEditorial",
        items: [
            { to: "/admin/pages", label: "Pages", labelKey: "adminNavPages", icon: FileStack, roles: ["super_admin", "editor"], scope: "pages" },
            { to: "/admin/content/collections", label: "Collections", labelKey: "adminCollectionsNav", icon: Layers, roles: ["super_admin", "editor", "contributor", "viewer"] },
            { to: "/admin/content/posts", label: "News", labelKey: "adminNavNews", icon: Newspaper, roles: ["super_admin", "editor", "contributor", "viewer"], scope: "posts" },
            { to: "/admin/content/members", label: "Members", labelKey: "adminNavMembers", icon: Users, roles: ["super_admin", "editor", "contributor", "viewer"], scope: "members" },
            { to: "/admin/content/partners", label: "Partners", labelKey: "adminNavPartners", icon: Handshake, roles: ["super_admin", "editor", "contributor", "viewer"], scope: "partners" },
            { to: "/admin/review", label: "Needs review", labelKey: "adminNavNeedsReview", icon: ClipboardCheck, roles: ["super_admin", "editor", "contributor", "viewer"] },
        ],
    },
    {
        id: "academic-events",
        label: "Academic & Events",
        labelKey: "adminNavGroupAcademicEvents",
        items: [
            { to: "/admin/content/events", label: "Events & Programs", labelKey: "adminNavEventsPrograms", icon: CalendarCheck, roles: ["super_admin", "editor", "contributor", "viewer"], scope: "events" },
            { to: "/admin/content/practicum", label: "Training", labelKey: "adminNavTraining", icon: GraduationCap, roles: ["super_admin", "editor", "contributor", "viewer"], scope: "practicum" },
            { to: "/admin/content/projects", label: "Projects", labelKey: "adminNavProjects", icon: FolderKanban, roles: ["super_admin", "editor", "contributor", "viewer"], scope: "projects" },
            { to: "/admin/content/publications", label: "Publications", labelKey: "adminNavPublications", icon: Library, roles: ["super_admin", "editor", "contributor", "viewer"], scope: "publications" },
            { to: "/admin/content/activities", label: "Activities", labelKey: "adminNavActivities", icon: CalendarDays, roles: ["super_admin", "editor", "contributor", "viewer"], scope: "activities" },
            { to: "/admin/content/equipment", label: "Lab equipment", labelKey: "adminNavLabEquipment", icon: Cpu, roles: ["super_admin", "editor", "contributor", "viewer"], scope: "equipment" },
        ],
    },
    {
        id: "operations",
        label: "Operations",
        labelKey: "adminNavGroupOperations",
        items: [
            { to: "/admin/registrations", label: "Registrations", labelKey: "adminNavRegistrations", icon: ClipboardList, roles: ["super_admin", "editor", "registrar"], scope: "registrations" },
            { to: "/admin/inbox", label: "Contact inbox", labelKey: "adminNavContactInbox", icon: Inbox, roles: ["super_admin", "editor", "registrar"], scope: "messages" },
        ],
    },
    {
        id: "media-assets",
        label: "Media & Assets",
        labelKey: "adminNavGroupMedia",
        items: [
            { to: "/admin/media", label: "Media library", labelKey: "adminNavMediaLibrary", icon: Image, roles: ["super_admin", "editor", "contributor"], scope: "media" },
            { to: "/admin/lab-photos", label: "Lab photos", labelKey: "adminNavLabPhotos", icon: Camera, roles: ["super_admin", "editor"], scope: "lab-photos" },
        ],
    },
    {
        id: "appearance-system",
        label: "Appearance & System",
        labelKey: "adminNavGroupAppearanceSystem",
        items: [
            { to: "/admin/theme", label: "Colours & theme", labelKey: "adminNavColoursTheme", icon: Palette, roles: ["super_admin", "editor"], scope: "theme" },
            { to: "/admin/settings", label: "Site settings", labelKey: "adminNavSiteSettings", icon: Settings, roles: ["super_admin", "editor"], scope: "settings" },
            { to: "/admin/users", label: "People & access", labelKey: "adminNavPeopleAccess", icon: UserCog, roles: ["super_admin"] },
            { to: "/admin/api-keys", label: "API keys", labelKey: "adminNavApiKeys", icon: KeyRound, roles: ["super_admin"] },
            { to: "/admin/audit", label: "Activity log", labelKey: "adminNavActivityLog", icon: ScrollText, roles: ["super_admin", "editor", "registrar", "viewer"] },
            { to: "/admin/guide", label: "Maintainer guide", labelKey: "adminNavMaintainerGuide", icon: LifeBuoy, roles: ["super_admin", "editor", "contributor", "registrar", "viewer"] },
        ],
    },
];

const STORAGE_COLLAPSED_KEY = "tnl-admin-nav-collapsed";

function loadCollapsedState(): Record<string, boolean> {
    try {
        const stored = localStorage.getItem(STORAGE_COLLAPSED_KEY);
        return stored ? (JSON.parse(stored) as Record<string, boolean>) : {};
    } catch {
        return {};
    }
}

export default function AdminLayout() {
    useApplyThemeTokens();
    const { isDark, toggleTheme } = useThemeMode();
    const { locale, setLocale } = useAdminLocale();
    const t = useAdminT();
    const { data: user, isLoading, isError } = useMe();
    const location = useLocation();
    const navigate = useNavigate();

    const [searchQuery, setSearchQuery] = useState("");
    const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(loadCollapsedState);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [commandOpen, setCommandOpen] = useState(false);
    const [drawerPath, setDrawerPath] = useState(location.pathname);
    if (drawerPath !== location.pathname) {
        setDrawerPath(location.pathname);
        setMobileOpen(false);
    }

    const mainScrollRef = useRef<HTMLElement>(null);
    const sidebarScrollRef = useRef<HTMLElement>(null);

    // Mobile drawer a11y: focus the panel on open, hand focus back to the toggle on close.
    // On route navigation, move focus to the main landmark instead of the toggle.
    const drawerRef = useRef<HTMLDivElement>(null);
    const menuToggleRef = useRef<HTMLButtonElement>(null);
    const drawerWasOpen = useRef(false);
    const lastPathname = useRef(location.pathname);

    // Shared modal trap: keeps Tab inside the drawer, handles Escape and
    // restores focus to whatever opened it. Declared before the focus effect
    // below so the opener is captured before the panel takes focus.
    useFocusTrap(mobileOpen, drawerRef, { onEscape: () => setMobileOpen(false) });

    useEffect(() => {
        const navigated = lastPathname.current !== location.pathname;
        lastPathname.current = location.pathname;
        if (mobileOpen) {
            drawerRef.current?.focus();
        } else if (drawerWasOpen.current) {
            if (navigated) {
                mainScrollRef.current?.focus({ preventScroll: true });
            } else {
                menuToggleRef.current?.focus();
            }
        }
        drawerWasOpen.current = mobileOpen;
    }, [mobileOpen, location.pathname]);

    useEffect(() => {
        document.title = "TNL Studio";
    }, []);

    // Auto-reset main page scroll to top on navigation
    useEffect(() => {
        if (mainScrollRef.current) {
            if (typeof mainScrollRef.current.scrollTo === "function") {
                mainScrollRef.current.scrollTo({ top: 0, behavior: "instant" });
            }
            mainScrollRef.current.scrollTop = 0;
        }
    }, [location.pathname]);

    // Save collapsed states
    const toggleGroup = (groupId: string) => {
        setCollapsedGroups((prev) => {
            const next = { ...prev, [groupId]: !prev[groupId] };
            try {
                localStorage.setItem(STORAGE_COLLAPSED_KEY, JSON.stringify(next));
            } catch {
                // ignore storage quota issues
            }
            return next;
        });
    };

    const signOut = async () => {
        await endSession();
        navigate("/admin/login", { replace: true });
    };

    // Filter groups by user permissions and search query
    const filteredGroups = useMemo(() => {
        if (!user) return [];
        const query = searchQuery.trim().toLowerCase();

        return NAV_GROUPS.map((group) => {
            // First check RBAC per item
            const allowedItems = group.items.filter(
                (item) => item.roles.includes(user.role) && canAccessScope(user, item.scope),
            );
            // Then search filter
            const matchedItems = query
                ? allowedItems.filter((item) => {
                    const localized = (item.labelKey ? t(item.labelKey) : item.label).toLowerCase();
                    return localized.includes(query) || item.label.toLowerCase().includes(query);
                })
                : allowedItems;

            return {
                ...group,
                items: matchedItems,
                hasAllowedItems: allowedItems.length > 0,
            };
        }).filter((group) => group.items.length > 0);
    }, [user, searchQuery, t]);

    // Auto-scroll active item in sidebar into view
    useEffect(() => {
        if (!sidebarScrollRef.current) return;
        const activeLink = sidebarScrollRef.current.querySelector<HTMLElement>('[data-active="true"]');
        if (activeLink && typeof activeLink.scrollIntoView === "function") {
            const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
            activeLink.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
        }
    }, [location.pathname]);

    if (isLoading) {
        return (
            <div className="flex min-h-svh items-center justify-center bg-[var(--gsm-bg-page)]">
                <Spinner label={t("adminCheckingSignIn")} />
            </div>
        );
    }

    if (isError || !user) {
        return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
    }

    // Determine current active page label for topbar breadcrumb
    const activeItemLabel = (() => {
        for (const group of NAV_GROUPS) {
            for (const item of group.items) {
                const isActive = item.end ? location.pathname === item.to : location.pathname.startsWith(item.to);
                if (isActive) return item.labelKey ? t(item.labelKey) : item.label;
            }
        }
        if (location.pathname.startsWith("/admin/account")) return t("adminSecurityTitle");
        return t("adminStudioSubtitle");
    })();

    // Sidebar Inner Component (Used in both Desktop and Mobile Drawer)
    const renderSidebarContent = (isMobile = false) => (
        <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--gsm-obsidian)] text-white">
            {/* Zone 1: Pinned Brand Header */}
            <div className="shrink-0 border-b border-white/10 px-4 py-3.5 bg-[var(--gsm-obsidian)]">
                <div className="flex items-center justify-between">
                    <Link to="/admin" className="flex min-h-11 min-w-0 items-center gap-2.5" data-testid="admin-logo-link" onClick={() => setMobileOpen(false)}>
                        <TnlLogo variant="light" className="h-8 w-8 shrink-0" />
                        <div>
                            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--tnl-inverse-muted)]">
                                TNL Studio
                            </span>
                            <span className="block text-xs font-semibold text-white/90">
                                {t("adminStudioSubtitle")}
                            </span>
                        </div>
                    </Link>
                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={toggleTheme}
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-white/60 transition-colors hover:bg-white/10 hover:text-white"
                            aria-label={isDark ? t("adminLightMode") : t("adminDarkMode")}
                            title={isDark ? t("adminLightMode") : t("adminDarkMode")}
                            data-testid="admin-theme-toggle-button"
                        >
                            {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
                        </button>
                        {isMobile && (
                            <button
                                type="button"
                                onClick={() => setMobileOpen(false)}
                                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white lg:hidden"
                                aria-label={t("adminCloseNavigation")}
                                data-testid="admin-mobile-drawer-close"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        )}
                    </div>
                </div>

                {/* Quick Menu Search */}
                <div className="relative mt-3">
                    <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--tnl-inverse-muted)]" aria-hidden="true" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={t("adminNavSearchPlaceholder")}
                        className="h-11 w-full rounded-md border border-[var(--tnl-inverse-border)] bg-[var(--tnl-inverse-foreground)]/[0.06] pl-8 pr-11 text-sm text-[var(--tnl-inverse-foreground)] placeholder:text-[var(--tnl-inverse-muted)] transition-colors focus:border-[var(--gsm-emerald)] focus:bg-[var(--tnl-inverse-foreground)]/[0.1] focus:outline-none"
                        aria-label={t("adminNavSearch")}
                        data-testid="admin-nav-search"
                    />
                    {searchQuery ? (
                        <button
                            type="button"
                            onClick={() => setSearchQuery("")}
                            className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-white/60 hover:text-white"
                            aria-label={t("adminClearSearch")}
                            data-testid="admin-nav-search-clear"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    ) : null}
                </div>
            </div>

            {/* Zone 2: Independent Scrollable Navigation */}
            <nav
                ref={sidebarScrollRef}
                data-testid="admin-sidebar-scroll"
                data-lenis-prevent
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pt-3 pb-8 space-y-4 tnl-admin-sidebar-scroll"
                aria-label={t("adminNavigation")}
            >
                {filteredGroups.length === 0 ? (
                    <div className="px-2 py-4 text-center text-xs text-white/65" data-testid="admin-nav-no-results">
                        {t("adminMenuNoResults")}
                    </div>
                ) : (
                    filteredGroups.map((group) => {
                        // Check if group contains current active path
                        const hasActiveRoute = group.items.some((item) =>
                            item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
                        );
                        // Group is forced open if searching or contains active route
                        const isCollapsed = Boolean(searchQuery.trim() ? false : (!hasActiveRoute && collapsedGroups[group.id]));

                        return (
                            <div key={group.id} className="space-y-1" data-testid={`admin-nav-group-${group.id}`}>
                                {group.label ? (
                                    <button
                                        type="button"
                                        onClick={() => toggleGroup(group.id)}
                                        className="group flex min-h-11 w-full items-center justify-between rounded-md px-2 py-2 text-left transition-colors hover:bg-white/[0.04]"
                                        aria-expanded={!isCollapsed}
                                        data-testid={`admin-nav-group-toggle-${group.id}`}
                                    >
                                        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--tnl-inverse-muted)] group-hover:text-[var(--tnl-inverse-foreground)]">
                                            {group.labelKey ? t(group.labelKey) : group.label}
                                        </span>
                                        <ChevronDown
                                            className={`h-3 w-3 text-[var(--tnl-inverse-muted)] transition-transform duration-200 group-hover:text-[var(--tnl-inverse-foreground)] ${
                                                isCollapsed ? "-rotate-90" : "rotate-0"
                                            }`}
                                            aria-hidden="true"
                                        />
                                    </button>
                                ) : null}

                                {!isCollapsed && (
                                    <div className="space-y-0.5">
                                        {group.items.map(({ to, label, labelKey, icon: Icon, end }) => {
                                            const active = end ? location.pathname === to : location.pathname.startsWith(to);
                                            const testId = `admin-nav-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`;
                                            const displayLabel = labelKey ? t(labelKey) : label;
                                            return (
                                                <Link
                                                    key={to}
                                                    to={to}
                                                    onClick={() => setMobileOpen(false)}
                                                    data-active={active}
                                                    aria-current={active ? "page" : undefined}
                                                    className={`flex min-h-11 items-center gap-2.5 rounded-md border-l-2 px-2.5 py-2 text-sm font-medium transition-colors ${
                                                        active
                                                            ? "border-[var(--gsm-emerald)] bg-[var(--gsm-primary)] font-semibold text-white"
                                                            : "border-transparent text-white/70 hover:bg-white/[0.06] hover:text-white"
                                                    }`}
                                                    data-testid={testId}
                                                >
                                                    <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[var(--gsm-emerald)]" : "text-white/50"}`} aria-hidden="true" />
                                                    <span className="truncate">{displayLabel}</span>
                                                </Link>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </nav>

            {/* Zone 3: Pinned Account Footer */}
            <div className="relative z-10 shrink-0 border-t border-[var(--tnl-inverse-border)] px-3.5 py-3 bg-[var(--gsm-obsidian)] shadow-[0_-12px_20px_-10px_color-mix(in_oklab,var(--gsm-obsidian)_85%,transparent)]" data-testid="admin-sidebar-footer">
                {isMobile && (
                    <Link
                        to="/"
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => setMobileOpen(false)}
                        className="mb-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-[var(--tnl-inverse-border)] px-3 py-2 text-sm font-medium text-white/85 transition-colors hover:bg-white/[0.08] hover:text-white"
                        data-testid="admin-drawer-view-site-link"
                    >
                        <span>{t("adminLiveSite")}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </Link>
                )}
                <div className="flex items-center justify-between gap-2">
                    <Link
                        to="/admin/account"
                        onClick={() => setMobileOpen(false)}
                        className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-md px-1 py-1 transition-colors hover:bg-white/[0.06]"
                        title={t("adminSecurityTitle")}
                        data-testid="admin-account-link"
                    >
                        <p className="truncate text-xs font-semibold text-white/90" data-testid="admin-current-user">
                            {user.name}
                        </p>
                        <p className="truncate text-xs text-[var(--tnl-inverse-muted)]">
                            {t(ROLE_LABEL_KEYS[user.role])}
                            {user.divisions.length ? ` · ${user.divisions.join(", ")}` : ""}
                        </p>
                    </Link>
                    <button
                        type="button"
                        onClick={signOut}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-white/60 hover:bg-white/10 hover:text-white transition-colors"
                        title={t("adminSignOut")}
                        aria-label={t("adminSignOut")}
                        data-testid="admin-sign-out-button"
                    >
                        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                </div>

            </div>
        </div>
    );

    return (
        <div
            className="h-dvh w-full overflow-hidden flex bg-[var(--gsm-bg-page)] text-[var(--tnl-body)]"
            data-testid="admin-root-shell"
        >
            <a href="#admin-main" className="tnl-skip-link">{t("adminSkipToContent")}</a>
            {/* Desktop Viewport-Locked Sidebar */}
            <aside
                className="hidden lg:flex w-64 shrink-0 h-full flex-col overflow-hidden border-r border-[var(--tnl-inverse-border)]"
                data-testid="admin-sidebar"
            >
                {renderSidebarContent(false)}
            </aside>

            {/* Mobile Responsive Off-Canvas Drawer */}
            {mobileOpen && (
                <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label={t("adminNavigation")} data-testid="admin-mobile-drawer">
                    {/* Dark Backdrop */}
                    <div
                        className="fixed inset-0 bg-[color-mix(in_oklab,var(--gsm-obsidian)_60%,transparent)] backdrop-blur-[2px] transition-opacity"
                        onClick={() => setMobileOpen(false)}
                        aria-hidden="true"
                        data-testid="admin-mobile-backdrop"
                    />
                    {/* Drawer Content */}
                    <div
                        ref={drawerRef}
                        tabIndex={-1}
                        className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl flex flex-col focus:outline-none"
                    >
                        {renderSidebarContent(true)}
                    </div>
                </div>
            )}

            {/* Main Content Column: 2 Zones (Sticky Top Header + Independent Scrollable Canvas) */}
            <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
                {/* Zone 1: Sticky Top Header Bar */}
                <header
                    className="h-14 shrink-0 flex items-center justify-between gap-1.5 sm:gap-2 border-b px-2 sm:px-4 lg:px-6 bg-[var(--card)] border-[var(--tnl-border)]"
                    data-testid="admin-topbar"
                >
                    <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-3">
                        <button
                            ref={menuToggleRef}
                            type="button"
                            onClick={() => setMobileOpen(true)}
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[var(--tnl-body)] hover:bg-[var(--tnl-surface)] hover:text-[var(--tnl-heading)] lg:hidden border border-[var(--tnl-border)]"
                            aria-label={t("adminOpenNavigation")}
                            data-testid="admin-mobile-menu-toggle"
                        >
                            <Menu className="h-4 w-4" />
                        </button>

                        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                            {location.pathname !== "/admin" &&
                                !/^\/admin\/pages\/[^/]+/.test(location.pathname) &&
                                !/^\/admin\/content\/[^/]+\/[^/]+/.test(location.pathname) && (
                                <button
                                    type="button"
                                    onClick={() => (location.key === "default" ? navigate("/admin") : navigate(-1))}
                                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-[var(--tnl-border)] text-[var(--tnl-body)] transition-colors hover:border-[var(--tnl-link)] hover:bg-[var(--tnl-surface)] hover:text-[var(--tnl-heading)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tnl-link)]"
                                    aria-label={t("adminBackPrevious")}
                                    title={t("adminBack")}
                                    data-testid="admin-back"
                                >
                                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                                </button>
                            )}
                            <span className="hidden sm:inline-block text-xs font-medium text-[var(--tnl-tan-text)]">
                                TNL Studio
                            </span>
                            <span className="hidden sm:inline-block text-xs text-[var(--tnl-border)]">/</span>
                            <span
                                className="line-clamp-2 text-[13px] font-medium leading-tight text-[var(--tnl-heading)] sm:truncate sm:text-sm"
                                title={activeItemLabel}
                                data-testid="admin-header-title"
                            >
                                {activeItemLabel}
                            </span>
                        </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 sm:gap-3">
                        <button
                            type="button"
                            onClick={() => setCommandOpen(true)}
                            className="inline-flex h-11 min-h-11 min-w-11 items-center gap-2 rounded-[var(--tnl-radius-button)] border border-[var(--tnl-border)] bg-[var(--card)] px-2.5 sm:px-3 text-xs font-medium text-[var(--tnl-body)] transition-colors hover:border-[var(--tnl-link)] hover:text-[var(--tnl-heading)]"
                            aria-label={t("adminCmdTitle")}
                            data-testid="admin-command-palette-trigger"
                        >
                            <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span className="hidden md:inline">{t("adminCmdTriggerLabel")}</span>
                            <kbd className="hidden lg:inline-flex items-center rounded border border-[var(--tnl-border)] bg-[var(--tnl-surface-2,var(--muted))] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--tnl-muted)]">
                                Ctrl K
                            </kbd>
                        </button>
                        <button
                            type="button"
                            onClick={() => setLocale(locale === "id" ? "en" : "id")}
                            aria-label={t("adminLocaleToggleLabel")}
                            title={t("adminLocaleToggleLabel")}
                            data-testid="admin-locale-toggle"
                            className="inline-flex h-11 min-h-11 min-w-11 items-center justify-center rounded-[var(--tnl-radius-button)] border border-[var(--tnl-border)] bg-[var(--card)] px-3 text-xs font-bold tracking-wider text-[var(--tnl-heading)] transition-colors hover:border-[var(--tnl-link)] hover:text-[var(--tnl-link)]"
                        >
                            {t("adminLocaleCode")}
                        </button>
                        <Link
                            to="/"
                            target="_blank"
                            rel="noreferrer"
                            className="hidden min-h-11 sm:inline-flex items-center gap-1.5 rounded-[var(--tnl-radius-button)] border border-[var(--tnl-border)] bg-[var(--card)] px-3 text-sm font-medium text-[var(--tnl-heading)] hover:border-[var(--tnl-link)] hover:text-[var(--tnl-link)] transition-colors"
                            data-testid="admin-view-site-link"
                        >
                            <span>{t("adminLiveSite")}</span>
                            <ArrowUpRight className="h-3 w-3" />
                        </Link>
                    </div>
                </header>

                {/* Zone 2: Independent Scrollable Content Canvas */}
                <main
                    id="admin-main"
                    tabIndex={-1}
                    ref={mainScrollRef}
                    data-testid="admin-main-scroll"
                    data-lenis-prevent
                    className="flex-1 min-h-0 overflow-y-auto overscroll-contain focus:outline-none"
                >
                    <div className="tnl-admin-workspace mx-auto w-full max-w-[90rem] p-4 lg:p-6" data-testid="admin-content-canvas">
                        {user.must_change_password && !location.pathname.startsWith("/admin/account") ? (
                            <div
                                role="status"
                                data-testid="admin-first-login-banner"
                                className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--tnl-warning-border)] bg-[var(--tnl-warning-bg)] px-4 py-3 text-sm text-[var(--tnl-warning-ink)]"
                            >
                                <span>{t("adminFirstLoginBanner")}</span>
                                <Link
                                    to="/admin/account?first_login=1"
                                    className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm"
                                >
                                    {t("adminFirstLoginCta")}
                                </Link>
                            </div>
                        ) : null}
                        <Suspense fallback={<div className="py-12"><Spinner label={t("adminLoading")} /></div>}>
                            <Outlet />
                        </Suspense>
                    </div>
                </main>
            </div>
            <AdminCommandPalette
                open={commandOpen}
                onOpenChange={setCommandOpen}
                user={user}
                navGroups={NAV_GROUPS}
            />
        </div>
    );
}
