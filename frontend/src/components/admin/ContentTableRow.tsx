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
    onSelect: (id: string, selected: boolean) => void;
    onToggle: (id: string, publish: boolean) => void;
    onDuplicate: (id: string) => void;
    onDelete: (id: string) => Promise<unknown>;
};

// Fetching another page must not rebuild every existing menu. Query structural
// sharing preserves unchanged row objects; stable callbacks keep this boundary valid.
export const ContentTableRow = memo(function ContentTableRow({
    row, resource, title, meta, photoKey, thumb, published, selected, pending,
    duplicating, canDuplicateEvents, onSelect, onToggle, onDuplicate, onDelete,
}: ContentTableRowProps) {
    const t = useAdminT();
    return (
        <tr key={row.id} className="border-t align-middle" style={{ borderColor: "var(--tnl-border)" }} data-testid={`content-row-${row.id}`}>
            <td className="py-1 pr-3">
                <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                    <input
                        type="checkbox"
                        aria-label={`Select ${title}`}
                        checked={selected}
                        onChange={(e) => onSelect(row.id, e.target.checked)}
                        data-testid={`content-select-${row.id}`}
                    />
                </label>
            </td>
            {photoKey ? (
                <td className="cms-media-column py-1 pr-4">
                    <Link
                        to={`/admin/content/${resource}/${row.id}`}
                        className="block h-11 w-11 shrink-0 overflow-hidden rounded-lg border"
                        aria-label={`${t("adminEdit")} ${title}`}
                        style={{ borderColor: "var(--tnl-border)", background: "var(--tnl-surface)" }}
                        data-testid={`content-thumb-${row.id}`}
                    >
                        {thumb ? (
                            <img src={thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
                        ) : (
                            <span className="flex h-full w-full items-center justify-center text-[10px] text-[var(--tnl-body)]">—</span>
                        )}
                    </Link>
                </td>
            ) : null}
            <td className="py-1 pr-4">
                <Link
                    to={`/admin/content/${resource}/${row.id}`}
                    className="inline-flex min-h-11 items-center font-medium text-[var(--tnl-heading)] underline-offset-2 hover:underline"
                    data-testid={`content-open-${row.id}`}
                >
                    {title}
                </Link>
                {row.needs_review ? (
                    <span
                        className="ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold"
                        style={{
                            background: "color-mix(in srgb, var(--gsm-accent) 22%, transparent)",
                            color: "var(--tnl-tan-text)",
                        }}
                    >
                        Needs review
                    </span>
                ) : null}
                {meta ? <p className="mt-0.5 text-xs text-[var(--tnl-body)]">{meta}</p> : null}
            </td>
            <td className="py-1 pr-4">
                <AdminStatusBadge variant={published ? "published" : "draft"} testId={`content-status-${row.id}`} />
                {published && row.has_draft ? <AdminStatusBadge variant="neutral" className="ml-1" testId={`content-draft-${row.id}`}>{t("adminContentSavedDraft")}</AdminStatusBadge> : null}
            </td>
            <td className="py-1">
                <div className="flex items-center justify-end gap-2">
                    <Link
                        to={`/admin/content/${resource}/${row.id}`}
                        className={`cms-row-edit ${ADMIN_ACTION_BUTTON_CLASS}`}
                        data-testid={`content-edit-${row.id}`}
                    >
                        {t("adminEdit")}
                    </Link>
                    <AdminActionMenu
                        label={t("adminRowActions").replace("{name}", title)}
                        iconOnly
                        testId={`content-actions-${row.id}`}
                        items={[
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
                            {
                                id: "status",
                                label: pending ? t("adminSaving") : published ? t("adminContentHide") : t("adminPublish"),
                                disabled: pending,
                                busy: pending,
                                onSelect: () => onToggle(row.id, !published),
                                testId: `content-toggle-publish-${row.id}`,
                            },
                            {
                                id: "delete",
                                label: t("adminDelete"),
                                danger: true,
                                separatorBefore: true,
                                confirm: { confirmLabel: t("adminDeleteItems"), question: t("adminDeleteNamedQuestion").replace("{name}", title) },
                                onSelect: () => onDelete(row.id),
                                testId: `content-delete-${row.id}`,
                            },
                        ]}
                    />
                </div>
            </td>
        </tr>
    );
});
