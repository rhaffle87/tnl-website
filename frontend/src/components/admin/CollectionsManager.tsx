import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api/api";
import { useMe } from "@/lib/api/hooks";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { JsonValueField } from "@/components/admin/JsonValueField";
import { InlineMediaField } from "@/components/admin/media";
import { AdminCard, AdminErrorBanner, AdminPageHeader, AdminSelect, AdminSwitch, ConfirmButton, Panel, adminError } from "@/pages/admin/AdminUI";
import { AdminActionMenu } from "@/components/admin/AdminActions";

interface CollectionField { key: string; label: string; type: string; required?: boolean; options?: string[] }
interface Collection { id: string; key: string; name: string; fields: CollectionField[]; template?: string }
interface CollectionItem { id: string; values: Record<string, unknown>; status: string; has_draft?: boolean; live_status?: string }

const COLLECTION_FIELD_TYPES = [
    { value: "text", label: "Short text" },
    { value: "textarea", label: "Long text" },
    { value: "number", label: "Number" },
    { value: "boolean", label: "Yes / No toggle" },
    { value: "select", label: "Dropdown choices" },
    { value: "date", label: "Date" },
    { value: "url", label: "Link / URL" },
    { value: "image", label: "Image" },
    { value: "tags", label: "Tags (comma-separated)" },
    { value: "json", label: "Structured data (JSON)" },
];

function slugFieldKey(label: string): string {
    return label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "field";
}

function parseFieldsSafe(raw: string): CollectionField[] {
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as CollectionField[]) : [];
    } catch {
        return [];
    }
}

export function CollectionsManager() {
    const t = useAdminT();
    const qc = useQueryClient();
    const { data: me } = useMe();
    const canDefine = me?.role === "super_admin";
    const canPublish = me?.role === "super_admin" || me?.role === "editor";
    const canEdit = canPublish || me?.role === "contributor";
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
    const [invalidKeys, setInvalidKeys] = useState<string[]>([]);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const { data, error: listError, refetch } = useQuery({ queryKey: ["admin", "collections"], queryFn: () => apiGet<{ items: Collection[] }>("/admin/collections"), retry: false });
    const definition = data?.items.find((entry) => entry.key === selected);
    const { data: itemData, error: itemError, refetch: refetchItems } = useQuery({ queryKey: ["admin", "collection-items", selected, offset], queryFn: () => apiGet<{ items: CollectionItem[]; total: number }>(`/admin/collections/${encodeURIComponent(selected)}/items?limit=50&offset=${offset}`), enabled: Boolean(selected), retry: false });

    const visualFields = parseFieldsSafe(fields);
    const updateVisualFields = (next: CollectionField[]) => {
        setFields(JSON.stringify(next, null, 2));
    };

    const act = async (fn: () => Promise<unknown>, keepConfirmationOpen = false) => {
        if (busy) return;
        setBusy(true); setError("");
        try {
            await fn();
            await qc.invalidateQueries({ queryKey: ["admin", "collections"] });
            await qc.invalidateQueries({ queryKey: ["admin", "collection-items"] });
            void qc.invalidateQueries({ queryKey: ["public", "collections"] });
        } catch (err) {
            setError(adminError(err, t("adminCollectionError")));
            if (keepConfirmationOpen) throw err;
        }
        finally { setBusy(false); }
    };

    const editDefinition = (entry?: Collection) => {
        setDefinitionId(entry?.id ?? null); setName(entry?.name ?? ""); setKey(entry?.key ?? "");
        setFields(JSON.stringify(entry?.fields ?? [], null, 2)); setTemplate(entry?.template ?? "cards");
    };

    const editItem = (item?: CollectionItem) => {
        setEditing(item ?? null); setValues(item?.values ?? {}); setInvalidKeys([]); setShowItem(true);
    };

    return (
        <div className="space-y-5" data-testid="collections-manager">
            <AdminPageHeader
                title={t("adminCollections")}
                description="Design custom content types with visual fields, then add and publish items."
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
                                    <ConfirmButton label={t("adminDelete")} question={t("adminCollectionDeleteQuestion")} confirmLabel={t("adminConfirm")} onConfirm={() => void act(async () => { await apiDelete(`/admin/collections/${definition.id}`); setSelected(""); editDefinition(); })} testId="collection-delete" />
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
                                    if (!definitionId && !key) setKey(slugFieldKey(nextName));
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
                                    <p className="text-sm font-semibold text-[var(--tnl-heading)]">Collection Fields</p>
                                    <p className="text-xs text-[var(--tnl-body)]">Add fields visually without writing JSON. Embed on any page via the Collection list widget.</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => updateVisualFields([...visualFields, { key: `field_${visualFields.length + 1}`, label: `Field ${visualFields.length + 1}`, type: "text", required: false }])}
                                    className="tnl-btn tnl-btn-outline h-9 min-h-[36px] text-xs"
                                    data-testid="collection-add-field-button"
                                >
                                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                    Add field
                                </button>
                            </div>

                            {visualFields.length === 0 ? (
                                <p className="rounded-lg border border-dashed border-[var(--tnl-border)] py-5 text-center text-xs text-[var(--tnl-body)]">
                                    No fields yet. Click “Add field” to define what each item stores.
                                </p>
                            ) : (
                                <div className="space-y-2.5">
                                    {visualFields.map((f, idx) => (
                                        <AdminCard key={idx} className="!p-3 space-y-2.5">
                                            <div className="grid gap-2.5 sm:grid-cols-[1.2fr_1fr_1fr_auto] sm:items-end">
                                                <div>
                                                    <label className="mb-1 block text-xs font-medium text-[var(--tnl-tan-text)]">Label</label>
                                                    <input
                                                        type="text"
                                                        className="tnl-field h-9 text-xs"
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
                                                    <label className="mb-1 block text-xs font-medium text-[var(--tnl-tan-text)]">Field ID</label>
                                                    <input
                                                        type="text"
                                                        className="tnl-field h-9 font-mono text-xs"
                                                        value={f.key}
                                                        onChange={(e) => {
                                                            const next = [...visualFields];
                                                            next[idx] = { ...f, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") };
                                                            updateVisualFields(next);
                                                        }}
                                                    />
                                                </div>
                                                <div>
                                                    <label className="mb-1 block text-xs font-medium text-[var(--tnl-tan-text)]">Type</label>
                                                    <AdminSelect
                                                        className="h-9 min-h-[36px] text-xs"
                                                        value={f.type}
                                                        onChange={(e) => {
                                                            const next = [...visualFields];
                                                            next[idx] = { ...f, type: e.target.value };
                                                            updateVisualFields(next);
                                                        }}
                                                    >
                                                        {COLLECTION_FIELD_TYPES.map((ft) => (
                                                            <option key={ft.value} value={ft.value}>{ft.label}</option>
                                                        ))}
                                                    </AdminSelect>
                                                </div>
                                                <div className="flex items-center gap-1">
                                                    <button type="button" disabled={idx === 0} onClick={() => { const next = [...visualFields]; [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]]; updateVisualFields(next); }} className="tnl-btn tnl-btn-outline h-9 min-h-[36px] px-2 disabled:opacity-40" aria-label="Move field up">
                                                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                                                    </button>
                                                    <button type="button" disabled={idx === visualFields.length - 1} onClick={() => { const next = [...visualFields]; [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]]; updateVisualFields(next); }} className="tnl-btn tnl-btn-outline h-9 min-h-[36px] px-2 disabled:opacity-40" aria-label="Move field down">
                                                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                                                    </button>
                                                    <button type="button" onClick={() => updateVisualFields(visualFields.filter((_, i) => i !== idx))} className="tnl-btn tnl-btn-outline h-9 min-h-[36px] px-2 text-[var(--tnl-danger)]" aria-label="Remove field">
                                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap items-center justify-between gap-3">
                                                <label className="inline-flex items-center gap-2 text-xs text-[var(--tnl-body)]">
                                                    <input
                                                        type="checkbox"
                                                        checked={Boolean(f.required)}
                                                        onChange={(e) => {
                                                            const next = [...visualFields];
                                                            next[idx] = { ...f, required: e.target.checked };
                                                            updateVisualFields(next);
                                                        }}
                                                    />
                                                    Required
                                                </label>
                                                {f.type === "select" ? (
                                                    <div className="flex-1 min-w-[200px]">
                                                        <input
                                                            type="text"
                                                            className="tnl-field h-8 text-xs"
                                                            placeholder="Dropdown options (comma-separated)"
                                                            value={(f.options ?? []).join(", ")}
                                                            onChange={(e) => {
                                                                const next = [...visualFields];
                                                                next[idx] = { ...f, options: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) };
                                                                updateVisualFields(next);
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
                                <summary className="cursor-pointer text-xs font-medium text-[var(--tnl-tan-text)]">
                                    Advanced: Edit schema as JSON
                                </summary>
                                <div className="mt-2">
                                    <label htmlFor="collection-fields" className="mb-1 block text-xs font-medium">{t("adminCollectionFields")}</label>
                                    <textarea id="collection-fields" name="fields" rows={4} className="tnl-field font-mono text-xs" value={fields} onChange={(e) => setFields(e.target.value)} required />
                                </div>
                            </details>
                        </div>

                        <div>
                            <label htmlFor="collection-template" className="mb-1.5 block text-sm font-medium">{t("adminCollectionTemplate")}</label>
                            <AdminSelect id="collection-template" value={template} onChange={(e) => setTemplate(e.target.value)}>
                                {["cards", "list", "table"].map((item) => <option key={item}>{item}</option>)}
                            </AdminSelect>
                        </div>
                        <button type="submit" className="tnl-btn tnl-btn-primary" disabled={busy}>{t(definitionId ? "adminSave" : "adminCreate")}</button>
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
                                                {
                                                    id: "delete",
                                                    label: t("adminDelete"),
                                                    danger: true,
                                                    separatorBefore: true,
                                                    confirm: { question: t("adminPagesRemoveQuestion"), confirmLabel: t("adminConfirm") },
                                                    onSelect: () => act(() => apiDelete(`/admin/collections/${selected}/items/${item.id}`), true),
                                                    testId: `collection-item-delete-${item.id}`,
                                                },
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
                                if (invalidKeys.length) return;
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
                                    ) : field.type === "image" ? (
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
                                            placeholder="Comma-separated tags"
                                            value={Array.isArray(values[field.key]) ? (values[field.key] as string[]).join(", ") : String(values[field.key] ?? "")}
                                            onChange={(e) => setValues((old) => ({ ...old, [field.key]: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) }))}
                                        />
                                    ) : field.type === "json" ? (
                                        <JsonValueField label={field.label} testId={`collection-value-${field.key}`} value={values[field.key] ?? {}} onChange={(next) => setValues((old) => ({ ...old, [field.key]: next }))} onValidityChange={(valid) => setInvalidKeys((old) => valid ? old.filter((item) => item !== field.key) : [...new Set([...old, field.key])])} />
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
                            <button type="submit" className="tnl-btn tnl-btn-primary" disabled={busy || invalidKeys.length > 0}>{t("adminDraftSave")}</button>
                            <button type="button" className="tnl-btn tnl-btn-outline ml-2" onClick={() => setShowItem(false)}>{t("adminCancel")}</button>
                        </form>
                    ) : null}
                </Panel>
            ) : null}
        </div>
    );
}
