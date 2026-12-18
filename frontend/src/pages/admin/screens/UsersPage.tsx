import { useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Shield, UserPlus, Users } from "lucide-react";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api/api";
import { useAdminLocale, useAdminT } from "@/lib/i18n/admin-i18n";
import { useFocusTrap } from "@/lib/a11y/useFocusTrap";
import { AdminActionMenu } from "@/components/admin/AdminActions";
import { AdminCard, AdminErrorBanner, AdminLoadMore, AdminPageHeader, AdminSectionHeader, AdminSelect, AdminStatusBadge, adminError } from "@/pages/admin/AdminUI";
import { Spinner } from "@/components/site/Primitives";
import { DivisionSelector } from "@/components/admin/DivisionSelector";
import type { AuthUser, ListResponse } from "@/lib/types/types";

const ROLES = ["super_admin", "editor", "contributor", "registrar", "viewer"] as const;

type AdminT = ReturnType<typeof useAdminT>;

function roleLabel(r: string, t: AdminT): string {
    switch (r) {
        case "super_admin": return t("adminRoleSuperAdmin");
        case "editor": return t("adminRoleEditor");
        case "contributor": return t("adminRoleContributor");
        case "registrar": return t("adminRoleRegistrar");
        case "viewer": return t("adminRoleViewer");
        default: return r.replace("_", " ");
    }
}

function roleSummary(r: string, t: AdminT): string {
    switch (r) {
        case "super_admin": return t("adminUsersRoleDescSuperAdmin");
        case "editor": return t("adminUsersRoleDescEditor");
        case "contributor": return t("adminUsersRoleDescContributor");
        case "registrar": return t("adminUsersRoleDescRegistrar");
        case "viewer": return t("adminUsersRoleDescViewer");
        default: return "";
    }
}

function UsersConfirmDialog({
    title,
    message,
    onAccept,
    onCancel,
}: {
    title: string;
    message: string;
    onAccept: () => void;
    onCancel: () => void;
}) {
    const dialogRef = useRef<HTMLDivElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const descriptionId = useId();
    const t = useAdminT();

    useFocusTrap(true, dialogRef, { onEscape: onCancel, initialFocusRef: cancelRef });

    return (
        <div
            ref={dialogRef}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="users-confirm-title"
            aria-describedby={descriptionId}
            data-testid="confirm-dialog"
        >
            <div className="w-full max-w-md rounded-xl border border-[var(--tnl-border)] bg-[var(--card)] p-6 shadow-xl">
                <h2 id="users-confirm-title" className="text-lg font-semibold text-[var(--tnl-heading)]">{title}</h2>
                <p id={descriptionId} className="mt-2 text-sm text-[var(--tnl-body)]">{message}</p>
                <div className="mt-5 flex flex-wrap justify-end gap-2">
                    <button
                        ref={cancelRef}
                        type="button"
                        onClick={onCancel}
                        className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm"
                        data-testid="confirm-cancel"
                    >
                        {t("adminCancel")}
                    </button>
                    <button
                        type="button"
                        onClick={onAccept}
                        className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm"
                        data-testid="confirm-accept"
                    >
                        {t("adminConfirm")}
                    </button>
                </div>
            </div>
        </div>
    );
}

export function UsersPage() {
    const { locale } = useAdminLocale();
    const loc = locale === "id" ? "id-ID" : "en-GB";
    const t = useAdminT();
    const qc = useQueryClient();
    const { data, isLoading, error, refetch } = useQuery({
        queryKey: ["admin", "users"],
        queryFn: () => apiGet<ListResponse<AuthUser>>("/admin/users"),
        retry: false,
    });
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [role, setRole] = useState("contributor");
    const [divisions, setDivisions] = useState<string[]>([]);
    const [divisionEdits, setDivisionEdits] = useState<Record<string, string[]>>({});
    const [userLimit, setUserLimit] = useState(50);
    const [searchQuery, setSearchQuery] = useState("");
    const [roleFilter, setRoleFilter] = useState("all");
    const [pendingChange, setPendingChange] = useState<{
        id: string;
        name: string;
        label: string;
        patch: Record<string, unknown>;
    } | null>(null);

    const refresh = () => void qc.invalidateQueries({ queryKey: ["admin", "users"] });

    const invite = useMutation({
        mutationFn: () => apiPost<AuthUser>("/admin/users", { name, email, role, divisions }),
        onSuccess: () => {
            setName("");
            setEmail("");
            setDivisions([]);
            refresh();
            toast.success(t("adminUsersInviteSent"));
        },
        onError: (err) => toast.error(adminError(err, t("adminUsersInviteError"))),
    });

    const update = useMutation({
        mutationFn: ({ id, patch }: { id: string; patch: Record<string, unknown> }) => apiPatch<AuthUser>(`/admin/users/${id}`, patch),
    });
    const invitation = useMutation({
        mutationFn: ({ id, revoke }: { id: string; revoke: boolean }) => revoke ? apiDelete(`/admin/users/${id}/invite`) : apiPost(`/admin/users/${id}/invite`, {}),
        onSuccess: () => { refresh(); toast.success(t("adminInviteUpdated")); },
        onError: (err) => toast.error(adminError(err, t("adminInviteError"))),
    });
    const syncMembers = useMutation({
        mutationFn: () => apiPost<{ ok: boolean; linked: number; updated: number; created: number; deactivated: number }>("/admin/users/sync-members", { create_missing: false }),
        onSuccess: (res) => {
            refresh();
            toast.success(
                t("adminUsersSyncDone")
                    .replace("{linked}", String(res.linked))
                    .replace("{updated}", String(res.updated))
                    .replace("{deactivated}", String(res.deactivated)),
            );
        },
        onError: (err) => toast.error(adminError(err, t("adminUsersSyncError"))),
    });

    const users = data?.items ?? [];
    const filteredUsers = users.filter((u) => {
        if (roleFilter !== "all" && u.role !== roleFilter) return false;
        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    });
    const shownUsers = filteredUsers.slice(0, userLimit);
    const activeCount = users.filter((u) => u.active).length;
    const pendingCount = users.filter((u) => u.invite_pending).length;
    const superAdminCount = users.filter((u) => u.role === "super_admin" && u.active).length;

    const applyPendingChange = async () => {
        if (!pendingChange) return;
        const change = pendingChange;
        setPendingChange(null);
        try {
            await update.mutateAsync({ id: change.id, patch: change.patch });
            if ("divisions" in change.patch) {
                setDivisionEdits((current) => {
                    const next = { ...current };
                    delete next[change.id];
                    return next;
                });
            }
            refresh();
            toast.success(t("adminUsersUpdateSuccess").replace("{name}", change.name));
        } catch (err) {
            toast.error(adminError(err, t("adminUsersUpdateError")));
        }
    };

    return (
        <div data-testid="users-page" className="space-y-4">
            <AdminPageHeader
                title={t("adminUsersTitle")}
                description={t("adminUsersDescription")}
                actions={
                    <button
                        type="button"
                        onClick={() => syncMembers.mutate()}
                        disabled={syncMembers.isPending}
                        className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm"
                        data-testid="users-sync-members-button"
                    >
                        {syncMembers.isPending ? t("adminWorking") : t("adminUsersSyncMembers")}
                    </button>
                }
                testId="users-header"
            />

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <AdminCard>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--tnl-tan-text)]">{t("adminUsersTotalAccounts")}</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{users.length}</p>
                </AdminCard>
                <AdminCard>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--tnl-tan-text)]">{t("adminUsersActiveAccounts")}</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--tnl-emerald-text)]">{activeCount}</p>
                </AdminCard>
                <AdminCard>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--tnl-tan-text)]">{t("adminInvitePending")}</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{pendingCount}</p>
                </AdminCard>
                <AdminCard>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--tnl-tan-text)]">{t("adminUsersAdministrators")}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-2xl font-bold tabular-nums">
                        <Shield className="h-5 w-5 text-[var(--tnl-tan-text)]" aria-hidden="true" />
                        {superAdminCount}
                    </p>
                </AdminCard>
            </div>

            <AdminCard>
                <div className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4 text-[var(--tnl-tan-text)]" aria-hidden="true" />
                    <AdminSectionHeader title={t("adminUsersInviteHeading")} description={roleSummary(role, t)} />
                </div>
                <div className="mt-4 grid gap-3 lg:grid-cols-4">
                    <input className="tnl-field" placeholder={t("adminUsersNamePlaceholder")} value={name} onChange={(e) => setName(e.target.value)} aria-label={t("adminUsersColName")} data-testid="invite-name-input" />
                    <input className="tnl-field" placeholder={t("adminUsersEmailPlaceholder")} value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" data-testid="invite-email-input" />
                    <AdminSelect className="h-11 min-h-11" value={role} onChange={(e) => setRole(e.target.value)} aria-label={t("adminUsersColRole")} data-testid="invite-role-select">
                        {ROLES.map((r) => (
                            <option key={r} value={r}>
                                {roleLabel(r, t)}
                            </option>
                        ))}
                    </AdminSelect>
                    <button type="button" onClick={() => invite.mutate()} className="tnl-btn tnl-btn-primary h-11 min-h-11" disabled={!name.trim() || !email.trim() || invite.isPending} data-testid="invite-submit">
                        {t("adminUsersSendInvite")}
                    </button>
                </div>
                <div className="mt-4 border-t border-[var(--tnl-border)] pt-4">
                    <DivisionSelector value={divisions} onChange={setDivisions} />
                </div>
            </AdminCard>

            {error ? (
                <AdminErrorBanner
                    testId="users-list-error"
                    message={adminError(error, t("adminUsersLoadError"))}
                    onRetry={() => void refetch()}
                />
            ) : isLoading ? (
                <Spinner label={t("adminLoading")} />
            ) : users.length === 0 ? (
                <AdminCard>
                    <p className="text-sm text-[var(--tnl-body)]">{t("adminAccountsEmpty")}</p>
                </AdminCard>
            ) : (
                <AdminCard className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--tnl-border)] pb-4">
                        <div className="flex w-full items-center gap-2 sm:w-auto">
                            <Users className="h-4 w-4 shrink-0 text-[var(--tnl-tan-text)]" aria-hidden="true" />
                            <input
                                type="search"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder={t("adminUsersFilterPlaceholder")}
                                aria-label={t("adminUsersFilterAria")}
                                className="tnl-field h-11 min-h-11 w-full text-sm sm:w-64"
                            />
                        </div>
                        <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-[var(--tnl-border)] bg-[var(--card)] p-1">
                            {["all", ...ROLES].map((r) => {
                                const active = roleFilter === r;
                                return (
                                    <button
                                        key={r}
                                        type="button"
                                        onClick={() => setRoleFilter(r)}
                                        aria-pressed={active}
                                        className={`inline-flex min-h-11 items-center rounded-md px-3 py-2 text-xs font-medium capitalize transition-colors ${
                                            active
                                                ? "bg-[var(--tnl-green)] text-[var(--primary-foreground)]"
                                                : "text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"
                                        }`}
                                    >
                                        {r === "all" ? t("adminAll") : roleLabel(r, t)}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {shownUsers.length === 0 ? (
                        <p className="py-4 text-sm text-[var(--tnl-body)]" data-testid="users-empty-filter">
                            {t("adminAccountsNoMatch")}
                        </p>
                    ) : (
                    <div className="cms-content-table-region overflow-x-auto">
                        <table className="cms-content-table w-full min-w-[44rem] text-sm" data-testid="users-table">
                            <thead>
                                <tr className="text-left text-[var(--tnl-tan-text)]">
                                    <th scope="col" className="pr-4 font-semibold">{t("adminUsersColName")}</th>
                                    <th scope="col" className="pr-4 font-semibold">{t("adminUsersColRole")}</th>
                                    <th scope="col" className="pr-4 font-semibold">{t("adminUsersColActive")}</th>
                                    <th scope="col" className="font-semibold">{t("adminUsersColChange")}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {shownUsers.map((user) => {
                                    const initials = user.name.split(/\s+/).map((p) => p[0] || "").join("").slice(0, 2).toUpperCase() || "TN";
                                    const currentDivs = divisionEdits[user.id] ?? user.divisions ?? [];
                                    const dirtyDivs = Boolean(divisionEdits[user.id]);
                                    return (
                                    <tr key={user.id} className="align-top" data-testid={`user-row-${user.id}`}>
                                        <td className="pr-4">
                                            <div className="flex items-start gap-3">
                                                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--tnl-border)] bg-[var(--tnl-surface-2)] text-xs font-bold text-[var(--tnl-heading)]">
                                                    {initials}
                                                </span>
                                                <div className="min-w-0">
                                                    <span className="font-semibold text-[var(--tnl-heading)]">{user.name}</span>
                                                    <span className="block text-xs" style={{ color: "var(--tnl-tan-text)" }}>{user.email}</span>
                                                    <div className="mt-1 flex flex-wrap gap-1.5">
                                                        {user.member_id ? (
                                                            <AdminStatusBadge variant="neutral">
                                                                {t("adminUsersLinkedMember")}
                                                            </AdminStatusBadge>
                                                        ) : null}
                                                        {user.must_change_password ? (
                                                            <AdminStatusBadge variant="warning">
                                                                {t("adminUsersDefaultPassword")}
                                                            </AdminStatusBadge>
                                                        ) : null}
                                                        {user.invite_pending ? (
                                                            <AdminStatusBadge variant="warning">
                                                                {t("adminInvitePending")}{user.invite_expires_at ? ` · ${new Date(user.invite_expires_at).toLocaleString(loc)}` : ""}
                                                            </AdminStatusBadge>
                                                        ) : null}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="pr-4 whitespace-nowrap">
                                            <AdminStatusBadge variant={user.role === "super_admin" ? "published" : "neutral"}>
                                                {roleLabel(user.role, t)}
                                            </AdminStatusBadge>
                                        </td>
                                        <td className="pr-4">
                                            <AdminStatusBadge variant={user.active ? "published" : "warning"}>
                                                {user.active ? t("adminYes") : t("adminNo")}
                                            </AdminStatusBadge>
                                        </td>
                                        <td>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <AdminSelect
                                                    className="h-11 min-h-11"
                                                    value={user.role}
                                                    onChange={(e) => {
                                                        if (e.target.value === user.role) return;
                                                        setPendingChange({
                                                            id: user.id,
                                                            name: user.name,
                                                            label: t("adminUsersConfirmRole")
                                                                .replace("{name}", user.name)
                                                                .replace("{role}", roleLabel(e.target.value, t)),
                                                            patch: { role: e.target.value },
                                                        });
                                                    }}
                                                    aria-label={`${t("adminUsersColRole")}: ${user.name}`}
                                                    data-testid={`user-role-${user.id}`}
                                                >
                                                    {ROLES.map((r) => (
                                                        <option key={r} value={r}>
                                                            {roleLabel(r, t)}
                                                        </option>
                                                    ))}
                                                </AdminSelect>
                                                {dirtyDivs ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPendingChange({ id: user.id, name: user.name, label: `${t("adminDivisionsSave")}: ${user.name}?`, patch: { divisions: currentDivs } })}
                                                        className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm"
                                                    >
                                                        {t("adminDivisionsSave")}
                                                    </button>
                                                ) : null}
                                                <AdminActionMenu
                                                    label={t("adminRowActions").replace("{name}", user.name)}
                                                    testId={`users-actions-${user.id}`}
                                                    iconOnly
                                                    items={[
                                                        {
                                                            id: `user-toggle-${user.id}`,
                                                            label: t(user.active ? "adminUsersDeactivate" : "adminUsersReactivate"),
                                                            testId: `user-toggle-${user.id}`,
                                                            onSelect: () => setPendingChange({
                                                                id: user.id,
                                                                name: user.name,
                                                                label: t(user.active ? "adminUsersConfirmDeactivate" : "adminUsersConfirmReactivate").replace("{name}", user.name),
                                                                patch: { active: !user.active },
                                                            }),
                                                        },
                                                        ...(user.invite_pending ? [
                                                            {
                                                                id: `invite-rotate-${user.id}`,
                                                                label: t("adminInviteRotate"),
                                                                testId: `invite-rotate-${user.id}`,
                                                                disabled: invitation.isPending,
                                                                onSelect: () => { invitation.mutate({ id: user.id, revoke: false }); },
                                                            },
                                                            {
                                                                id: `invite-revoke-${user.id}`,
                                                                label: t("adminInviteRevoke"),
                                                                testId: `invite-revoke-${user.id}`,
                                                                danger: true,
                                                                confirm: { question: t("adminInviteRevokeQuestion"), confirmLabel: t("adminConfirm") },
                                                                onSelect: () => invitation.mutateAsync({ id: user.id, revoke: true }),
                                                            },
                                                        ] : []),
                                                        {
                                                            id: `divisions-save-${user.id}`,
                                                            label: t("adminDivisionsSave"),
                                                            testId: `divisions-save-${user.id}`,
                                                            disabled: !dirtyDivs || update.isPending,
                                                            onSelect: () => setPendingChange({ id: user.id, name: user.name, label: `${t("adminDivisionsSave")}: ${user.name}?`, patch: { divisions: currentDivs } }),
                                                        },
                                                    ]}
                                                />
                                            </div>
                                            <div className="mt-3">
                                                <DivisionSelector
                                                    label={`${t("adminDivisions")}: ${user.name}`}
                                                    value={currentDivs}
                                                    onChange={(next) => setDivisionEdits((current) => ({ ...current, [user.id]: next }))}
                                                />
                                            </div>
                                        </td>
                                    </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    )}
                </AdminCard>
            )}
            {!error && !isLoading && filteredUsers.length > 0 ? (
                <AdminLoadMore
                    shown={shownUsers.length}
                    total={filteredUsers.length}
                    onMore={() => setUserLimit((current) => current + 50)}
                    testId="load-more-users"
                />
            ) : null}
            {pendingChange ? (
                <UsersConfirmDialog
                    title={t("adminUsersConfirmTitle")}
                    message={pendingChange.label}
                    onAccept={() => void applyPendingChange()}
                    onCancel={() => setPendingChange(null)}
                />
            ) : null}
        </div>
    );
}
