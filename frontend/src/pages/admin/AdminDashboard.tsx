// Dashboard + Needs-review queue + Activity log + Maintainer guide.

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ArrowUpRight, BookOpen, Calendar, ClipboardList, Image, Layers, Palette, Plus, Search, ShieldCheck, UserPlus } from "lucide-react";
import { AdminActionMenu, ADMIN_ACTION_BUTTON_CLASS } from "@/components/admin/AdminActions";
import { apiGet, apiPost } from "@/lib/api/api";
import { apiHref } from "@/lib/utils/utils";
import { useMe } from "@/lib/api/hooks";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { AdminCard, AdminErrorBanner, AdminLoadMore, AdminPageHeader, AdminSectionHeader, AdminSelect, AdminStatusBadge, ConfirmButton, IssueList, adminError } from "@/pages/admin/AdminUI";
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
    const singular = normalized === "practicum" || normalized === "equipment";
    const collection = normalized === "publication" ? "publications" : singular ? normalized : `${normalized}s`;
    return `/admin/content/${collection}/${encodeURIComponent(id)}`;
}

export default function AdminDashboard() {
    const t = useAdminT();
    const { data: me } = useMe();
    const canReadAudit = Boolean(me && (AUDIT_ROLES as readonly string[]).includes(me.role));
    const { data, isLoading, isError, error, refetch } = useQuery({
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
        <div data-testid="admin-dashboard" className="space-y-4">
            {/* Layer 1: Header + Quick Action Command Bar */}
            <AdminPageHeader
                    title="Dashboard"
                    description={t("adminDashboardDescription")}
                    testId="dashboard-header"
                    actions={<div className="flex flex-wrap items-center gap-2" data-testid="dashboard-quick-actions">
                    <AdminActionMenu label={t("adminCreate")} items={createActions.map((action) => ({ ...action, id: action.to }))} primary testId="dashboard-create" />
                    <AdminActionMenu label={t("adminDashboardQuickActions")} items={quickActions.map((action) => ({ ...action, id: action.to }))} testId="dashboard-more-actions" />
                    {canUseDashboardRoute(me?.role, "/admin/content/collections") ? (
                        <Link to="/admin/content/collections" className={ADMIN_ACTION_BUTTON_CLASS} data-testid="dashboard-collections">
                            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("adminDashboardCollections")}
                        </Link>
                    ) : null}
                </div>}
            />

            {/* Layer 2: Metric Cards Grid */}
            {isLoading ? (
                <Spinner label="Loading…" />
            ) : isError ? (
                <AdminErrorBanner
                    message={adminError(error, t("adminActionFailed"))}
                    onRetry={() => void refetch()}
                />
            ) : (
                <div className="grid gap-3 sm:auto-rows-fr sm:grid-cols-2 lg:grid-cols-3" data-testid="dashboard-metrics-grid">
                    {cards.map((card) => (
                        <Link
                            key={card.key}
                            to={card.to}
                            className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tnl-focus)]"
                            data-testid={`dashboard-card-${card.key}`}
                        >
                            <AdminCard hoverable className="h-full">
                                <div className="text-3xl font-semibold tabular-nums leading-none text-[var(--tnl-heading)]">
                                    {card.value ?? 0}
                                    {typeof card.total === "number" ? (
                                        <span className="text-sm font-normal text-[var(--tnl-muted)]">
                                            {" "}
                                            / {card.total}
                                        </span>
                                    ) : null}
                                </div>
                                <div className="mt-2 text-sm font-medium text-[var(--tnl-heading)]">{card.label}</div>
                                {typeof card.extra === "number" && card.extra > 0 ? (
                                    <div className="mt-1 text-xs text-[var(--tnl-muted)]">
                                        {card.extra} waiting for a decision
                                    </div>
                                ) : null}
                            </AdminCard>
                        </Link>
                    ))}
                </div>
            )}

            {/* Layer 3: 2-Column Operational Grid */}
            <div className={canReadAudit ? "grid gap-4 lg:grid-cols-2" : "grid gap-4"}>
                {/* Left: Recent Activity Feed (only for roles allowed to read the audit log) */}
                {canReadAudit ? (
                <AdminCard>
                    <AdminSectionHeader
                        title="Recent Activity"
                        actions={
                            <Link to="/admin/audit" className="text-xs font-medium text-[var(--tnl-link)] hover:underline inline-flex items-center gap-1">
                                <span>View all log</span>
                                <ArrowUpRight className="h-3 w-3" />
                            </Link>
                        }
                    />
                    <div className="mt-3 space-y-3" data-testid="dashboard-recent-activity">
                        {auditData?.items?.length ? (
                            auditData.items.slice(0, 5).map((entry) => (
                                <div key={entry.id} className="flex items-start justify-between gap-3 text-xs border-b border-[var(--tnl-border)] pb-2.5 last:border-0 last:pb-0">
                                    <div className="min-w-0">
                                        <p className="font-medium text-[var(--tnl-heading)] truncate">
                                            {entry.action} <span className="text-[var(--tnl-muted)] font-mono">[{entry.resource}]</span>
                                        </p>
                                        <p className="text-xs text-[var(--tnl-body)] truncate">{entry.actor_email}</p>
                                    </div>
                                    <span className="shrink-0 text-xs text-[var(--tnl-muted)] font-mono tabular-nums">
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
                <div className="space-y-4">
                    <AdminCard>
                        <AdminSectionHeader title="Content Health & Alerts" />
                        <div className="mt-3 space-y-2 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1 text-xs">
                                <span className="text-[var(--tnl-body)]">Registrations:</span>
                                <span className="ml-auto text-right font-medium text-[var(--tnl-emerald-text)] tabular-nums">
                                    {data?.registrations ?? 0} total · {data?.open_events ?? 0} open events
                                </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1 text-xs">
                                <span className="text-[var(--tnl-body)]">Needs Review Queue:</span>
                                 <span className="ml-auto text-right font-medium tabular-nums">
                                    {data?.needs_review ? (
                                        canUseDashboardRoute(me?.role, "/admin/review") ? (
                                            <Link to="/admin/review" className="text-[var(--tnl-warning)] underline">
                                                {data.needs_review} item(s) pending
                                            </Link>
                                        ) : (
                                            <span className="text-[var(--tnl-warning)]">
                                                {data.needs_review} item(s) pending
                                            </span>
                                        )
                                    ) : (
                                        <span className="text-[var(--tnl-muted)]">All items passed checks</span>
                                    )}
                                </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1 text-xs">
                                <span className="text-[var(--tnl-body)]">Contact Inbox:</span>
                                <span className="ml-auto text-right font-medium tabular-nums">
                                    {data?.new_messages ? (
                                        canUseDashboardRoute(me?.role, "/admin/inbox") ? (
                                            <Link to="/admin/inbox" className="text-[var(--tnl-link)] underline">
                                                {data.new_messages} unread message(s)
                                            </Link>
                                        ) : (
                                            <span className="text-[var(--tnl-link)]">
                                                {data.new_messages} unread message(s)
                                            </span>
                                        )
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
    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ["admin", "review-queue"],
        queryFn: () => apiGet<ListResponse<ReviewQueueItem>>("/admin/review-queue"),
        retry: false,
    });
    const items = data?.items ?? [];

    return (
        <div className="space-y-4" data-testid="review-queue-page">
            <AdminPageHeader
                title={t("adminReviewTitle")}
                description={t("adminReviewDescription")}
                testId="review-queue-header"
            />
            {isLoading ? (
                <Spinner label={t("adminLoading")} />
            ) : isError ? (
                <AdminErrorBanner
                    message={adminError(error, t("adminActionFailed"))}
                    onRetry={() => void refetch()}
                />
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
                                    <AdminStatusBadge variant="neutral">{item.resource}</AdminStatusBadge>
                                    <h2 className="mt-2 text-base font-semibold text-[var(--tnl-heading)]" data-testid={`review-item-${item.id}`}>
                                        {item.title}
                                    </h2>
                                </div>
                                <Link
                                    to={reviewEditorPath(item.resource, item.id)}
                                    className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm"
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
    const qc = useQueryClient();
    const { data: me } = useMe();
    const isSuperAdmin = me?.role === "super_admin";
    const [period, setPeriod] = useState("");
    const [includeArchived, setIncludeArchived] = useState(false);
    // Keep the UI's existing 200-row ceiling; the API accepts up to 500.
    const [limit, setLimit] = useState(50);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const { data, isLoading, error, refetch } = useQuery({
        queryKey: ["admin", "audit", period, limit, includeArchived],
        queryFn: () => apiGet<{ items: (AuditEntry & { archived_at?: string })[]; total: number }>(`/admin/audit?limit=${limit}${period ? `&period=${period}` : ""}${includeArchived ? "&include_archived=true" : ""}`),
        retry: false,
    });
    const verify = useMutation({
        mutationFn: () => apiGet<AuditVerifyResult>("/admin/audit/verify"),
    });
    const bulkArchive = useMutation({
        mutationFn: (ids: string[]) => apiPost<{ ok: boolean; archived: number }>("/admin/audit/bulk-archive", { ids }),
        onSuccess: (res) => {
            setSelectedIds([]);
            void qc.invalidateQueries({ queryKey: ["admin", "audit"] });
            void qc.invalidateQueries({ queryKey: ["admin", "recent-audit"] });
            verify.reset();
            toast.success(t("adminAuditArchiveSuccess").replace("{count}", String(res.archived)));
        },
        onError: (err) => toast.error(adminError(err, t("adminAuditArchiveError"))),
    });
    const [previousFilter, setPreviousFilter] = useState({ period, includeArchived });
    if (previousFilter.period !== period || previousFilter.includeArchived !== includeArchived) {
        setPreviousFilter({ period, includeArchived });
        setLimit(50);
        setSelectedIds([]);
    }
    const items = data?.items ?? [];
    const total = data?.total ?? items.length;
    const canLoadMore = limit < 200 && items.length < total;
    const canExport = !isLoading && !error && data !== undefined;
    const visibleIds = items.filter((entry) => !entry.archived_at).map((e) => e.id);
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    // The anchor download cannot read response headers, so the truncation flag the
    // endpoint sets (X-Audit-Truncated) never reaches the browser. Surface the gap in
    // the UI instead: the export is scoped to `limit`, exactly the rows on screen.
    const exportedRows = Math.min(items.length, limit);
    const truncated = total > exportedRows;

    const toggleRow = (id: string) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    };

    const toggleAll = () => {
        setSelectedIds((prev) => (allVisibleSelected ? prev.filter((id) => !visibleIds.includes(id)) : [...new Set([...prev, ...visibleIds])]));
    };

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
        <div className="space-y-4" data-testid="audit-log-page">
            <AdminPageHeader
                title={t("adminActivityLog")}
                description={t("adminAuditDescription")}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        {isSuperAdmin && selectedIds.length > 0 ? (
                            <ConfirmButton
                                label={t("adminAuditArchiveSelected").replace("{count}", String(selectedIds.length))}
                                confirmLabel={t("adminConfirm")}
                                question={t("adminAuditArchiveQuestion").replace("{count}", String(selectedIds.length))}
                                onConfirm={async () => { await bulkArchive.mutateAsync(selectedIds); }}
                                disabled={bulkArchive.isPending}
                                variant="primary"
                                testId="audit-bulk-archive-button"
                            />
                        ) : null}
                        <button
                            type="button"
                            onClick={() => verify.mutate()}
                            disabled={verify.isPending}
                            className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm"
                            data-testid="audit-verify-button"
                        >
                            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                            {t(verify.isPending ? "adminAuditVerifying" : "adminAuditVerify")}
                        </button>
                        <a href={canExport ? apiHref(`/admin/audit/export?${period ? `period=${encodeURIComponent(period)}&` : ""}limit=${limit}${includeArchived ? "&include_archived=true" : ""}`) : undefined} aria-disabled={!canExport} className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm" data-testid="audit-export-button">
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
                    className={`rounded-xl border px-4 py-3 text-sm font-medium ${
                        verifyBanner.ok
                            ? "border-[var(--tnl-emerald-text)] bg-[var(--gsm-emerald)]/10 text-[var(--tnl-emerald-text)]"
                            : "border-[var(--tnl-danger-border)] bg-[var(--tnl-danger)]/10 text-[var(--tnl-danger)]"
                    }`}
                >
                    {verifyBanner.text}
                </div>
            ) : null}
            <AdminCard>
                <div className="flex flex-wrap items-center justify-between gap-3">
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
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                        <input type="checkbox" checked={includeArchived} onChange={(event) => setIncludeArchived(event.target.checked)}
                            disabled={bulkArchive.isPending} data-testid="audit-include-archived" />
                        {t("adminAuditIncludeArchived")}
                    </label>
                    <AdminStatusBadge variant="neutral" testId="audit-retention-badge">
                        <ShieldCheck className="mr-1 inline h-3 w-3" aria-hidden="true" />
                        {t("adminAuditEvidenceRetained")}
                    </AdminStatusBadge>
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
                <AdminCard>
                    <div className="cms-content-table-region overflow-x-auto">
                    <table className="cms-content-table w-full min-w-[40rem] text-sm" data-testid="audit-table">
                        <thead>
                            <tr className="text-left text-[var(--tnl-tan-text)]">
                                {isSuperAdmin ? (
                                    <th scope="col" className="w-12 pr-3">
                                        <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                                            <input
                                                type="checkbox"
                                                checked={allVisibleSelected}
                                                onChange={toggleAll}
                                                aria-label="Select all visible audit entries"
                                                data-testid="audit-select-all"
                                                className="h-4 w-4 rounded border-[var(--tnl-border)]"
                                            />
                                        </label>
                                    </th>
                                ) : null}
                                <th scope="col" className="pr-4 font-semibold">{t("adminAuditWhen")}</th>
                                <th scope="col" className="pr-4 font-semibold">{t("adminAuditWho")}</th>
                                <th scope="col" className="pr-4 font-semibold">{t("adminAuditAction")}</th>
                                <th scope="col" className="font-semibold">{t("adminAuditItem")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((entry) => (
                                <tr key={entry.id} className="align-middle">
                                    {isSuperAdmin ? (
                                        <td className="w-12 pr-3">
                                            <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                                                <input
                                                    type="checkbox"
                                                    disabled={Boolean(entry.archived_at) || bulkArchive.isPending}
                                                    checked={selectedIds.includes(entry.id)}
                                                    onChange={() => toggleRow(entry.id)}
                                                    aria-label={`Select audit entry ${entry.id}`}
                                                    data-testid={`audit-select-${entry.id}`}
                                                    className="h-4 w-4 rounded border-[var(--tnl-border)]"
                                                />
                                            </label>
                                        </td>
                                    ) : null}
                                    <td className="pr-4 whitespace-nowrap">{new Date(entry.created_at).toLocaleString()}</td>
                                    <td className="pr-4">{entry.actor_email}</td>
                                    <td className="pr-4 font-medium">{entry.action}{entry.archived_at ? <span className="ml-2 text-xs text-[var(--tnl-muted)]">{t("adminArchived")}</span> : null}</td>
                                    <td>{entry.resource}</td>
                                </tr>
                            ))}
                            {items.length === 0 ? (
                                <tr>
                                    <td colSpan={isSuperAdmin ? 5 : 4} className="py-6 text-center text-[var(--tnl-body)]">
                                        {t("adminAuditEmpty")}
                                    </td>
                                </tr>
                            ) : null}
                        </tbody>
                    </table>
                    </div>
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

interface GuideCardSpec {
    title: string;
    category: "collections" | "content" | "operations";
    role: string;
    summary: string;
    steps: string[];
}

const GUIDE: GuideCardSpec[] = [
    {
        title: "Designing Collections",
        category: "collections",
        role: "Super Admin",
        summary: "Create custom structured content types without writing backend code.",
        steps: [
            "Open Content & Editorial -> Collections and click Create.",
            "Give the collection a human Name and a lowercase URL Key matching [a-z][a-z0-9_-]* (for example: lab_awards).",
            "Define Fields as a JSON array of objects: { \"key\", \"label\", \"type\", \"required\", \"options\" }. Supported types: text, textarea, number, boolean, select, date, url, image, json.",
            "Choose a display template (cards, list, or table), save the schema, then add items below it with Draft -> Publish states.",
            "To render your collection on a public page, open Pages -> Add widget -> Collection list and set {\"collection_key\": \"lab_awards\"} in props.",
        ],
    },
    {
        title: "Building Block Content (Page Builder)",
        category: "collections",
        role: "Editor+",
        summary: "Compose and arrange modular bilingual sections on any system or custom page.",
        steps: [
            "Open Pages, select a page (Home, custom /p/:slug, etc.), and click Add widget to insert a block such as hero, inner_hero, rich_text, stats, numbered_cards, about, carousel, gallery, partners, accordion, timeline, download_list, or collection_list.",
            "Provide both English fields (e.g. heading, title, body) and Indonesian counterparts (heading_id, title_id, body_id) inside Widget settings or Raw JSON so language switching works cleanly.",
            "Use the toolbar arrows to reorder blocks, Duplicate to clone a layout, or the Eye toggle to temporarily hide a section without deleting its data.",
            "Use Save settings per block, Preview Draft before going live, and click Publish when ready. Every save snapshots a revision under Revisions.",
        ],
    },
    {
        title: "Add a news article",
        category: "content",
        role: "Contributor+",
        summary: "Draft, translate, pass quality checks, and publish lab updates.",
        steps: [
            "Open News in the left menu and click Add new.",
            "Fill in the title, a concise summary, and the article body.",
            "Fill in both the English and Indonesian fields so the language switch works cleanly.",
            "Save as Draft first; when quality checks pass, switch Status to Published and save again.",
        ],
    },
    {
        title: "Add a member",
        category: "content",
        role: "Contributor+",
        summary: "Manage lecturers, researchers, active assistants, and alumni profiles.",
        steps: [
            "Open Members and click Add new.",
            "Choose the role: lecturer, researcher, or assistant; for assistants set batch (e.g. 2026/2027), division, and position.",
            "Upload a portrait in Media library or pick an existing asset with descriptive alt text.",
            "Private fields (NIM, personal email, phone) stay redacted on public endpoints unless explicitly enabled.",
        ],
    },
    {
        title: "Open an event & inspect answers",
        category: "content",
        role: "Editor+",
        summary: "Build dynamic registration forms and view participant answers & attachments.",
        steps: [
            "Open Events & Programs, set capacity, registration open/close dates, and build form fields (email accepts Gmail, ITS, or any valid domain).",
            "Publish the event so the public portal at /activity/events/:slug renders the live form automatically.",
            "Open Registrations and pick an event from the dropdown to inspect every submitted answer column directly, or click Answers on any row to preview uploaded proofs.",
            "In Media library, filter by Registrants to browse and preview participant-submitted proof images in a popup.",
        ],
    },
    {
        title: "Change GSM colours & theme",
        category: "collections",
        role: "Editor+",
        summary: "Adjust brand tokens with live WCAG AA/AAA contrast verification.",
        steps: [
            "Open Colours & theme to edit GSM Deep Forest, Emerald, Obsidian, and Accent tokens.",
            "Server contrast checks re-run automatically; publishing is blocked if any pair fails contrast requirements.",
            "Click Save draft while experimenting, or Publish theme to apply tokens sitewide.",
        ],
    },
    {
        title: "People, access & divisions",
        category: "operations",
        role: "Super Admin",
        summary: "Invite team members, scope divisions, and rotate or revoke access.",
        steps: [
            "Open People & access and fill in name, email, role, and division pills under Invite someone.",
            "Invited staff receive an email link to set their own password (requires SMTP configured in backend/.env).",
            "Change roles or deactivate accounts anytime; the system protects the last active Super Admin from accidental lockout.",
        ],
    },
    {
        title: "Activity log & SMTP mail",
        category: "operations",
        role: "Super Admin",
        summary: "Tamper-evident audit trail, evidence-preserving archives, and outbound SMTP setup.",
        steps: [
            "Audit evidence is retained: integrity verification always includes archived records and never rewrites historical hashes.",
            "Super Admins can select audit rows and choose Archive selected. Use Include archived entries to view or export the retained evidence.",
            "Configure outbound mail in backend/.env using SMTP_HOST, SMTP_PORT=587, SMTP_USER, SMTP_PASS (Gmail App Password), and SMTP_FROM, then restart tnl-backend.",
        ],
    },
];

export function MaintainerGuidePage() {
    const t = useAdminT();
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState<"all" | "collections" | "content" | "operations">("all");

    const filtered = GUIDE.filter((section) => {
        if (category !== "all" && section.category !== category) return false;
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
            section.title.toLowerCase().includes(q)
            || section.summary.toLowerCase().includes(q)
            || section.steps.some((s) => s.toLowerCase().includes(q))
        );
    });

    return (
        <div data-testid="maintainer-guide-page" className="space-y-4">
            <AdminPageHeader
                title={t("adminGuideTitle")}
                description={t("adminGuideDescription")}
                testId="guide-header"
            />

            <AdminCard>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[220px] max-w-sm">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--tnl-tan-text)]" aria-hidden="true" />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search handbook topics..."
                            aria-label="Search maintainer guide"
                            className="tnl-field h-11 min-h-11 pl-9 text-sm"
                        />
                    </div>
                    <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-[var(--tnl-border)] bg-[var(--card)] p-1">
                        {[
                            { id: "all", label: "All topics" },
                            { id: "collections", label: "Collections & Blocks" },
                            { id: "content", label: "Content & Events" },
                            { id: "operations", label: "Operations & Security" },
                        ].map((tab) => {
                            const active = category === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setCategory(tab.id as typeof category)}
                                    aria-pressed={active}
                                    className={`inline-flex min-h-11 items-center rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                                        active
                                            ? "bg-[var(--tnl-green)] text-[var(--primary-foreground)]"
                                            : "text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </AdminCard>

            <div className="grid gap-4 lg:grid-cols-2">
                {filtered.map((section, i) => (
                    <AdminCard key={section.title} className="flex flex-col">
                        <div className="flex items-start justify-between gap-3 border-b border-[var(--tnl-border)] pb-3">
                            <div>
                                <h2 className="text-sm font-bold text-[var(--tnl-heading)]" data-testid={`guide-section-${i}`}>
                                    {section.title}
                                </h2>
                                <p className="mt-1 text-xs text-[var(--tnl-body)]">{section.summary}</p>
                            </div>
                            <AdminStatusBadge variant="neutral">{section.role}</AdminStatusBadge>
                        </div>
                        <ol className="mt-4 space-y-2.5 text-sm text-[var(--tnl-body)]">
                            {section.steps.map((step, j) => (
                                <li key={j} className="flex gap-3 leading-relaxed">
                                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--tnl-border)] bg-[var(--tnl-surface-2)] text-[11px] font-bold text-[var(--tnl-tan-text)]">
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
