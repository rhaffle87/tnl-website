// Dashboard + Needs-review queue + Activity log + Maintainer guide.

import { useEffect, useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowUpRight, BookOpen, Calendar, ChevronDown, ClipboardList, Image, Layers, Palette, Plus, ShieldCheck, UserPlus } from "lucide-react";
import { apiGet } from "@/lib/api/api";
import { useMe } from "@/lib/api/hooks";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { AdminCard, AdminErrorBanner, AdminLoadMore, AdminPageHeader, AdminSectionHeader, AdminSelect, IssueList, adminError } from "@/pages/admin/AdminUI";
import { Spinner } from "@/components/site/Primitives";
import type { AuditEntry, DashboardStats, ListResponse, ReviewQueueItem } from "@/lib/types/types";

// Roles allowed to read /admin/audit (mirrors the Activity log nav entry).
const AUDIT_ROLES = ["super_admin", "editor", "registrar", "viewer"] as const;

const DASHBOARD_ROUTE_ROLES: Record<string, string[]> = {
    "/admin/content/posts": ["super_admin", "editor", "contributor", "viewer"],
    "/admin/content/members": ["super_admin", "editor", "contributor", "viewer"],
    "/admin/content/events": ["super_admin", "editor", "contributor", "viewer"],
    "/admin/registrations": ["super_admin", "editor", "registrar"],
    "/admin/inbox": ["super_admin", "editor", "registrar"],
    "/admin/review": ["super_admin", "editor", "contributor", "viewer"],
    "/admin/media": ["super_admin", "editor", "contributor"],
    "/admin/content/collections": ["super_admin", "editor", "contributor", "viewer"],
    "/admin/theme": ["super_admin", "editor"],
    "/admin/guide": ["super_admin", "editor", "contributor", "registrar", "viewer"],
};

function canUseDashboardRoute(role: string | undefined, path: string): boolean {
    return Boolean(role && DASHBOARD_ROUTE_ROLES[path]?.includes(role));
}

function reviewEditorPath(resource: string, id: string): string {
    const normalized = resource.replace(/s$/, "");
    if (normalized === "page") return `/admin/pages?selected=${encodeURIComponent(id)}`;
    const collection = normalized === "publication" ? "publications" : `${normalized}s`;
    return `/admin/content/${collection}/${encodeURIComponent(id)}`;
}

function DashboardActionMenu({ label, actions, primary = false, testId }: {
    label: string;
    actions: { label: string; to: string; icon: typeof Plus }[];
    primary?: boolean;
    testId: string;
}) {
    if (!actions.length) return null;
    return (
        <Menu.Root modal={false}>
            <Menu.Trigger className={`tnl-btn ${primary ? "tnl-btn-primary" : "tnl-btn-outline"} h-9 min-h-9 px-3 text-xs`} data-testid={testId}>
                {primary ? <Plus className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                {label}
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </Menu.Trigger>
            <Menu.Portal>
                <Menu.Positioner align="start" sideOffset={6} collisionPadding={8} positionMethod="fixed" className="z-[80]">
                    <Menu.Popup className="max-h-[var(--available-height)] w-56 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border border-[var(--tnl-border)] bg-[var(--card)] p-1 shadow-lg" data-testid={`${testId}-menu`}>
                        {actions.map(({ label: itemLabel, to, icon: Icon }) => (
                            <Menu.LinkItem key={to} render={<Link to={to} />} closeOnClick label={itemLabel} className="flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-sm text-[var(--tnl-heading)] data-[highlighted]:bg-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--tnl-link)]">
                                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                                {itemLabel}
                            </Menu.LinkItem>
                        ))}
                    </Menu.Popup>
                </Menu.Positioner>
            </Menu.Portal>
        </Menu.Root>
    );
}

export default function AdminDashboard() {
    const t = useAdminT();
    const { data: me } = useMe();
    const canReadAudit = Boolean(me && (AUDIT_ROLES as readonly string[]).includes(me.role));
    const { data, isLoading } = useQuery({
        queryKey: ["admin", "dashboard"],
        queryFn: () => apiGet<DashboardStats>("/admin/dashboard"),
        retry: false,
    });

    const { data: auditData } = useQuery({
        queryKey: ["admin", "recent-audit"],
        queryFn: () => apiGet<{ items: AuditEntry[]; total: number }>("/admin/audit?limit=6"),
        retry: false,
        enabled: canReadAudit,
    });

    const cards = [
        { label: "Published articles", value: data?.published_posts, total: data?.posts, to: "/admin/content/posts", key: "posts" },
        { label: "Members", value: data?.members, to: "/admin/content/members", key: "members" },
        { label: "Open registrations", value: data?.open_events, total: data?.events, to: "/admin/content/events", key: "events" },
        { label: "Registrations", value: data?.registrations, extra: data?.pending_registrations, to: "/admin/registrations", key: "registrations" },
        { label: "New messages", value: data?.new_messages, to: "/admin/inbox", key: "messages" },
        { label: "Needs review", value: data?.needs_review, to: "/admin/review", key: "review" },
    ].filter((card) => canUseDashboardRoute(me?.role, card.to));

    const createActions = [
        { label: t("adminDashboardNewNews"), to: "/admin/content/posts/new", accessPath: "/admin/content/posts", icon: Plus },
        { label: t("adminDashboardNewEvent"), to: "/admin/content/events/new", accessPath: "/admin/content/events", icon: Calendar },
        { label: t("adminDashboardNewMember"), to: "/admin/content/members/new", accessPath: "/admin/content/members", icon: UserPlus },
    ].filter((action) => ["super_admin", "editor", "contributor"].includes(me?.role ?? "") && canUseDashboardRoute(me?.role, action.accessPath));
    const quickActions = [
        { label: t("adminDashboardRegistrations"), to: "/admin/registrations", accessPath: "/admin/registrations", icon: ClipboardList },
        { label: t("adminDashboardUploadMedia"), to: "/admin/media", accessPath: "/admin/media", icon: Image },
        { label: t("adminDashboardSiteColours"), to: "/admin/theme", accessPath: "/admin/theme", icon: Palette },
        { label: t("adminDashboardGuide"), to: "/admin/guide", accessPath: "/admin/guide", icon: BookOpen },
    ].filter((action) => canUseDashboardRoute(me?.role, action.accessPath));

    return (
        <div data-testid="admin-dashboard" className="space-y-6">
            {/* Layer 1: Header + Quick Action Command Bar */}
            <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                <AdminPageHeader
                    title="Dashboard"
                    description={t("adminDashboardDescription")}
                    testId="dashboard-header"
                    className="!mb-0 min-w-0"
                />
                <div className="flex shrink-0 flex-wrap items-center gap-2" data-testid="dashboard-quick-actions">
                    <DashboardActionMenu label={t("adminCreate")} actions={createActions} primary testId="dashboard-create" />
                    <DashboardActionMenu label={t("adminDashboardQuickActions")} actions={quickActions} testId="dashboard-more-actions" />
                    {canUseDashboardRoute(me?.role, "/admin/content/collections") ? (
                        <Link to="/admin/content/collections" className="tnl-btn tnl-btn-outline h-9 min-h-9 px-3 text-xs" data-testid="dashboard-collections">
                            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("adminDashboardCollections")}
                        </Link>
                    ) : null}
                </div>
            </div>

            {/* Layer 2: Metric Cards Grid */}
            {isLoading ? (
                <Spinner label="Loading…" />
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="dashboard-metrics-grid">
                    {cards.map((card) => (
                        <Link
                            key={card.key}
                            to={card.to}
                            className="tnl-card tnl-card-hover p-5 transition-all duration-200"
                            data-testid={`dashboard-card-${card.key}`}
                        >
                            <div className="text-[36px] font-bold leading-none" style={{ color: "var(--tnl-link)" }}>
                                {card.value ?? 0}
                                {typeof card.total === "number" ? (
                                    <span className="text-[16px] font-medium" style={{ color: "var(--tnl-tan-text)" }}>
                                        {" "}
                                        / {card.total}
                                    </span>
                                ) : null}
                            </div>
                            <div className="mt-2 text-sm font-medium text-[var(--tnl-heading)]">{card.label}</div>
                            {typeof card.extra === "number" && card.extra > 0 ? (
                                <div className="mt-1 text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                                    {card.extra} waiting for a decision
                                </div>
                            ) : null}
                        </Link>
                    ))}
                </div>
            )}

            {/* Layer 3: 2-Column Operational Grid */}
            <div className={canReadAudit ? "grid gap-6 lg:grid-cols-2" : "grid gap-6"}>
                {/* Left: Recent Activity Feed (only for roles allowed to read the audit log) */}
                {canReadAudit ? (
                <AdminCard>
                    <div className="flex items-center justify-between">
                        <AdminSectionHeader title="Recent Activity" />
                        <Link to="/admin/audit" className="text-xs font-medium text-[var(--tnl-link)] hover:underline inline-flex items-center gap-1">
                            <span>View all log</span>
                            <ArrowUpRight className="h-3 w-3" />
                        </Link>
                    </div>
                    <div className="mt-4 space-y-3" data-testid="dashboard-recent-activity">
                        {auditData?.items?.length ? (
                            auditData.items.slice(0, 5).map((entry) => (
                                <div key={entry.id} className="flex items-start justify-between gap-3 text-xs border-b border-[var(--tnl-border)] pb-2.5 last:border-0 last:pb-0">
                                    <div className="min-w-0">
                                        <p className="font-medium text-[var(--tnl-heading)] truncate">
                                            {entry.action} <span className="text-[var(--tnl-muted)] font-mono">[{entry.resource}]</span>
                                        </p>
                                        <p className="text-xs text-[var(--tnl-body)] truncate">{entry.actor_email}</p>
                                    </div>
                                    <span className="shrink-0 text-xs text-[var(--tnl-muted)] font-mono">
                                        {new Date(entry.created_at).toLocaleDateString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                                    </span>
                                </div>
                            ))
                        ) : (
                            <p className="text-xs text-[var(--tnl-muted)]">No recent changes recorded.</p>
                        )}
                    </div>
                </AdminCard>
                ) : null}

                {/* Right: Content Health */}
                <div className="space-y-6">
                    <AdminCard>
                        <AdminSectionHeader title="Content Health & Alerts" />
                        <div className="mt-3 space-y-2 text-sm">
                            <div className="flex items-center justify-between text-xs py-1">
                                <span className="text-[var(--tnl-body)]">Registrations:</span>
                                <span className="font-semibold text-[var(--tnl-emerald-text)] tabular-nums">
                                    {data?.registrations ?? 0} total · {data?.open_events ?? 0} open events
                                </span>
                            </div>
                            <div className="flex items-center justify-between text-xs py-1">
                                <span className="text-[var(--tnl-body)]">Needs Review Queue:</span>
                                 <span className="font-medium">
                                    {data?.needs_review ? (
                                        <Link to="/admin/review" className="text-[var(--tnl-warning)] underline">
                                            {data.needs_review} item(s) pending
                                        </Link>
                                    ) : (
                                        <span className="text-[var(--tnl-muted)]">All items passed checks</span>
                                    )}
                                </span>
                            </div>
                            <div className="flex items-center justify-between text-xs py-1">
                                <span className="text-[var(--tnl-body)]">Contact Inbox:</span>
                                <span className="font-medium">
                                    {data?.new_messages ? (
                                        <Link to="/admin/inbox" className="text-[var(--tnl-link)] underline">
                                            {data.new_messages} unread message(s)
                                        </Link>
                                    ) : (
                                        <span className="text-[var(--tnl-muted)]">0 unread</span>
                                    )}
                                </span>
                            </div>
                        </div>
                    </AdminCard>


                </div>
            </div>
        </div>
    );
}

export function ReviewQueuePage() {
    const t = useAdminT();
    const { data, isLoading } = useQuery({
        queryKey: ["admin", "review-queue"],
        queryFn: () => apiGet<ListResponse<ReviewQueueItem>>("/admin/review-queue"),
        retry: false,
    });
    const items = data?.items ?? [];

    return (
        <div data-testid="review-queue-page">
            <AdminPageHeader
                title={t("adminReviewTitle")}
                description={t("adminReviewDescription")}
                testId="review-queue-header"
            />
            {isLoading ? (
                <Spinner label={t("adminLoading")} />
            ) : items.length === 0 ? (
                <AdminCard>
                    <p className="text-sm text-[var(--tnl-body)]" data-testid="review-queue-empty">
                        {t("adminReviewEmpty")}
                    </p>
                </AdminCard>
            ) : (
                <div className="space-y-4">
                    {items.map((item) => (
                        <AdminCard key={`${item.resource}-${item.id}`}>
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <span className="tnl-count-chip">{item.resource}</span>
                                    <h2 className="mt-2 text-[18px] font-bold" data-testid={`review-item-${item.id}`}>
                                        {item.title}
                                    </h2>
                                </div>
                                <Link
                                    to={reviewEditorPath(item.resource, item.id)}
                                    className="tnl-btn tnl-btn-outline h-10 min-h-[40px] text-sm"
                                    data-testid={`review-open-${item.id}`}
                                >
                                    {t("adminReviewOpenAndFix")}
                                </Link>
                            </div>
                            <IssueList issues={item.issues} testId={`review-issues-${item.id}`} />
                        </AdminCard>
                    ))}
                </div>
            )}
        </div>
    );
}

interface AuditVerifyResult {
    checked: number;
    skipped: number;
    ok: boolean;
    broken_at?: { id?: string; seq?: number; reason?: string } | null;
}

export function AuditLogPage() {
    const t = useAdminT();
    const [period, setPeriod] = useState("");
    // Keep the UI's existing 200-row ceiling; the API accepts up to 500.
    const [limit, setLimit] = useState(50);
    const { data, isLoading, error, refetch } = useQuery({
        queryKey: ["admin", "audit", period, limit],
        queryFn: () => apiGet<{ items: AuditEntry[]; total: number }>(`/admin/audit?limit=${limit}${period ? `&period=${period}` : ""}`),
        retry: false,
    });
    const verify = useMutation({
        mutationFn: () => apiGet<AuditVerifyResult>("/admin/audit/verify"),
    });
    useEffect(() => {
        setLimit(50);
    }, [period]);
    const items = data?.items ?? [];
    const total = data?.total ?? items.length;
    const canLoadMore = limit < 200 && items.length < total;
    const canExport = !isLoading && !error && data !== undefined;
    // The anchor download cannot read response headers, so the truncation flag the
    // endpoint sets (X-Audit-Truncated) never reaches the browser. Surface the gap in
    // the UI instead: the export is scoped to `limit`, exactly the rows on screen.
    const exportedRows = Math.min(items.length, limit);
    const truncated = total > exportedRows;

    const verifyBanner = (() => {
        if (verify.error) {
            return { ok: false, text: adminError(verify.error, t("adminAuditVerifyError")) };
        }
        if (!verify.data) return null;
        if (verify.data.ok) {
            return {
                ok: true,
                text: t("adminAuditVerifyOk")
                    .replace("{checked}", String(verify.data.checked))
                    .replace("{skipped}", String(verify.data.skipped)),
            };
        }
        const where = verify.data.broken_at?.seq !== undefined
            ? `#${verify.data.broken_at.seq}`
            : (verify.data.broken_at?.id ?? "?");
        const reason = verify.data.broken_at?.reason ?? "mismatch";
        return {
            ok: false,
            text: t("adminAuditVerifyBroken")
                .replace("{where}", where)
                .replace("{reason}", reason)
                .replace("{checked}", String(verify.data.checked))
                .replace("{skipped}", String(verify.data.skipped)),
        };
    })();

    return (
        <div data-testid="audit-log-page">
            <AdminPageHeader
                title={t("adminActivityLog")}
                description={t("adminAuditDescription")}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => verify.mutate()}
                            disabled={verify.isPending}
                            className="tnl-btn tnl-btn-outline h-10 min-h-[40px] text-sm"
                            data-testid="audit-verify-button"
                        >
                            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                            {t(verify.isPending ? "adminAuditVerifying" : "adminAuditVerify")}
                        </button>
                        <a href={canExport ? `/api/admin/audit/export?${period ? `period=${period}&` : ""}limit=${limit}` : undefined} aria-disabled={!canExport} className="tnl-btn tnl-btn-outline h-10 min-h-[40px] text-sm" data-testid="audit-export-button">
                            {t("adminAuditExport")}
                        </a>
                    </div>
                }
                testId="audit-header"
            />
            {verifyBanner ? (
                <div
                    role={verifyBanner.ok ? "status" : "alert"}
                    data-testid="audit-verify-result"
                    className={`mb-4 rounded-xl border px-4 py-3 text-sm font-medium ${
                        verifyBanner.ok
                            ? "border-[var(--tnl-emerald-text)] bg-[var(--gsm-emerald)]/10 text-[var(--tnl-emerald-text)]"
                            : "border-[var(--tnl-danger-border)] bg-[var(--tnl-danger)]/10 text-[var(--tnl-danger)]"
                    }`}
                >
                    {verifyBanner.text}
                </div>
            ) : null}
            <AdminCard className="mb-6">
                <div className="flex flex-wrap items-center gap-3">
                    <label htmlFor="audit-period-filter" className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--tnl-tan-text)" }}>{t("adminAuditTimeRange")}</label>
                    <AdminSelect
                        id="audit-period-filter"
                        data-testid="audit-period-filter"
                        wrapperClassName="w-auto min-w-[150px]"
                        value={period}
                        onChange={(e) => setPeriod(e.target.value)}
                    >
                        <option value="">{t("adminAuditAllTime")}</option>
                        <option value="hour">{t("adminAuditHour")}</option>
                        <option value="day">{t("adminAuditDay")}</option>
                        <option value="week">{t("adminAuditWeek")}</option>
                        <option value="month">{t("adminAuditMonth")}</option>
                        <option value="year">{t("adminAuditYear")}</option>
                    </AdminSelect>
                    <span className="text-xs" style={{ color: "var(--tnl-tan-text)" }} data-testid="audit-count">
                        {items.length} {t("adminOf")} {total} {total === 1 ? t("adminEventWord") : t("adminEventsWord")}
                    </span>
                </div>
                {truncated ? (
                    <p className="mt-3 text-xs" style={{ color: "var(--tnl-tan-text)" }} data-testid="audit-export-truncated">
                        {t("adminExportTruncatedPrefix")} {exportedRows} {t(limit >= 200 ? "adminAuditAtCap" : "adminExportTruncatedSuffix")}
                    </p>
                ) : null}

            </AdminCard>
            {error ? (
                <AdminErrorBanner
                    message={adminError(error, t("adminAuditLoadError"))}
                    onRetry={() => void refetch()}
                />
            ) : isLoading ? (
                <Spinner label={t("adminLoading")} />
            ) : (
                <AdminCard className="overflow-x-auto">
                    <table className="w-full text-sm" data-testid="audit-table">
                        <thead>
                            <tr className="text-left" style={{ color: "var(--tnl-tan-text)" }}>
                                <th className="pb-2 pr-4 font-semibold">{t("adminAuditWhen")}</th>
                                <th className="pb-2 pr-4 font-semibold">{t("adminAuditWho")}</th>
                                <th className="pb-2 pr-4 font-semibold">{t("adminAuditAction")}</th>
                                <th className="pb-2 font-semibold">{t("adminAuditItem")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((entry) => (
                                <tr key={entry.id} className="border-t" style={{ borderColor: "var(--tnl-border)" }}>
                                    <td className="py-2.5 pr-4 whitespace-nowrap">{new Date(entry.created_at).toLocaleString()}</td>
                                    <td className="py-2.5 pr-4">{entry.actor_email}</td>
                                    <td className="py-2.5 pr-4 font-medium">{entry.action}</td>
                                    <td className="py-2.5">{entry.resource}</td>
                                </tr>
                            ))}
                            {items.length === 0 ? (
                                <tr>
                                    <td colSpan={4} className="py-6 text-center text-[var(--tnl-body)]">
                                        {t("adminAuditEmpty")}
                                    </td>
                                </tr>
                            ) : null}
                        </tbody>
                    </table>
                </AdminCard>
            )}
            {!error && !isLoading && items.length > 0 ? (
                <AdminLoadMore
                    shown={items.length}
                    total={total}
                    hasMore={canLoadMore}
                    onMore={() => setLimit((current) => Math.min(current + 50, 200))}
                />
            ) : null}
        </div>
    );
}

const GUIDE = [
    {
        title: "Add a news article",
        steps: [
            "Open News in the left menu and click “Add new”.",
            "Fill in the title and a one-line summary, then write the article body.",
            "Fill in both the English and Indonesian fields so the language switch works.",
            "Save as a draft first. When you are happy, set Status to Published and save again.",
            "If publishing is refused, read the list of problems shown and fix each one.",
        ],
    },
    {
        title: "Add a member",
        steps: [
            "Open Members and click “Add new”.",
            "Choose the role: lecturer, researcher or assistant.",
            "For assistants, set the batch (for example 2026/2027), the division and the position.",
            "Upload a photo in the Media library first, then paste its link into the photo field — always with a description.",
            "Personal details such as NIM and personal email stay hidden unless you tick the box to show them.",
        ],
    },
    {
        title: "Change the colours",
        steps: [
            "Open Colours & theme.",
            "Adjust any colour. The preview updates immediately and server contrast checks refresh after a short pause.",
            "Click “Save draft” to keep working. “Publish theme” saves and validates the current draft before making it live.",
            "If a pair of colours is too hard to read, publishing is blocked until you fix it.",
            "“Reset to TNL default” puts the original black, tan and dark green back.",
        ],
    },
    {
        title: "Add a widget to a page",
        steps: [
            "Open Pages and click the page you want to change.",
            "Click “Add widget” and pick one from the list.",
            "Use the arrows to move it up or down, the copy icon to duplicate it, and the eye icon to hide it without deleting.",
            "Every change is saved as a version — see Revisions to go back.",
        ],
    },
    {
        title: "Open a registration",
        steps: [
            "Open Events & Programs and create or edit an event.",
            "Set the capacity, the registration open date and the close date.",
            "Build the form by adding fields — name, email, WhatsApp, NIM, and anything else you need.",
            "Publish the event. The public page shows a Register button automatically, and closes it after the close date.",
        ],
    },
    {
        title: "Export registrants",
        steps: [
            "Open Registrations.",
            "Choose the event, and optionally a status such as Accepted.",
            "Click “Export to spreadsheet”. The file opens in Excel or Google Sheets.",
            "Personal data must not be shared outside the laboratory — see the privacy policy.",
        ],
    },
    {
        title: "Add an admin",
        steps: [
            "Open People & access (Super Admin only).",
            "Click “Invite someone”, enter their name, email and role.",
            "They receive a link to set their own password. You never type their password.",
            "To remove access immediately, switch their account to inactive.",
        ],
    },
    {
        title: "Restore an earlier version",
        steps: [
            "Open Pages, then the page you want.",
            "Click “Revisions”.",
            "Find the version by date and who saved it, then click “Restore”.",
            "The current version is saved first, so restoring is always reversible.",
        ],
    },
    {
        title: "Back up the site",
        steps: [
            "Backups are a script on the server: scripts/ops/backup.sh.",
            "It saves the database and the uploaded files, keeping the last 14 days.",
            "Ask the department IT staff to run it nightly with cron.",
            "Restore instructions are in the README under “Backup and restore”.",
        ],
    },
    {
        title: "Hand over Super Admin",
        steps: [
            "Invite the incoming person as a Super Admin and wait for them to set their password.",
            "Walk them through this guide together, and show them the Activity log.",
            "Only then switch your own account to Editor, or ask them to deactivate it.",
            "The system refuses to remove the last active Super Admin, so you cannot lock everyone out.",
        ],
    },
    {
        title: "Deploy an update",
        steps: [
            "The README covers two routes: a Node/Python server behind a reverse proxy, or a static export of the public pages.",
            "After any change to the .env file, the services must be restarted.",
            "The production address is set by PUBLIC_SITE_URL so links and the sitemap stay correct.",
        ],
    },
];

export function MaintainerGuidePage() {
    const t = useAdminT();
    return (
        <div data-testid="maintainer-guide-page">
            <AdminPageHeader
                title={t("adminGuideTitle")}
                description={t("adminGuideDescription")}
                testId="guide-header"
            />
            <div className="grid gap-4 lg:grid-cols-2">
                {GUIDE.map((section, i) => (
                    <AdminCard key={section.title}>
                        <AdminSectionHeader title={section.title} testId={`guide-section-${i}`} />
                        <ol className="mt-3 space-y-2 text-sm text-[var(--tnl-body)]">
                            {section.steps.map((step, j) => (
                                <li key={j} className="flex gap-3">
                                    <span className="font-bold" style={{ color: "var(--tnl-tan)" }}>
                                        {j + 1}
                                    </span>
                                    <span>{step}</span>
                                </li>
                            ))}
                        </ol>
                    </AdminCard>
                ))}
            </div>
        </div>
    );
}
