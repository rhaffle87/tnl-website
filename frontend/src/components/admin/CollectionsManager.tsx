import { useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api/api";
import { useMe } from "@/lib/api/hooks";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { InlineMediaField } from "@/components/admin/media";
import { AdminCard, AdminErrorBanner, AdminPageHeader, AdminSelect, AdminSwitch, ConfirmButton, Panel, adminError } from "@/pages/admin/AdminUI";
import { AdminActionMenu } from "@/components/admin/AdminActions";

interface CollectionField { key: string; label: string; type: string; required?: boolean; options?: string[] }
interface Collection { id: string; key: string; name: string; fields: CollectionField[]; template?: string }
interface CollectionItem { id: string; values: Record<string, unknown>; status: string; has_draft?: boolean; live_status?: string }

const COLLECTION_FIELD_TYPES = [
    { value: "text", label: "Short text", labelId: "Teks singkat" },
    { value: "textarea", label: "Long text", labelId: "Teks panjang" },
    { value: "html", label: "HTML content", labelId: "Konten HTML" },
    { value: "number", label: "Number", labelId: "Angka" },
    { value: "boolean", label: "Yes / No toggle", labelId: "Sakelar Ya / Tidak" },
    { value: "checkbox", label: "Checkbox", labelId: "Kotak centang" },
    { value: "select", label: "Dropdown choices", labelId: "Pilihan dropdown" },
    { value: "date", label: "Date", labelId: "Tanggal" },
    { value: "url", label: "Link / URL", labelId: "Tautan / URL" },
    { value: "media", label: "Media", labelId: "Media" },
    { value: "tags", label: "Tags (comma-separated)", labelId: "Tag (pisahkan koma)" },
];

function slugFieldKey(label: string): string {
    return label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "field";
}

function parseFieldsSafe(raw: string): CollectionField[] | null {
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed) || !parsed.every((field) => field && typeof field === "object" &&
            !Array.isArray(field) && typeof field.key === "string" && typeof field.label === "string" &&
            COLLECTION_FIELD_TYPES.some((type) => type.value === field.type) &&
            (field.required === undefined || typeof field.required === "boolean") &&
            (field.options === undefined || (Array.isArray(field.options) && field.options.every((option: unknown) => typeof option === "string"))))) return null;
        return parsed as CollectionField[];
    } catch {
        return null;
    }
}

export function CollectionsManager() {
    const t = useAdminT();
    const isId = t("adminLocaleCode") === "ID";
    const schemaId = useId();
    const qc = useQueryClient();
    const { data: me } = useMe();
    const canDefine = me?.role === "super_admin";
    const canPublish = me?.role === "super_admin" || me?.role === "editor";
    const canEdit = canPublish || me?.role === "contributor";
    const canDeleteItems = !me?.role || canPublish;
    const [selected, setSelected] = useState("");
    const [offset, setOffset] = useState(0);
    const [definitionId, setDefinitionId] = useState<string | null>(null);
    const [name, setName] = useState("");
    const [key, setKey] = useState("");
    const [fields, setFields] = useState("[]");
    const [template, setTemplate] = useState("cards");
    const [editing, setEditing] = useState<CollectionItem | null>(null);
    const [showItem, setShowItem] = useState(false);
    const [values, setValues] = useState<Record<string, unknown>>({});
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [optionDrafts, setOptionDrafts] = useState<Record<number, string>>({});
    const [tagDrafts, setTagDrafts] = useState<Record<string, string>>({});
    const { data, error: listError, refetch } = useQuery({ queryKey: ["admin", "collections"], queryFn: () => apiGet<{ items: Collection[] }>("/admin/collections"), retry: false });
    const definition = data?.items.find((entry) => entry.key === selected);
    const { data: itemData, error: itemError, refetch: refetchItems } = useQuery({ queryKey: ["admin", "collection-items", selected, offset], queryFn: () => apiGet<{ items: CollectionItem[]; total: number }>(`/admin/collections/${encodeURIComponent(selected)}/items?limit=50&offset=${offset}`), enabled: Boolean(selected), retry: false });

    const parsedFields = parseFieldsSafe(fields);
    const schemaValid = parsedFields !== null;
    const visualFields = parsedFields ?? [];
    const updateVisualFields = (next: CollectionField[], resetOptions = true) => {
        if (resetOptions) setOptionDrafts({});
        setFields(JSON.stringify(next, null, 2));
    };

    const act = async (fn: () => Promise<unknown>, keepConfirmationOpen = false) => {
        if (busy) return;
        setBusy(true); setError("");
        try {
            await fn();
            await qc.invalidateQueries({ queryKey: ["admin", "collections"] });
            await qc.invalidateQueries({ queryKey: ["admin", "collection-items"] });
            void qc.invalidateQueries({ queryKey: ["public", "collection"] });
        } catch (err) {
            setError(adminError(err, t("adminCollectionError")));
            if (keepConfirmationOpen) throw err;
        }
        finally { setBusy(false); }
    };

    const editDefinition = (entry?: Collection) => {
        setOptionDrafts({});
        setDefinitionId(entry?.id ?? null); setName(entry?.name ?? ""); setKey(entry?.key ?? "");
        setFields(JSON.stringify(entry?.fields ?? [], null, 2)); setTemplate(entry?.template ?? "cards");
    };

    const editItem = (item?: CollectionItem) => {
        setTagDrafts({});
        setEditing(item ?? null); setValues(item?.values ?? {}); setShowItem(true);
    };

    return (
        <div className="space-y-5" data-testid="collections-manager">
                <AdminPageHeader
                    title={t("adminCollections")}
                    description={t("adminCollectionsDescription")}
                />
            {listError ? <AdminErrorBanner message={adminError(listError, t("adminCollectionError"))} onRetry={() => void refetch()} /> : null}
            {error ? <p role="alert" className="text-sm text-[var(--tnl-danger)]">{error}</p> : null}
            <Panel>
                <div className="space-y-3">
                    <label htmlFor="collection-selector" className="block text-sm font-medium">{t("adminCollectionSelect")}</label>
                    <AdminSelect id="collection-selector" value={selected} onChange={(e) => { setSelected(e.target.value); setOffset(0); setShowItem(false); }}>
                        <option value="">{t("adminCollectionSelect")}</option>
                        {data?.items.map((entry) => <option key={entry.id} value={entry.key}>{entry.name}</option>)}
                    </AdminSelect>
                    {data?.items.length === 0 ? <p className="text-sm text-[var(--tnl-body)]">{t("adminCollectionEmpty")}</p> : null}
                    {canDefine ? (
                        <div className="flex flex-wrap gap-2">
                            <button type="button" className="tnl-btn tnl-btn-outline" onClick={() => editDefinition()}>{t("adminCreate")}</button>
                            {definition ? (
                                <>
                                    <button type="button" className="tnl-btn tnl-btn-outline" onClick={() => editDefinition(definition)}>{t("adminEdit")}</button>
                                    <ConfirmButton label={t("adminDelete")} question={t("adminCollectionDeleteQuestion")} confirmLabel={t("adminConfirm")} onConfirm={() => act(async () => { await apiDelete(`/admin/collections/${definition.id}`); setSelected(""); editDefinition(); }, true)} testId="collection-delete" />
                                </>
                            ) : null}
                        </div>
                    ) : null}
                </div>
            </Panel>

            {canDefine ? (
                <Panel>
                    <form
                        className="space-y-4"
                        aria-label={t("adminCollections")}
                        onSubmit={(e) => {
                            e.preventDefault();
                            void act(async () => {
                                const parsed: unknown = JSON.parse(fields);
                                if (!Array.isArray(parsed)) throw new Error(t("adminCollectionFields"));
                                const payload = { name, ...(definitionId ? {} : { key }), fields: parsed, template };
                                const saved = definitionId ? await apiPatch<Collection>(`/admin/collections/${definitionId}`, payload) : await apiPost<Collection>("/admin/collections", payload);
                                setSelected(saved.key); editDefinition(saved);
                            });
                        }}
                    >
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <label htmlFor="collection-name" className="mb-1.5 block text-sm font-medium">{t("adminCollectionName")}</label>
                                <input id="collection-name" name="name" className="tnl-field" placeholder="e.g. Lab Awards" value={name} onChange={(e) => {
                                    const nextName = e.target.value;
                                    setName(nextName);
                                    if (!definitionId && (!key || key === slugFieldKey(name))) setKey(slugFieldKey(nextName));
                                }} required />
                            </div>
                            <div>
                                <label htmlFor="collection-key" className="mb-1.5 block text-sm font-medium">{t("adminCollectionSlug")}</label>
                                <input id="collection-key" name="key" className="tnl-field font-mono text-sm" placeholder="e.g. lab_awards" value={key} onChange={(e) => setKey(e.target.value)} required readOnly={Boolean(definitionId)} pattern="[a-z][a-z0-9_-]*" />
                            </div>
                        </div>

                        <div className="space-y-3 rounded-xl border border-[var(--tnl-border)] bg-[var(--tnl-surface)] p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <p className="text-sm font-semibold text-[var(--tnl-heading)]">{t("adminCollectionsFieldsHeading")}</p>
                                    <p className="text-xs text-[var(--tnl-body)]">{t("adminCollectionsFieldsHelp")}</p>
                                </div>
                                <button
                                    type="button"
                                    disabled={busy || !schemaValid}
                                    onClick={() => {
                                        let number = visualFields.length + 1;
                                        while (visualFields.some((field) => field.key === `field_${number}`)) number += 1;
                                        updateVisualFields([...visualFields, { key: `field_${number}`, label: `${t("adminUiFieldFallback")} ${number}`, type: "text", required: false }]);
                                    }}
                                    className="tnl-btn tnl-btn-outline h-11 min-h-11 text-xs"
                                    data-testid="collection-add-field-button"
                                >
                                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t("adminCollectionsAddField")}
                                </button>
                            </div>

                            {!schemaValid ? <p role="alert" id={`${schemaId}-error`} data-testid="collection-schema-error" className="text-sm text-[var(--tnl-danger)]">{t("adminCollectionFields")}: {t("adminInvalidJsonValue")}</p> : null}
                            {visualFields.length === 0 ? (
                                <p className="rounded-lg border border-dashed border-[var(--tnl-border)] py-5 text-center text-xs text-[var(--tnl-body)]">
                                    {t("adminCollectionsEmptyFields")}
                                </p>
                            ) : (
                                <div className="space-y-2.5">
                                    {visualFields.map((f, idx) => (
                                        <AdminCard key={idx} className="!p-3 space-y-2.5">
                                            <div className="grid gap-2.5 lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:items-end">
                                                <div>
                                                    <label htmlFor={`${schemaId}-${idx}-label`} className="mb-1 block text-xs font-medium text-[var(--tnl-tan-text)]">{t("adminCollectionsFieldLabel")}</label>
                                                    <input
                                                        type="text"
                                                        className="tnl-field h-11 min-h-11 text-xs"
                                                        id={`${schemaId}-${idx}-label`}
                                                        value={f.label}
                                                        onChange={(e) => {
                                                            const label = e.target.value;
                                                            const next = [...visualFields];
                                                            const prevAuto = slugFieldKey(f.label);
                                                            const nextKey = (!f.key || f.key === prevAuto || f.key === `field_${idx + 1}`) ? slugFieldKey(label) : f.key;
                                                            next[idx] = { ...f, label, key: nextKey };
                                                            updateVisualFields(next);
                                                        }}
                                                    />
                                                </div>
                                                <div>
                                                    <label htmlFor={`${schemaId}-${idx}-key`} className="mb-1 block text-xs font-medium text-[var(--tnl-tan-text)]">{t("adminCollectionsFieldKey")}</label>
                                                    <input
                                                        type="text"
                                                        className="tnl-field h-11 min-h-11 font-mono text-xs"
                                                        id={`${schemaId}-${idx}-key`}
                                                        value={f.key}
                                                        onChange={(e) => {
                                                            const next = [...visualFields];
                                                            next[idx] = { ...f, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") };
                                                            updateVisualFields(next);
                                                        }}
                                                    />
                                                </div>
                                                <div>
                                                    <label htmlFor={`${schemaId}-${idx}-type`} className="mb-1 block text-xs font-medium text-[var(--tnl-tan-text)]">{t("adminCollectionsFieldType")}</label>
                                                    <AdminSelect
                                                        className="h-11 min-h-11 text-xs"
                                                        id={`${schemaId}-${idx}-type`}
                                                        value={f.type}
                                                        onChange={(e) => {
                                                            const next = [...visualFields];
                                                            next[idx] = { ...f, type: e.target.value };
                                                            updateVisualFields(next);
                                                        }}
                                                    >
                                                        {COLLECTION_FIELD_TYPES.map((ft) => (
                                                            <option key={ft.value} value={ft.value}>{isId ? ft.labelId : ft.label}</option>
                                                        ))}
                                                    </AdminSelect>
                                                </div>
                                                <div className="flex items-center gap-1">
                                                    <button type="button" disabled={idx === 0} onClick={() => { const next = [...visualFields]; [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]]; updateVisualFields(next); }} className="tnl-btn tnl-btn-outline h-11 min-h-11 min-w-11 px-2 disabled:opacity-40" aria-label={t("adminCollectionsMoveUp")}>
                                                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                                                    </button>
                                                    <button type="button" disabled={idx === visualFields.length - 1} onClick={() => { const next = [...visualFields]; [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]]; updateVisualFields(next); }} className="tnl-btn tnl-btn-outline h-11 min-h-11 min-w-11 px-2 disabled:opacity-40" aria-label={t("adminCollectionsMoveDown")}>
                                                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                                                    </button>
                                                    <button type="button" onClick={() => updateVisualFields(visualFields.filter((_, i) => i !== idx))} className="tnl-btn tnl-btn-outline h-11 min-h-11 min-w-11 px-2 text-[var(--tnl-danger)]" aria-label={t("adminCollectionsRemoveField")}>
                                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap items-center justify-between gap-3">
                                                <label className="inline-flex min-h-11 items-center gap-2 text-xs text-[var(--tnl-body)]">
                                                    <input
                                                        type="checkbox"
                                                        checked={Boolean(f.required)}
                                                        onChange={(e) => {
                                                            const next = [...visualFields];
                                                            next[idx] = { ...f, required: e.target.checked };
                                                            updateVisualFields(next);
                                                        }}
                                                    />
                                                    {t("adminCollectionsRequired")}
                                                </label>
                                                {f.type === "select" ? (
                                                    <div className="flex-1 min-w-[200px]">
                                                        <input
                                                            type="text"
                                                            className="tnl-field h-11 min-h-11 text-xs"
                                                            aria-label={`Options: ${f.label}`}
                                                            placeholder={t("adminCollectionsOptionsPlaceholder")}
                                                            value={optionDrafts[idx] ?? (f.options ?? []).join(", ")}
                                                            onChange={(e) => {
                                                                setOptionDrafts((old) => ({ ...old, [idx]: e.target.value }));
                                                                const next = [...visualFields];
                                                                next[idx] = { ...f, options: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) };
                                                                updateVisualFields(next, false);
                                                            }}
                                                        />
                                                    </div>
                                                ) : null}
                                            </div>
                                        </AdminCard>
                                    ))}
                                </div>
                            )}

                            <details className="pt-1">
                                <summary className="flex min-h-11 cursor-pointer items-center text-xs font-medium text-[var(--tnl-tan-text)]">
                                    {t("adminCollectionsEditSchemaJson")}
                                </summary>
                                <div className="mt-2">
                                    <label htmlFor="collection-fields" className="mb-1 block text-xs font-medium">{t("adminCollectionFields")}</label>
                                    <textarea id="collection-fields" name="fields" rows={4} className="tnl-field font-mono text-xs" value={fields} aria-invalid={!schemaValid} aria-describedby={!schemaValid ? `${schemaId}-error` : undefined} onChange={(e) => { setOptionDrafts({}); setFields(e.target.value); }} required />
                                </div>
                            </details>
                        </div>

                        <div>
                            <label htmlFor="collection-template" className="mb-1.5 block text-sm font-medium">{t("adminCollectionTemplate")}</label>
                            <AdminSelect id="collection-template" value={template} onChange={(e) => setTemplate(e.target.value)}>
                                {["cards", "list", "table"].map((item) => <option key={item}>{item}</option>)}
                            </AdminSelect>
                        </div>
                        <button type="submit" className="tnl-btn tnl-btn-primary" disabled={busy || !schemaValid}>{t(definitionId ? "adminSave" : "adminCreate")}</button>
                    </form>
                </Panel>
            ) : null}

            {definition ? (
                <Panel>
                    <h2 className="text-base font-semibold">{t("adminCollectionItems")}: {definition.name}</h2>
                    {canEdit ? <button type="button" className="tnl-btn tnl-btn-outline mt-3" onClick={() => editItem()}>{t("adminCollectionNewItem")}</button> : null}
                    {itemError ? <AdminErrorBanner message={adminError(itemError, t("adminCollectionError"))} onRetry={() => void refetchItems()} /> : null}
                    <ul className="mt-3 space-y-3">
                        {itemData?.items.map((item) => (
                            <li key={item.id} className="space-y-2 border-t border-[var(--tnl-border)] pt-3">
                                <p className="text-sm">{typeof item.values[definition.fields[0]?.key] === "string" ? item.values[definition.fields[0]?.key] as string : item.id} · {item.status}{item.has_draft ? ` · ${t("adminDraft")}` : ""}</p>
                                {canEdit ? (
                                    <div className="flex flex-wrap gap-2">
                                        <button type="button" className="tnl-btn tnl-btn-outline" onClick={() => editItem(item)}>{t("adminEdit")}</button>
                                        <AdminActionMenu
                                            label={t("adminRowActions").replace("{name}", typeof item.values[definition.fields[0]?.key] === "string" ? item.values[definition.fields[0]?.key] as string : item.id)}
                                            testId={`collection-item-actions-${item.id}`}
                                            iconOnly
                                            items={[
                                                ...(canPublish ? [{
                                                    id: "publish",
                                                    label: t("adminPublish"),
                                                    disabled: busy,
                                                    onSelect: () => act(() => apiPatch(`/admin/collections/${selected}/items/${item.id}`, { status: "published" })),
                                                    testId: `collection-item-publish-${item.id}`,
                                                }, ...(item.live_status === "published" || item.status === "published" ? [{
                                                    id: "unpublish",
                                                    label: t("adminUnpublish"),
                                                    disabled: busy,
                                                    onSelect: () => act(() => apiPatch(`/admin/collections/${selected}/items/${item.id}`, { status: "draft" })),
                                                    testId: `collection-item-unpublish-${item.id}`,
                                                }] : [])] : []),
                                                ...(canDeleteItems ? [{
                                                    id: "delete",
                                                    label: t("adminDelete"),
                                                    danger: true,
                                                    separatorBefore: true,
                                                    confirm: { question: t("adminPagesRemoveQuestion"), confirmLabel: t("adminConfirm") },
                                                    onSelect: () => act(async () => {
                                                        await apiDelete(`/admin/collections/${selected}/items/${item.id}`);
                                                        if (editing?.id === item.id) {
                                                            setEditing(null);
                                                            setShowItem(false);
                                                        }
                                                    }, true),
                                                    testId: `collection-item-delete-${item.id}`,
                                                }] : []),
                                            ]}
                                        />
                                    </div>
                                ) : null}
                            </li>
                        ))}
                    </ul>
                    {offset > 0 || (itemData?.total ?? 0) > 50 ? (
                        <div className="mt-3 flex items-center gap-3">
                            <button type="button" className="tnl-btn tnl-btn-outline" disabled={offset === 0} onClick={() => { setOffset((old) => Math.max(0, old - 50)); setShowItem(false); }}>{t("adminPrevious")}</button>
                            <span className="text-xs">{offset + 1}-{offset + (itemData?.items.length ?? 0)} / {itemData?.total}</span>
                            <button type="button" className="tnl-btn tnl-btn-outline" disabled={offset + 50 >= (itemData?.total ?? 0)} onClick={() => { setOffset((old) => old + 50); setShowItem(false); }}>{t("adminNext")}</button>
                        </div>
                    ) : null}
                    {showItem ? (
                        <form
                            className="mt-4 space-y-3 border-t border-[var(--tnl-border)] pt-4"
                            aria-label={t("adminCollectionData")}
                            onSubmit={(e) => {
                                e.preventDefault();
                                void act(async () => {
                                    const payload = { values, ...(editing ? { save_as_draft: true } : { status: "draft" }) };
                                    if (editing) await apiPatch(`/admin/collections/${selected}/items/${editing.id}`, payload);
                                    else await apiPost(`/admin/collections/${selected}/items`, payload);
                                    setShowItem(false);
                                });
                            }}
                        >
                            {definition.fields.map((field) => (
                                <div key={field.key} className="space-y-1">
                                    <label htmlFor={`collection-value-${field.key}`} className="block text-sm font-medium">{field.label}{field.required ? " *" : ""}</label>
                                    {field.type === "select" ? (
                                        <AdminSelect id={`collection-value-${field.key}`} data-testid={`collection-value-${field.key}`} value={typeof values[field.key] === "string" ? values[field.key] as string : ""} required={field.required} onChange={(e) => setValues((old) => ({ ...old, [field.key]: e.target.value }))}>
                                            <option value="" />
                                            {field.options?.map((option) => <option key={option}>{option}</option>)}
                                        </AdminSelect>
                                    ) : field.type === "textarea" || field.type === "html" ? (
                                        <textarea id={`collection-value-${field.key}`} data-testid={`collection-value-${field.key}`} className="tnl-field" rows={3} required={field.required} value={typeof values[field.key] === "string" ? values[field.key] as string : ""} onChange={(e) => setValues((old) => ({ ...old, [field.key]: e.target.value }))} />
                                    ) : field.type === "boolean" || field.type === "checkbox" ? (
                                        <AdminSwitch
                                            label={field.label}
                                            checked={Boolean(values[field.key])}
                                            onCheckedChange={(checked) => setValues((old) => ({ ...old, [field.key]: checked }))}
                                            testId={`collection-value-${field.key}`}
                                        />
                                    ) : field.type === "number" ? (
                                        <input
                                            id={`collection-value-${field.key}`}
                                            data-testid={`collection-value-${field.key}`}
                                            type="number"
                                            className="tnl-field"
                                            required={field.required}
                                            value={values[field.key] === undefined || values[field.key] === null ? "" : String(values[field.key])}
                                            onChange={(e) => setValues((old) => ({ ...old, [field.key]: e.target.value === "" ? "" : Number(e.target.value) }))}
                                        />
                                    ) : field.type === "date" ? (
                                        <input
                                            id={`collection-value-${field.key}`}
                                            data-testid={`collection-value-${field.key}`}
                                            type="date"
                                            className="tnl-field"
                                            required={field.required}
                                            value={typeof values[field.key] === "string" ? values[field.key] as string : ""}
                                            onChange={(e) => setValues((old) => ({ ...old, [field.key]: e.target.value }))}
                                        />
                                    ) : field.type === "media" ? (
                                        <InlineMediaField
                                            label={field.label}
                                            value={typeof values[field.key] === "string" ? values[field.key] as string : ""}
                                            onChange={(url) => setValues((old) => ({ ...old, [field.key]: url }))}
                                            defaultFolder="general"
                                            testId={`collection-value-${field.key}`}
                                        />
                                    ) : field.type === "tags" ? (
                                        <input
                                            id={`collection-value-${field.key}`}
                                            data-testid={`collection-value-${field.key}`}
                                            type="text"
                                            className="tnl-field"
                                            placeholder={t("adminCollectionsCommaTags")}
                                            value={tagDrafts[field.key] ?? (Array.isArray(values[field.key]) ? (values[field.key] as string[]).join(", ") : String(values[field.key] ?? ""))}
                                            onChange={(e) => { setTagDrafts((old) => ({ ...old, [field.key]: e.target.value })); setValues((old) => ({ ...old, [field.key]: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })); }}
                                        />
                                    ) : (
                                        <input
                                            id={`collection-value-${field.key}`}
                                            data-testid={`collection-value-${field.key}`}
                                            type={field.type === "url" ? "url" : "text"}
                                            className="tnl-field"
                                            required={field.required}
                                            value={typeof values[field.key] === "string" ? values[field.key] as string : String(values[field.key] ?? "")}
                                            onChange={(e) => setValues((old) => ({ ...old, [field.key]: e.target.value }))}
                                        />
                                    )}
                                </div>
                            ))}
                            <button type="submit" className="tnl-btn tnl-btn-primary" disabled={busy}>{t("adminDraftSave")}</button>
                            <button type="button" className="tnl-btn tnl-btn-outline ml-2" onClick={() => setShowItem(false)}>{t("adminCancel")}</button>
                        </form>
                    ) : null}
                </Panel>
            ) : null}
        </div>
    );
}
