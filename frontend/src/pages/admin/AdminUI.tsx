// Shared admin UI helpers: page header, cards, quality-issue list, confirm dialog.

import { useId, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Info, TriangleAlert } from "lucide-react";
import { ApiError } from "@/lib/api/api";
import { useAdminT, type AdminStringKey } from "@/lib/i18n/admin-i18n";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils/utils";
import type { QualityIssue } from "@/lib/types/types";
import "@/components/admin/admin-editorial.css";

export function adminError(err: unknown, fallback: string): string {
    if (err instanceof ApiError) {
        const detail = (err.body as { detail?: unknown })?.detail;
        if (typeof detail === "string") return detail;
        if (detail && typeof detail === "object" && typeof (detail as { message?: string }).message === "string") {
            return (detail as { message: string }).message;
        }
        if (Array.isArray(detail) && detail.length && typeof detail[0]?.msg === "string") {
            return `${detail[0].loc?.slice(-1)[0] ?? "Field"}: ${detail[0].msg}`;
        }
    }
    return fallback;
}

export function issuesFromError(err: unknown): QualityIssue[] {
    if (err instanceof ApiError) {
        const detail = (err.body as { detail?: { issues?: QualityIssue[] } })?.detail;
        if (detail && typeof detail === "object" && Array.isArray(detail.issues)) return detail.issues;
    }
    return [];
}

// ---------------------------------------------------------------------------
// Design-system v2 primitives
// ---------------------------------------------------------------------------

/** The one card surface. Theme-aware, rounded-xl, hairline border, distinct from page canvas. */
export function AdminCard({
    children,
    className = "",
    testId,
    hoverable = false,
}: {
    children: ReactNode;
    className?: string;
    testId?: string;
    hoverable?: boolean;
}) {
    return (
        <div
            className={cn(
                "min-w-0 rounded-xl border border-[var(--tnl-border)] bg-[var(--card)] p-4 shadow-xs",
                hoverable && "transition-[border-color,box-shadow] duration-150 hover:border-[var(--tnl-tan)] hover:shadow-sm",
                className,
            )}
            data-testid={testId}
            data-admin-card=""
        >
            {children}
        </div>
    );
}

/** Compact section heading with optional description, hint, and actions. */
export function AdminSectionHeader({
    title,
    description,
    hint,
    actions,
    className = "",
    testId,
}: {
    title: ReactNode;
    description?: ReactNode;
    hint?: string;
    actions?: ReactNode;
    className?: string;
    testId?: string;
}) {
    return (
        <div className={cn("flex flex-wrap items-start justify-between gap-3", className)} data-testid={testId}>
            <div className="min-w-0">
                <h2 className="text-balance text-base font-semibold leading-6 text-[var(--tnl-heading)]">{title}</h2>
                {description ? <p className="mt-1 text-pretty text-xs leading-5 text-[var(--tnl-muted)]">{description}</p> : null}
                {hint ? <p className="mt-1 text-pretty text-xs leading-5 text-[var(--tnl-tan-text)]">{hint}</p> : null}
            </div>
            {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
    );
}

/** Top-of-page title with a description and a right-aligned action slot. */
export function AdminPageHeader({
    title,
    description,
    actions,
    testId,
    className = "",
}: {
    title: string;
    description?: string;
    actions?: ReactNode;
    testId?: string;
    className?: string;
}) {
    return (
        <div
            className={cn("flex min-w-0 flex-wrap items-start justify-between gap-3 pb-1", className)}
            data-admin-header=""
            data-testid={testId}
        >
            <div className="min-w-0 flex-[1_1_16rem]">
                <h1 className="text-balance text-2xl font-semibold leading-tight text-[var(--tnl-heading)]">{title}</h1>
                {description ? <p className="mt-1.5 max-w-2xl text-pretty text-sm leading-normal text-[var(--tnl-muted)]">{description}</p> : null}
            </div>
            {actions ? <div className="flex min-w-0 max-w-full flex-wrap items-center justify-start gap-2 sm:ml-auto sm:justify-end [&_.tnl-btn]:h-11 [&_.tnl-btn]:min-h-11 [&_.tnl-btn]:rounded-[var(--tnl-radius-button)] [&_.tnl-btn]:px-3 [&_.tnl-btn]:text-sm">{actions}</div> : null}
        </div>
    );
}

/** Backwards-compatible page header — older screens import `AdminHeader`. */
export function AdminHeader({
    title,
    help,
    actions,
    testId,
}: {
    title: string;
    help?: string;
    actions?: ReactNode;
    testId?: string;
}) {
    return <AdminPageHeader title={title} description={help} actions={actions} testId={testId} />;
}

/** Backwards-compatible card surface — older screens import `Panel`. */
export function Panel({ children, className = "", testId }: { children: ReactNode; className?: string; testId?: string }) {
    return <AdminCard className={className} testId={testId}>{children}</AdminCard>;
}

// The toggle and select primitives live in components/admin/controls.tsx so the
// media picker and the structured repeaters can share them; re-exported here so
// every existing `from "@/pages/admin/AdminUI"` import keeps working.
export { AdminSelect, AdminSwitch } from "@/components/admin/controls";

const SEVERITY: Record<string, { Icon: typeof Info; color: string; label: AdminStringKey }> = {
    error: { Icon: AlertTriangle, color: "var(--tnl-danger)", label: "adminMustFix" },
    warning: { Icon: TriangleAlert, color: "var(--tnl-warning)", label: "adminWorthChecking" },
    info: { Icon: Info, color: "var(--tnl-info)", label: "adminSuggestion" },
};

export function IssueList({ issues, testId }: { issues: QualityIssue[]; testId?: string }) {
    const t = useAdminT();
    if (!issues.length) return null;
    return (
        <ul className="space-y-2" data-testid={testId ?? "quality-issue-list"}>
            {issues.map((issue, i) => {
                const spec = SEVERITY[issue.severity] ?? SEVERITY.info;
                return (
                    <li
                        key={`${issue.code}-${i}`}
                        className="flex gap-3 rounded-lg border px-4 py-3 text-sm"
                        style={{ borderColor: "var(--tnl-border)" }}
                        data-testid={`quality-issue-${issue.code}`}
                    >
                        <spec.Icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: spec.color }} aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                            <p className="font-medium [overflow-wrap:anywhere]">{issue.message}</p>
                            <p className="mt-0.5 text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                                {t(spec.label)}
                                {issue.field ? ` · ${issue.field}` : ""}
                                {issue.hint ? ` · ${issue.hint}` : ""}
                            </p>
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}

export function ConfirmButton({
    label,
    confirmLabel,
    question,
    onConfirm,
    testId,
    variant = "destructive",
    disabled = false,
}: {
    label: string;
    confirmLabel: string;
    question: string;
    onConfirm: () => void | Promise<void>;
    testId: string;
    variant?: "destructive" | "primary";
    disabled?: boolean;
}) {
    const t = useAdminT();
    const [asking, setAsking] = useState(false);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");
    const pendingRef = useRef(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const questionId = useId();

    const close = () => {
        setAsking(false);
        requestAnimationFrame(() => triggerRef.current?.focus());
    };

    const accept = async () => {
        if (pendingRef.current) return;
        pendingRef.current = true;
        setPending(true);
        setError("");
        try {
            await onConfirm();
            close();
        } catch (err) {
            setError(adminError(err, t("adminActionFailed")));
        } finally {
            pendingRef.current = false;
            setPending(false);
        }
    };

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                disabled={disabled}
                onClick={() => { setError(""); setAsking(true); }}
                className="tnl-btn tnl-btn-outline h-11 min-h-11 min-w-11 px-3 text-sm"
                style={
                    variant === "destructive"
                        ? { borderColor: "var(--tnl-danger-border)", color: "var(--tnl-danger)" }
                        : { borderColor: "var(--tnl-border)" }
                }
                data-testid={testId}
            >
                {label}
            </button>
            <Dialog open={asking} onOpenChange={(next) => { if (!next && !pendingRef.current) close(); }}>
                <DialogContent
                    size="sm"
                    aria-modal="true"
                    aria-labelledby={questionId}
                    initialFocus={cancelRef}
                    className="p-5 sm:p-6"
                >
                    <DialogHeader>
                        <DialogTitle id={questionId} className="text-base font-semibold leading-snug text-[var(--tnl-heading)]">
                            {question}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-[var(--tnl-muted)]">
                            {label}
                        </DialogDescription>
                    </DialogHeader>
                    {error ? <p role="alert" className="text-sm text-[var(--tnl-danger)]">{error}</p> : null}
                    <DialogFooter className="mt-2 -mx-5 -mb-5 sm:-mx-6 sm:-mb-6">
                        <button
                            ref={cancelRef}
                            type="button"
                            autoFocus
                            disabled={pending}
                            onClick={close}
                            className="tnl-btn tnl-btn-outline h-11 min-h-11 min-w-11 px-3 text-sm disabled:opacity-50"
                            data-testid={`${testId}-cancel`}
                        >
                            {t("adminCancel")}
                        </button>
                        <button
                            type="button"
                            disabled={pending || disabled}
                            aria-busy={pending}
                            onClick={() => void accept()}
                            className={cn(
                                "tnl-btn h-11 min-h-11 min-w-11 px-3 text-sm font-semibold disabled:opacity-50",
                                variant === "destructive"
                                    ? "border border-[var(--tnl-danger-border)] bg-[color-mix(in_srgb,var(--tnl-danger)_14%,var(--card))] text-[var(--tnl-danger)] hover:bg-[color-mix(in_srgb,var(--tnl-danger)_22%,var(--card))]"
                                    : "tnl-btn-primary",
                            )}
                            data-testid={`${testId}-confirm`}
                        >
                            {pending ? t("adminWorking") : confirmLabel}
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

/** Shared error banner: always an alert, with a retry action when refetching is possible. */
export function AdminErrorBanner({
    message,
    onRetry,
    testId,
}: {
    message: string;
    onRetry?: () => void;
    testId?: string;
}) {
    const t = useAdminT();
    return (
        <div
            role="alert"
            data-admin-error=""
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm"
            style={{ borderColor: "var(--tnl-danger-border)", color: "var(--tnl-danger)" }}
            data-testid={testId}
        >
            <span>{message}</span>
            {onRetry ? (
                <button type="button" onClick={onRetry} className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm">
                    {t("adminRetry")}
                </button>
            ) : null}
        </div>
    );
}

/** "X dari Y" count + a real load-more action; the button disappears at the end. */
export function AdminLoadMore({
    shown,
    total,
    onMore,
    testId,
    countTestId,
    loading = false,
    hasMore = total !== undefined && shown < total,
    announceCount = false,
    countReady = true,
}: {
    shown: number;
    total: number | undefined;
    onMore: () => void;
    testId?: string;
    countTestId?: string;
    loading?: boolean;
    hasMore?: boolean;
    announceCount?: boolean;
    countReady?: boolean;
}) {
    const t = useAdminT();
    return (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs" data-testid={countTestId} role={announceCount ? "status" : undefined} aria-atomic={announceCount || undefined} aria-busy={announceCount ? loading : undefined} style={{ color: "var(--tnl-tan-text)" }}>
                {countReady ? total === undefined
                    ? <>{t("adminContentItemsLoaded")}: {shown}</>
                    : <>{shown} {t("adminOf")} {total}</>
                    : null}
            </span>
            {hasMore ? (
                <button
                    type="button"
                    onClick={onMore}
                    disabled={loading}
                    className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm disabled:opacity-50"
                    data-testid={testId}
                >
                    {loading ? t("adminLoadingMore") : t("adminLoadMore")}
                </button>
            ) : null}
        </div>
    );
}

type StatusVariant = "published" | "draft" | "hidden" | "error" | "warning" | "neutral";

const STATUS_STYLES: Record<StatusVariant, { className: string; label: AdminStringKey | "" }> = {
    published: { className: "border-[var(--tnl-green)] bg-[var(--tnl-green)] text-[var(--primary-foreground)]", label: "adminPublished" },
    draft: { className: "border-[var(--tnl-border)] bg-[var(--tnl-surface-2)] text-[var(--tnl-body)]", label: "adminDraft" },
    hidden: { className: "border-[var(--tnl-border)] bg-[var(--tnl-surface-2)] text-[var(--tnl-tan-text)]", label: "adminHidden" },
    error: {
        className:
            "border-[color-mix(in_srgb,var(--tnl-danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--tnl-danger)_14%,transparent)] text-[var(--tnl-danger)]",
        label: "adminError",
    },
    warning: {
        className:
            "border-[color-mix(in_srgb,var(--tnl-warning)_35%,transparent)] bg-[color-mix(in_srgb,var(--tnl-warning)_14%,transparent)] text-[var(--tnl-warning)]",
        label: "adminWarning",
    },
    neutral: { className: "border-[var(--tnl-border)] bg-[var(--tnl-surface-2)] text-[var(--tnl-body)]", label: "" },
};

/** One uniform status pill for every admin surface. */
export function AdminStatusBadge({
    variant,
    children,
    label,
    testId,
    className = "",
}: {
    variant: StatusVariant;
    children?: ReactNode;
    label?: string;
    testId?: string;
    className?: string;
}) {
    const t = useAdminT();
    const spec = STATUS_STYLES[variant];
    return (
        <span
            className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold",
                spec.className,
                className,
            )}
            data-testid={testId}
        >
            {children ?? label ?? (spec.label ? t(spec.label) : "")}
        </span>
    );
}

/** Backwards-compatible published/draft pill — older screens import `StatusPill`. */
export function StatusPill({ published, testId }: { published: boolean; testId?: string }) {
    return <AdminStatusBadge variant={published ? "published" : "draft"} testId={testId} />;
}
