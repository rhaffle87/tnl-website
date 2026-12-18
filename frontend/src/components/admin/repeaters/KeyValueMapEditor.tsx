import { useState } from "react";
import { JsonValueField } from "@/components/admin/JsonValueField";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { AdminActionMenu } from "@/components/admin/AdminActions";
import {
    Linkedin,
    Instagram,
    Github,
    Globe,
    FileText,
    GraduationCap,
    Award,
    BookOpen,
    Fingerprint,
    Plus,
    Trash2,
    Code,
    AlertCircle,
    Check,
} from "lucide-react";

export interface PresetKeyConfig {
    key: string;
    label: string;
    labelId?: string;
    placeholder?: string;
    placeholderId?: string;
    icon?: "linkedin" | "instagram" | "scholar" | "scopus" | "sinta" | "orcid" | "github" | "website" | "cv";
    validateUrl?: boolean;
}

export const POST_SEO_PRESETS: PresetKeyConfig[] = [
    { key: "title", label: "SEO title", labelId: "Judul SEO", placeholder: "Optional override for the document title", placeholderId: "Judul kustom opsional untuk tag dokumen" },
    { key: "description", label: "SEO description", labelId: "Deskripsi SEO", placeholder: "Short summary for search and social cards", placeholderId: "Ringkasan singkat untuk mesin pencari & pratinjau tautan" },
    { key: "og_image_url", label: "Social preview image", labelId: "Gambar pratinjau sosial", placeholder: "/api/media-files/... or https://...", placeholderId: "/api/media-files/... atau https://...", icon: "website" },
];

export const MEMBER_SOCIAL_PRESETS: PresetKeyConfig[] = [
    { key: "linkedin", label: "LinkedIn", placeholder: "https://linkedin.com/in/username", icon: "linkedin", validateUrl: true },
    { key: "instagram", label: "Instagram", placeholder: "https://instagram.com/username or @handle", placeholderId: "https://instagram.com/username atau @handle", icon: "instagram" },
    { key: "scholar", label: "Google Scholar", placeholder: "https://scholar.google.com/citations?user=...", icon: "scholar", validateUrl: true },
    { key: "scopus", label: "Scopus Author ID", labelId: "ID Penulis Scopus", placeholder: "https://scopus.com/authid/detail.uri?authorId=...", icon: "scopus", validateUrl: true },
    { key: "sinta", label: "SINTA ID", labelId: "ID SINTA", placeholder: "https://sinta.kemdikbud.go.id/authors/profile/...", icon: "sinta", validateUrl: true },
    { key: "orcid", label: "ORCID iD", placeholder: "https://orcid.org/0000-0000-0000-0000", icon: "orcid", validateUrl: true },
    { key: "github", label: "GitHub", placeholder: "https://github.com/username", icon: "github", validateUrl: true },
    { key: "website", label: "Personal Website", labelId: "Situs Pribadi", placeholder: "https://yourwebsite.com", placeholderId: "https://situsanda.com", icon: "website", validateUrl: true },
    { key: "cv_url", label: "Curriculum Vitae (PDF)", labelId: "Daftar Riwayat Hidup / CV (PDF)", placeholder: "https://... or /api/media-files/...", placeholderId: "https://... atau /api/media-files/...", icon: "cv" },
];

export interface KeyValueMapEditorProps {
    label?: string;
    value: Record<string, unknown> | string | null | undefined;
    onChange: (val: Record<string, unknown>) => void;
    onValidityChange?: (valid: boolean) => void;
    presetKeys?: PresetKeyConfig[];
    help?: string;
    testId?: string;
    keyPlaceholder?: string;
    valuePlaceholder?: string;
    initialDraft?: PropertyEditorDraft;
    onDraftChange?: (draft: PropertyEditorDraft) => void;
}

export interface PropertyEditorDraft { rawText?: string; fields: Record<string, string> }

function renderPresetIcon(icon?: string) {
    switch (icon) {
        case "linkedin":
            return <Linkedin className="h-4 w-4 text-[#0077B5]" aria-hidden="true" />;
        case "instagram":
            return <Instagram className="h-4 w-4 text-[#E4405F]" aria-hidden="true" />;
        case "github":
            return <Github className="h-4 w-4 text-[var(--foreground)]" aria-hidden="true" />;
        case "scholar":
            return <GraduationCap className="h-4 w-4 text-[#4285F4]" aria-hidden="true" />;
        case "scopus":
            return <BookOpen className="h-4 w-4 text-[#FF8C00]" aria-hidden="true" />;
        case "sinta":
            return <Award className="h-4 w-4 text-[#10B981]" aria-hidden="true" />;
        case "orcid":
            return <Fingerprint className="h-4 w-4 text-[#A6CE39]" aria-hidden="true" />;
        case "cv":
            return <FileText className="h-4 w-4 text-[var(--tnl-warning)]" aria-hidden="true" />;
        case "website":
        default:
            return <Globe className="h-4 w-4 text-[var(--tnl-muted)]" aria-hidden="true" />;
    }
}

export function KeyValueMapEditor({
    label,
    value,
    onChange,
    presetKeys,
    help,
    testId = "key-value-editor",
    keyPlaceholder,
    valuePlaceholder,
    onValidityChange,
    initialDraft,
    onDraftChange,
}: KeyValueMapEditorProps) {
    const t = useAdminT();
    const isId = t("adminLocaleCode") === "ID";
    const keyHint = keyPlaceholder ?? t("adminPropsKeyPlaceholder");
    const valueHint = valuePlaceholder ?? t("adminPropsValuePlaceholder");
    const [rawMode, setRawMode] = useState(initialDraft?.rawText !== undefined);
    const [rawJsonText, setRawJsonText] = useState(initialDraft?.rawText ?? "");
    const [fieldDrafts, setFieldDrafts] = useState<Record<string, string>>(initialDraft?.fields ?? {});
    const [jsonError, setJsonError] = useState<string | null>(() => {
        if (initialDraft?.rawText === undefined) return null;
        try {
            const parsed = initialDraft.rawText.trim() ? JSON.parse(initialDraft.rawText) : {};
            return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
                ? null
                : t("adminPropsObject");
        } catch {
            return t("adminPagesInvalidJson");
        }
    });

    const [invalidKeys, setInvalidKeys] = useState<string[]>(() => Object.entries(initialDraft?.fields ?? {}).filter(([key, text]) => {
        const field = typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;
        if (typeof field === "number") return text.trim() === "" || !Number.isFinite(Number(text));
        try { JSON.parse(text); return false; } catch { return true; }
    }).map(([key]) => key));
    const normalizedMap: Record<string, unknown> = (() => {
        if (!value) return {};
        if (typeof value === "string") {
            try {
                const parsed = JSON.parse(value);
                if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) return parsed;
            } catch {
                return {};
            }
        }
        if (typeof value === "object" && !Array.isArray(value)) return value;
        return {};
    })();

    // Custom non-preset keys
    const customKeys = presetKeys
        ? Object.keys(normalizedMap).filter((k) => !presetKeys.some((p) => p.key === k))
        : Object.keys(normalizedMap);

    const updateKey = (key: string, val: unknown) => {
        const next = { ...normalizedMap, [key]: val };
        onChange(next);
    };

    const removeCustomKey = (key: string) => {
        const next = { ...normalizedMap };
        delete next[key];
        const remaining = invalidKeys.filter((k) => k !== key);
        setInvalidKeys(remaining);
        if (key in fieldDrafts) {
            const nextDrafts = { ...fieldDrafts };
            delete nextDrafts[key];
            setFieldDrafts(nextDrafts);
            onDraftChange?.({ fields: nextDrafts });
        }
        onValidityChange?.(remaining.length === 0);
        onChange(next);
    };

    const addCustomEntry = () => {
        let candidate = "custom_field";
        let count = 1;
        while (candidate in normalizedMap) {
            candidate = `custom_field_${count++}`;
        }
        const next = { ...normalizedMap, [candidate]: "" };
        onChange(next);
    };

    const renameCustomKey = (oldKey: string, newKeyRaw: string): boolean => {
        const newKey = newKeyRaw.trim();
        if (!newKey || newKey === oldKey) return true;
        if (Object.hasOwn(normalizedMap, newKey)) {
            setJsonError(t("adminPropsKeyExists"));
            return false;
        }
        const next = Object.fromEntries(Object.entries(normalizedMap).map(([k, v]) => [k === oldKey ? newKey : k, v]));
        if (invalidKeys.includes(oldKey)) {
            const mappedInvalid = invalidKeys.map((k) => (k === oldKey ? newKey : k));
            setInvalidKeys(mappedInvalid);
            onValidityChange?.(mappedInvalid.length === 0);
        }
        if (oldKey in fieldDrafts) {
            const nextDrafts = Object.fromEntries(Object.entries(fieldDrafts).map(([k, v]) => [k === oldKey ? newKey : k, v]));
            setFieldDrafts(nextDrafts);
            onDraftChange?.({ fields: nextDrafts });
        }
        setJsonError(null);
        onChange(next);
        return true;
    };

    const toggleRawMode = () => {
        if (!rawMode) {
            if (invalidKeys.length && !window.confirm(t("adminPagesDiscardChanges"))) return;
            setRawJsonText(JSON.stringify(normalizedMap, null, 2));
            setFieldDrafts({});
            onDraftChange?.({ rawText: JSON.stringify(normalizedMap, null, 2), fields: {} });
            setInvalidKeys([]);
            onValidityChange?.(true);
            setJsonError(null);
            setRawMode(true);
        } else {
            // Validate before leaving raw mode
            try {
                const parsed = rawJsonText.trim() ? JSON.parse(rawJsonText) : {};
                if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
                    setJsonError(t("adminPropsObject"));
                    return;
                }
                onChange(parsed);
                onValidityChange?.(true);
                setInvalidKeys([]);
                setFieldDrafts({});
                setJsonError(null);
                setRawMode(false);
                onDraftChange?.({ fields: {} });
            } catch {
                setJsonError(t("adminPagesInvalidJson"));
            }
        }
    };

    const handleRawTextChange = (text: string) => {
        setRawJsonText(text);
        onDraftChange?.({ rawText: text, fields: {} });
        try {
            const parsed = text.trim() ? JSON.parse(text) : {};
            if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
                setJsonError(null);
                onChange(parsed);
                onValidityChange?.(true);
            } else {
                setJsonError(t("adminPropsObject"));
                onValidityChange?.(false);
            }
        } catch {
            setJsonError(t("adminPagesInvalidJson"));
            onValidityChange?.(false);
        }
    };

    return (
        <div className="space-y-3 rounded-xl border p-4 transition-colors" style={{ backgroundColor: "var(--card)", borderColor: "var(--tnl-border)" }} data-testid={testId}>
            {/* Header row */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5" style={{ borderColor: "var(--tnl-border)" }}>
                <div>
                    {label && <h4 className="text-sm font-semibold tracking-tight">{label}</h4>}
                    {help && <p className="text-xs mt-0.5" style={{ color: "var(--tnl-tan-text)" }}>{help}</p>}
                </div>
                <button
                    type="button"
                    onClick={toggleRawMode}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded px-2.5 py-1 text-xs font-mono font-medium transition-colors hover:bg-[var(--tnl-surface-2)]"
                    style={{ color: rawMode ? "var(--gsm-accent)" : "var(--tnl-tan-text)" }}
                    data-testid={`${testId}-raw-toggle`}
                >
                    <Code className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t(rawMode ? "adminPropsVisualEditor" : "adminPropsRawJson")}</span>
                </button>
            </div>

            {/* Raw JSON View */}
            {rawMode ? (
                <div className="space-y-2">
                    <textarea
                        id={`${testId}-raw-input`}
                        value={rawJsonText}
                        onChange={(e) => handleRawTextChange(e.target.value)}
                        rows={7}
                        aria-label={label ? `${label} JSON` : "JSON"}
                        aria-invalid={jsonError ? true : undefined}
                        aria-describedby={jsonError ? `${testId}-raw-error` : undefined}
                        className="w-full rounded-lg border p-2.5 font-mono text-xs outline-none focus:ring-2 focus:ring-[var(--gsm-emerald)]/30 focus:border-[var(--gsm-emerald)]"
                        style={{ backgroundColor: "var(--tnl-surface-2)", borderColor: jsonError ? "var(--tnl-danger)" : "var(--tnl-border)" }}
                        data-testid={`${testId}-raw-textarea`}
                    />
                    {jsonError && (
                        <div id={`${testId}-raw-error`} role="alert" className="flex items-center gap-1.5 text-xs text-[var(--tnl-danger)]">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{jsonError}</span>
                        </div>
                    )}
                </div>
            ) : (
                /* Visual Form View */
                <div className="space-y-4">
                    {jsonError ? <p role="alert" className="text-xs text-[var(--tnl-danger)]">{jsonError}</p> : null}
                    {/* Preset Keys Grid */}
                    {presetKeys && presetKeys.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {presetKeys.map((item) => {
                                const presetLabel = isId && item.labelId ? item.labelId : item.label;
                                const presetPlaceholder = (isId && item.placeholderId ? item.placeholderId : item.placeholder) || t("adminPropsEnterValue").replace("{label}", presetLabel);
                                const currentVal = typeof normalizedMap[item.key] === "string" ? normalizedMap[item.key] as string : "";
                                const hasValue = Boolean(currentVal.trim());
                                const isInvalidUrl =
                                    item.validateUrl &&
                                    hasValue &&
                                    !currentVal.startsWith("http://") &&
                                    !currentVal.startsWith("https://") &&
                                    !currentVal.startsWith("/api/");

                                return (
                                    <div key={item.key} className="space-y-1">
                                        <div className="flex items-center justify-between text-xs font-medium">
                                            <span className="flex items-center gap-1.5">
                                                {renderPresetIcon(item.icon)}
                                                <span>{presetLabel}</span>
                                            </span>
                                            {hasValue && !isInvalidUrl && (
                                                <Check className="h-3 w-3 text-[var(--tnl-emerald-text)]" aria-hidden="true" />
                                            )}
                                        </div>
                                        <input
                                            aria-label={presetLabel}
                                            type="text"
                                            value={currentVal}
                                            onChange={(e) => updateKey(item.key, e.target.value)}
                                            placeholder={presetPlaceholder}
                                            className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none transition-colors focus:ring-2 focus:ring-[var(--gsm-emerald)]/30 focus:border-[var(--gsm-emerald)]"
                                            style={{
                                                backgroundColor: "var(--tnl-surface-2)",
                                                borderColor: isInvalidUrl ? "var(--tnl-danger)" : "var(--tnl-border)",
                                            }}
                                            data-testid={`${testId}-preset-${item.key}`}
                                        />
                                        {isInvalidUrl && (
                                            <p className="text-xs text-[var(--tnl-warning)]">
                                                {t("adminPropsUrlTip")}
                                            </p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Custom Keys Section */}
                    {customKeys.length > 0 && (
                        <div className="space-y-2 border-t pt-3" style={{ borderColor: "var(--tnl-border)" }}>
                            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--tnl-tan-text)" }}>
                                {t(presetKeys ? "adminPropsCustomProperties" : "adminPropsProperties")}
                            </div>
                            <div className="space-y-2">
                                {customKeys.map((keyName) => (
                                    <div key={keyName} className="flex flex-wrap items-start gap-2 sm:flex-nowrap">
                                        <input
                                            type="text"
                                            defaultValue={keyName}
                                            onBlur={(e) => {
                                                if (!renameCustomKey(keyName, e.target.value)) {
                                                    e.target.value = keyName;
                                                }
                                            }}
                                            placeholder={keyHint}
                                            aria-label={`${keyHint}: ${keyName}`}
                                            className="min-h-11 w-full rounded-lg border px-2.5 py-1.5 font-mono text-sm outline-none focus:ring-2 focus:ring-[var(--gsm-emerald)]/30 focus:border-[var(--gsm-emerald)] sm:w-1/3"
                                            style={{ backgroundColor: "var(--tnl-surface-2)", borderColor: "var(--tnl-border)" }}
                                            data-testid={`${testId}-key-${keyName}`}
                                        />
                                        <div className="min-w-0 flex-1">
                                            <JsonValueField value={normalizedMap[keyName]} initialDraft={fieldDrafts[keyName]} onDraftChange={(text) => {
                                                const fields = { ...fieldDrafts, [keyName]: text };
                                                setFieldDrafts(fields);
                                                onDraftChange?.({ fields });
                                            }} onChange={(next) => updateKey(keyName, next)} label={`${valueHint}: ${keyName}`} testId={`${testId}-val-${keyName}`} onValidityChange={(valid) => {
                                                const next = valid ? invalidKeys.filter((k) => k !== keyName) : [...new Set([...invalidKeys, keyName])];
                                                setInvalidKeys(next);
                                                onValidityChange?.(next.length === 0);
                                            }} />
                                        </div>
                                         <AdminActionMenu
                                             label={t("adminRowActions").replace("{name}", keyName)}
                                             testId={`${testId}-actions-${keyName}`}
                                             iconOnly
                                             items={[{
                                                 id: `${testId}-remove-${keyName}`,
                                                 label: `${t("adminRemove")} ${keyName}`,
                                                 testId: `${testId}-remove-${keyName}`,
                                                 icon: Trash2,
                                                 danger: true,
                                                 confirm: { question: t("adminConfirmQuestion"), confirmLabel: t("adminConfirm") },
                                                 onSelect: () => removeCustomKey(keyName),
                                             }]}
                                         />
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Add Custom Button */}
                    <button
                        type="button"
                        onClick={addCustomEntry}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-dashed px-3 py-1.5 text-xs font-medium transition-colors hover:border-[var(--gsm-emerald)] hover:text-[var(--tnl-link)]"
                        style={{ borderColor: "var(--tnl-border)", color: "var(--foreground)" }}
                        data-testid={`${testId}-add-custom`}
                    >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t(presetKeys ? "adminPropsAddLink" : "adminPropsAddProperty")}</span>
                    </button>
                </div>
            )}
        </div>
    );
}
