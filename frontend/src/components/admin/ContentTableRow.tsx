import { memo } from "react";
import { Link } from "react-router-dom";
import { ADMIN_ACTION_BUTTON_CLASS, AdminActionMenu } from "@/components/admin/AdminActions";
import { AdminStatusBadge } from "@/pages/admin/AdminUI";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import type { Row } from "@/pages/admin/ContentManager";

type ContentTableRowProps = {
    row: Row;
    resource: string;
    title: string;
    meta: string;
    photoKey?: string;
    thumb: string;
    published: boolean;
    selected: boolean;
    pending: boolean;
    duplicating: boolean;
    canDuplicateEvents: boolean;
    canEdit?: boolean;
    canPublish?: boolean;
    canDelete?: boolean;
    onSelect: (id: string, selected: boolean) => void;
    onToggle: (id: string, publish: boolean) => void;
    onDuplicate: (id: string) => void;
    onDelete: (id: string) => Promise<unknown>;
};

// Fetching another page must not rebuild every existing menu. Query structural
// sharing preserves unchanged row objects; stable callbacks keep this boundary valid.
export const ContentTableRow = memo(function ContentTableRow({
    row, resource, title, meta, photoKey, thumb, published, selected, pending,
    duplicating, canDuplicateEvents, canEdit = true, canPublish = true, canDelete = true, onSelect, onToggle, onDuplicate, onDelete,
}: ContentTableRowProps) {
    const t = useAdminT();
    const actionItems = [
        ...(resource === "events" && published ? [{
            id: "public-event",
            label: t("adminContentViewEventPage"),
            href: `/activity/events/${encodeURIComponent(String(row.has_draft ? row.id : row.slug || row.id))}`,
            testId: `content-public-event-${row.id}`,
        }] : []),
        ...(resource === "events" && canDuplicateEvents ? [{
            id: "duplicate",
            label: t(duplicating ? "adminContentDuplicating" : "adminContentDuplicateAsDraft"),
            disabled: duplicating,
            busy: duplicating,
            onSelect: () => onDuplicate(row.id),
            testId: `content-duplicate-${row.id}`,
        }] : []),
        ...(canPublish ? [{
            id: "status",
            label: pending ? t("adminSaving") : published ? t("adminContentHide") : t("adminPublish"),
            disabled: pending,
            busy: pending,
            onSelect: () => onToggle(row.id, !published),
            testId: `content-toggle-publish-${row.id}`,
        }] : []),
        ...(canDelete ? [{
            id: "delete",
            label: t("adminDelete"),
            danger: true,
            separatorBefore: true,
            confirm: { confirmLabel: t("adminDeleteItems"), question: t("adminDeleteNamedQuestion").replace("{name}", title) },
            onSelect: () => onDelete(row.id),
            testId: `content-delete-${row.id}`,
        }] : []),
    ];
    return (
        <tr key={row.id} className="align-middle" data-testid={`content-row-${row.id}`}>
            <td className="w-12 pr-3">
                <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                    <input
                        type="checkbox"
                        aria-label={t("adminContentSelectRow").replace("{name}", title)}
                        checked={selected}
                        onChange={(e) => onSelect(row.id, e.target.checked)}
                        data-testid={`content-select-${row.id}`}
                    />
                </label>
            </td>
            {photoKey ? (
                <td className="cms-media-column w-16 pr-4">
                    <Link
                        to={`/admin/content/${resource}/${row.id}`}
                        className="block h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[var(--tnl-border)] bg-[var(--tnl-surface)]"
                        aria-label={`${t("adminEdit")} ${title}`}
                        data-testid={`content-thumb-${row.id}`}
                    >
                        {thumb ? (
                            <img src={thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
                        ) : (
                            <span className="flex h-full w-full items-center justify-center text-xs text-[var(--tnl-body)]">—</span>
                        )}
                    </Link>
                </td>
            ) : null}
            <td className="pr-4">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <Link
                        to={`/admin/content/${resource}/${row.id}`}
                        className="group inline-flex min-h-11 flex-col justify-center py-1"
                        data-testid={`content-open-${row.id}`}
                    >
                        <span className="font-medium leading-snug text-[var(--tnl-heading)] underline-offset-2 group-hover:underline">
                            {title}
                        </span>
                        {meta ? <span className="mt-0.5 text-xs leading-snug text-[var(--tnl-body)]">{meta}</span> : null}
                    </Link>
                    {row.needs_review ? (
                        <AdminStatusBadge variant="warning">
                            {t("adminContentNeedsReview")}
                        </AdminStatusBadge>
                    ) : null}
                </div>
            </td>
            <td className="w-40 pr-4">
                <div className="flex flex-wrap items-center gap-1.5">
                    <AdminStatusBadge variant={published ? "published" : "draft"} testId={`content-status-${row.id}`} />
                    {published && row.has_draft ? <AdminStatusBadge variant="neutral" testId={`content-draft-${row.id}`}>{t("adminContentSavedDraft")}</AdminStatusBadge> : null}
                </div>
            </td>
            <td className="text-center">
                <div className="flex items-center justify-center gap-2">
                    <Link
                        to={`/admin/content/${resource}/${row.id}`}
                        className={`cms-row-edit ${ADMIN_ACTION_BUTTON_CLASS}`}
                        data-testid={`content-edit-${row.id}`}
                    >
                        {canEdit ? t("adminEdit") : t("adminOpen")}
                    </Link>
                    {actionItems.length > 0 ? (
                        <AdminActionMenu
                            label={t("adminRowActions").replace("{name}", title)}
                            iconOnly
                            testId={`content-actions-${row.id}`}
                            items={actionItems}
                        />
                    ) : null}
                </div>
            </td>
        </tr>
    );
});
