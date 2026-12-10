import { useState } from "react";
import {
    ChevronDown,
    ChevronUp,
    ChevronsDownUp,
    ChevronsUpDown,
    Copy,
    Plus,
    Trash2,
    Code,
    AlertCircle,
    FileText,
} from "lucide-react";
import { InlineMediaField } from "@/components/admin/media";
import { AdminSelect, AdminSwitch } from "@/components/admin/controls";
import { AdminActionMenu } from "@/components/admin/AdminActions";
import { TagChipsField } from "./TagChipsField";
import { useAdminT, type AdminStringKey } from "@/lib/i18n/admin-i18n";
import { ADMIN_BUILDER_DEFAULT_KEYS } from "@/lib/i18n/admin-builders-strings";

export interface RepeaterFieldSpec {
    key: string;
    label: string;
    type: "text" | "textarea" | "number" | "select" | "checkbox" | "url" | "media" | "tags";
    options?: string[];
    placeholder?: string;
    help?: string;
    folder?: string;
    accept?: "image" | "document" | "all";
    aspect?: "square" | "video" | "auto";
    width?: "full" | "half";
    defaultValue?: unknown;
}

export interface ObjectListRepeaterProps {
    label?: string;
    value: Array<Record<string, unknown>> | string | null | undefined;
    onChange: (items: Array<Record<string, unknown>>) => void;
    fields: RepeaterFieldSpec[];
    itemTitleField?: string;
    itemSubtitleField?: string;
    help?: string;
    emptyMessage?: string;
    testId?: string;
    addButtonLabel?: string;
    defaultFolder?: string;
}

export function ObjectListRepeater({
    label,
    value,
    onChange,
    fields,
    itemTitleField = "title",
    itemSubtitleField,
    help,
    emptyMessage,
    testId = "object-list-repeater",
    addButtonLabel,
    defaultFolder = "general",
}: ObjectListRepeaterProps) {
    const t = useAdminT();
    const resolveCopy = (text: string): string => {
        const key = Object.prototype.hasOwnProperty.call(ADMIN_BUILDER_DEFAULT_KEYS, text)
            ? ADMIN_BUILDER_DEFAULT_KEYS[text as keyof typeof ADMIN_BUILDER_DEFAULT_KEYS]
            : undefined;
        return key ? t(key) : text;
    };
    const [rawMode, setRawMode] = useState(false);
    const [rawJsonText, setRawJsonText] = useState("");
    const [jsonError, setJsonError] = useState<AdminStringKey | null>(null);
    const [collapsedMap, setCollapsedMap] = useState<Record<number, boolean>>({});

    // Normalize value to Array<Record<string, unknown>>
    const items: Array<Record<string, unknown>> = (() => {
        if (!value) return [];
        if (typeof value === "string") {
            try {
                const parsed = JSON.parse(value);
                return Array.isArray(parsed) ? parsed : [];
            } catch {
                return [];
            }
        }
        if (Array.isArray(value)) return value;
        return [];
    })();

    const updateItemField = (itemIdx: number, fieldKey: string, val: unknown) => {
        const next = items.map((it, idx) => {
            if (idx === itemIdx) {
                return { ...it, [fieldKey]: val };
            }
            return it;
        });
        onChange(next);
    };

    const addItem = () => {
        const newItem: Record<string, unknown> = {};
        for (const f of fields) {
            if (f.defaultValue !== undefined) {
                newItem[f.key] = f.defaultValue;
            } else if (f.type === "checkbox") {
                newItem[f.key] = false;
            } else if (f.type === "number") {
                newItem[f.key] = 0;
            } else if (f.type === "tags") {
                newItem[f.key] = [];
            } else if (f.type === "select" && f.options?.length) {
                newItem[f.key] = f.options[0];
            } else {
                newItem[f.key] = "";
            }
        }
        onChange([...items, newItem]);
    };

    const duplicateItem = (itemIdx: number) => {
        const original = items[itemIdx];
        const clone = typeof structuredClone === "function" ? structuredClone(original) : JSON.parse(JSON.stringify(original));
        // Remove or generate new id if id exists
        if ("id" in clone) delete clone.id;
        const next = [...items];
        next.splice(itemIdx + 1, 0, clone);
        setCollapsedMap((prev) => {
            const shifted: Record<number, boolean> = {};
            for (const [k, v] of Object.entries(prev)) {
                const idx = Number(k);
                shifted[idx > itemIdx ? idx + 1 : idx] = v;
            }
            return shifted;
        });
        onChange(next);
    };

    const removeItem = (itemIdx: number) => {
        const next = items.filter((_, idx) => idx !== itemIdx);
        setCollapsedMap((prev) => {
            const shifted: Record<number, boolean> = {};
            for (const [k, v] of Object.entries(prev)) {
                const idx = Number(k);
                if (idx < itemIdx) shifted[idx] = v;
                else if (idx > itemIdx) shifted[idx - 1] = v;
            }
            return shifted;
        });
        onChange(next);
    };

    const moveItem = (itemIdx: number, direction: "up" | "down") => {
        const targetIdx = direction === "up" ? itemIdx - 1 : itemIdx + 1;
        if (targetIdx < 0 || targetIdx >= items.length) return;
        const next = [...items];
        const [moved] = next.splice(itemIdx, 1);
        next.splice(targetIdx, 0, moved);
        setCollapsedMap((prev) => {
            const swapped = { ...prev };
            const fromVal = Boolean(prev[itemIdx]);
            const toVal = Boolean(prev[targetIdx]);
            swapped[itemIdx] = toVal;
            swapped[targetIdx] = fromVal;
            return swapped;
        });
        onChange(next);
    };

    const toggleCollapse = (idx: number) => {
        setCollapsedMap((prev) => ({ ...prev, [idx]: !prev[idx] }));
    };

    const toggleAllCollapse = () => {
        const anyOpen = items.some((_, idx) => !collapsedMap[idx]);
        const next: Record<number, boolean> = {};
        items.forEach((_, idx) => {
            next[idx] = anyOpen;
        });
        setCollapsedMap(next);
    };

    const toggleRawMode = () => {
        if (!rawMode) {
            setRawJsonText(JSON.stringify(items, null, 2));
            setJsonError(null);
            setRawMode(true);
        } else {
            try {
                const parsed = rawJsonText.trim() ? JSON.parse(rawJsonText) : [];
                if (!Array.isArray(parsed)) {
                    setJsonError("adminBuilderJsonObjectsArray");
                    return;
                }
                onChange(parsed);
                setJsonError(null);
                setRawMode(false);
            } catch {
                setJsonError("adminBuilderInvalidJson");
            }
        }
    };

    const handleRawTextChange = (text: string) => {
        setRawJsonText(text);
        try {
            const parsed = text.trim() ? JSON.parse(text) : [];
            if (Array.isArray(parsed)) {
                setJsonError(null);
                onChange(parsed);
            } else {
                setJsonError("adminBuilderJsonItemsArray");
            }
        } catch {
            setJsonError("adminBuilderInvalidJson");
        }
    };

    return (
        <div className="space-y-3 rounded-xl border p-4 transition-colors" style={{ backgroundColor: "var(--card)", borderColor: "var(--tnl-border)" }} data-testid={testId}>
            {/* Header row */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5" style={{ borderColor: "var(--tnl-border)" }}>
                <div>
                    <div className="flex items-center gap-2">
                        {label && <h4 className="text-sm font-semibold tracking-tight">{resolveCopy(label)}</h4>}
                        <span className="rounded-full px-2 py-0.5 text-xs font-semibold" style={{ backgroundColor: "var(--tnl-surface-2)", color: "var(--tnl-tan-text)" }}>
                            {items.length} {t(items.length === 1 ? "adminItem" : "adminBuilderItems")}
                        </span>
                    </div>
                    {help && <p className="text-xs mt-0.5" style={{ color: "var(--tnl-tan-text)" }}>{resolveCopy(help)}</p>}
                </div>
                <div className="flex items-center gap-2">
                    {items.length > 2 && !rawMode && (
                        <button
                            type="button"
                            onClick={toggleAllCollapse}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[var(--tnl-muted)] hover:text-[var(--foreground)]"
                            title={t("adminBuilderToggleCollapseAll")}
                        >
                            {items.some((_, idx) => !collapsedMap[idx]) ? (
                                <>
                                    <ChevronsDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{t("adminBuilderCollapseAll")}</span>
                                </>
                            ) : (
                                <>
                                    <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{t("adminBuilderExpandAll")}</span>
                                </>
                            )}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={toggleRawMode}
                        className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-mono font-medium transition-colors hover:bg-[var(--tnl-surface-2)]"
                        style={{ color: rawMode ? "var(--tnl-tan-text)" : "var(--tnl-tan-text)" }}
                        data-testid={`${testId}-raw-toggle`}
                    >
                        <Code className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t(rawMode ? "adminBuilderVisualEditor" : "adminBuilderRawJson")}</span>
                    </button>
                </div>
            </div>

            {/* Raw JSON View */}
            {rawMode ? (
                <div className="space-y-2">
                    <textarea
                        id={`${testId}-raw-input`}
                        value={rawJsonText}
                        onChange={(e) => handleRawTextChange(e.target.value)}
                        rows={9}
                        aria-invalid={jsonError ? true : undefined}
                        aria-describedby={jsonError ? `${testId}-raw-error` : undefined}
                        className="w-full rounded-lg border p-2.5 font-mono text-xs outline-none focus:ring-2 focus:ring-[var(--gsm-emerald)]/30 focus:border-[var(--gsm-emerald)]"
                        style={{ backgroundColor: "var(--tnl-surface-2)", borderColor: jsonError ? "var(--tnl-danger)" : "var(--tnl-border)" }}
                        data-testid={`${testId}-raw-textarea`}
                    />
                    {jsonError && (
                        <div id={`${testId}-raw-error`} role="alert" className="flex items-center gap-1.5 text-xs text-[var(--tnl-danger)]">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{t(jsonError)}</span>
                        </div>
                    )}
                </div>
            ) : (
                /* Visual Items List */
                <div className="space-y-3">
                    {items.length === 0 ? (
                        <div className="rounded-lg border border-dashed py-8 text-center text-xs" style={{ borderColor: "var(--tnl-border)", color: "var(--tnl-tan-text)" }}>
                            <FileText className="mx-auto h-6 w-6 opacity-40 mb-2" aria-hidden="true" />
                            <p>{emptyMessage === undefined ? t("adminBuilderEmptyItems") : resolveCopy(emptyMessage)}</p>
                        </div>
                    ) : (
                        items.map((item, itemIdx) => {
                            const isCollapsed = Boolean(collapsedMap[itemIdx]);
                            const titleValue = String(item[itemTitleField] || item.name || item.title_id || t("adminBuilderItemTitle").replace("{number}", String(itemIdx + 1)));
                            const subtitleValue = itemSubtitleField ? String(item[itemSubtitleField] || "") : "";

                            return (
                                <div
                                    key={itemIdx}
                                    className="rounded-lg border transition-all"
                                    style={{
                                        backgroundColor: "var(--tnl-surface-2)",
                                        borderColor: "var(--tnl-border)",
                                    }}
                                    data-testid={`${testId}-card-${itemIdx}`}
                                >
                                     {/* Card Header */}
                                     <div className="flex items-center justify-between px-3.5 py-2.5 select-none bg-[var(--tnl-surface-2)] rounded-t-lg">
                                         <button
                                             type="button"
                                             className="flex min-h-11 flex-1 items-center gap-2.5 text-left"
                                             onClick={() => toggleCollapse(itemIdx)}
                                             aria-expanded={!isCollapsed}
                                             aria-controls={`${testId}-card-body-${itemIdx}`}
                                             data-testid={`${testId}-card-toggle-${itemIdx}`}
                                         >
                                             <span className="font-mono text-xs font-bold text-[var(--tnl-tan-text)] dark:text-[var(--gsm-accent)]">
                                                 {String(itemIdx + 1).padStart(2, "0")}
                                             </span>
                                            <span className="text-xs font-semibold truncate max-w-[280px] md:max-w-[420px]" data-testid={`${testId}-card-title-${itemIdx}`}>
                                                {titleValue}
                                            </span>
                                            {subtitleValue && (
                                                <span className="text-xs truncate opacity-60 hidden sm:inline">
                                                    · {subtitleValue}
                                                </span>
                                            )}
                                         </button>

                                         <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => moveItem(itemIdx, "up")}
                                                disabled={itemIdx === 0}
                                                className="rounded p-1 text-[var(--tnl-muted)] hover:text-[var(--foreground)] disabled:opacity-20"
                                                title={t("adminBuilderMoveUp")}
                                                aria-label={t("adminBuilderMoveItemUp")}
                                                data-testid={`${testId}-card-up-${itemIdx}`}
                                            >
                                                <ChevronUp className="h-4 w-4" aria-hidden="true" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => moveItem(itemIdx, "down")}
                                                disabled={itemIdx === items.length - 1}
                                                className="rounded p-1 text-[var(--tnl-muted)] hover:text-[var(--foreground)] disabled:opacity-20"
                                                title={t("adminBuilderMoveDown")}
                                                aria-label={t("adminBuilderMoveItemDown")}
                                                data-testid={`${testId}-card-down-${itemIdx}`}
                                            >
                                                <ChevronDown className="h-4 w-4" aria-hidden="true" />
                                            </button>
                                             <AdminActionMenu
                                                 label={t("adminRowActions").replace("{name}", titleValue)}
                                                 testId={`${testId}-card-actions-${itemIdx}`}
                                                 iconOnly
                                                 items={[
                                                     {
                                                         id: `${testId}-card-dup-${itemIdx}`,
                                                         label: t("adminBuilderDuplicateItem"),
                                                         testId: `${testId}-card-dup-${itemIdx}`,
                                                         icon: Copy,
                                                         onSelect: () => duplicateItem(itemIdx),
                                                     },
                                                     {
                                                         id: `${testId}-card-remove-${itemIdx}`,
                                                         label: t("adminBuilderDeleteItem"),
                                                         testId: `${testId}-card-remove-${itemIdx}`,
                                                         icon: Trash2,
                                                         danger: true,
                                                         confirm: { question: t("adminConfirmQuestion"), confirmLabel: t("adminConfirm") },
                                                         onSelect: () => removeItem(itemIdx),
                                                     },
                                                 ]}
                                             />
                                         </div>
                                     </div>

                                    {/* Card Body */}
                                    {!isCollapsed && (
                                         <div id={`${testId}-card-body-${itemIdx}`} className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 border-t" style={{ borderColor: "var(--tnl-border)" }}>
                                            {fields.map((f) => {
                                                const val = item[f.key];
                                                const isWide = f.width === "full" || f.type === "textarea" || f.type === "media" || f.type === "tags";

                                                return (
                                                    <div key={f.key} className={isWide ? "md:col-span-2 space-y-1" : "space-y-1"}>
                                                        <label className="block text-xs font-medium">
                                                            {resolveCopy(f.label)}
                                                        </label>

                                                        {f.type === "textarea" ? (
                                                            <textarea
                                                                rows={3}
                                                                value={String(val ?? "")}
                                                                onChange={(e) => updateItemField(itemIdx, f.key, e.target.value)}
                                                                placeholder={f.placeholder === undefined ? undefined : resolveCopy(f.placeholder)}
                                                                className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[var(--gsm-emerald)]/30 focus:border-[var(--gsm-emerald)]"
                                                                style={{ backgroundColor: "var(--card)", borderColor: "var(--tnl-border)" }}
                                                                data-testid={`${testId}-item-${itemIdx}-${f.key}`}
                                                            />
                                                        ) : f.type === "select" ? (
                                                            <AdminSelect
                                                                value={String(val ?? "")}
                                                                onChange={(e) => updateItemField(itemIdx, f.key, e.target.value)}
                                                                className="text-xs"
                                                                data-testid={`${testId}-item-${itemIdx}-${f.key}`}
                                                            >
                                                                {(f.options || []).map((opt) => (
                                                                    <option key={opt} value={opt}>
                                                                        {opt}
                                                                    </option>
                                                                ))}
                                                            </AdminSelect>
                                                        ) : f.type === "checkbox" ? (
                                                            <AdminSwitch
                                                                label={resolveCopy(f.placeholder || f.label)}
                                                                checked={Boolean(val)}
                                                                onCheckedChange={(next) => updateItemField(itemIdx, f.key, next)}
                                                                testId={`${testId}-item-${itemIdx}-${f.key}`}
                                                            />
                                                        ) : f.type === "media" ? (
                                                            <InlineMediaField
                                                                value={String(val ?? "")}
                                                                onChange={(newUrl) => updateItemField(itemIdx, f.key, newUrl)}
                                                                defaultFolder={f.folder || defaultFolder}
                                                                accept={f.accept || "all"}
                                                                aspect={f.aspect || "video"}
                                                                testId={`${testId}-item-${itemIdx}-${f.key}`}
                                                            />
                                                        ) : f.type === "tags" ? (
                                                            <TagChipsField
                                                                value={Array.isArray(val) ? val as string[] : String(val ?? "")}
                                                                onChange={(newTags) => updateItemField(itemIdx, f.key, newTags)}
                                                                placeholder={f.placeholder === undefined ? undefined : resolveCopy(f.placeholder)}
                                                                testId={`${testId}-item-${itemIdx}-${f.key}`}
                                                            />
                                                        ) : (
                                                            <input
                                                                type={f.type === "number" ? "number" : "text"}
                                                                value={f.type === "number" ? (typeof val === "number" ? val : Number(val) || 0) : String(val ?? "")}
                                                                onChange={(e) =>
                                                                    updateItemField(
                                                                        itemIdx,
                                                                        f.key,
                                                                        f.type === "number" ? Number(e.target.value) : e.target.value
                                                                    )
                                                                }
                                                                placeholder={f.placeholder === undefined ? undefined : resolveCopy(f.placeholder)}
                                                                className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-[var(--gsm-emerald)]/30 focus:border-[var(--gsm-emerald)]"
                                                                style={{ backgroundColor: "var(--card)", borderColor: "var(--tnl-border)" }}
                                                                data-testid={`${testId}-item-${itemIdx}-${f.key}`}
                                                            />
                                                        )}

                                                        {f.help && (
                                                            <p className="text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                                                                {resolveCopy(f.help)}
                                                            </p>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}

                    {/* Add Item Button */}
                    <button
                        type="button"
                        onClick={addItem}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed px-3 py-2 text-xs font-medium transition-colors hover:border-[var(--gsm-emerald)] hover:text-[var(--tnl-link)] w-full justify-center"
                        style={{ borderColor: "var(--tnl-border)", color: "var(--foreground)" }}
                        data-testid={`${testId}-add`}
                    >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>{addButtonLabel === undefined ? t("adminBuilderAddItem") : resolveCopy(addButtonLabel)}</span>
                    </button>
                </div>
            )}
        </div>
    );
}
