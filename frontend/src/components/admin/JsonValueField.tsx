import { useState } from "react";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { AdminSwitch } from "@/components/admin/controls";

/** Keep JSON types intact; invalid edits never replace the last valid value. */
export function JsonValueField({ value, onChange, label, testId, onValidityChange, initialDraft, onDraftChange }: {
    value: unknown;
    onChange: (value: unknown) => void;
    label: string;
    testId: string;
    onValidityChange?: (valid: boolean) => void;
    initialDraft?: string;
    onDraftChange?: (text: string) => void;
}) {
    const [text, setText] = useState<string | null>(initialDraft ?? null);
    const [error, setError] = useState(() => {
        if (initialDraft === undefined) return false;
        if (typeof value === "number") return !initialDraft.trim() || !Number.isFinite(Number(initialDraft));
        try { JSON.parse(initialDraft); return false; } catch { return true; }
    });
    const t = useAdminT();
    if (typeof value === "boolean") {
        return <AdminSwitch id={testId} label={label} checked={value} onCheckedChange={onChange} testId={testId} />;
    }
    if (typeof value === "number") {
        return <><input id={testId} type="number" step="any" className="tnl-field text-sm" value={text ?? value} aria-label={label} aria-invalid={error || undefined} aria-describedby={error ? `${testId}-error` : undefined} data-testid={testId} onChange={(e) => {
            const next = e.target.value;
            setText(next);
            onDraftChange?.(next);
            const valid = next.trim() !== "" && Number.isFinite(Number(next));
            setError(!valid);
            onValidityChange?.(valid);
            if (valid) onChange(Number(next));
        }} />{error ? <p id={`${testId}-error`} role="alert" className="mt-1 text-xs text-[var(--tnl-danger)]">{t("adminInvalidNumberValue")}</p> : null}</>;
    }
    if (typeof value === "string" || value === undefined) {
        return <input id={testId} type="text" className="tnl-field text-sm" value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value)} aria-label={label} data-testid={testId} />;
    }
    return <><textarea id={testId} rows={4} className="tnl-field font-mono text-xs" value={text ?? JSON.stringify(value, null, 2)} aria-label={label} aria-invalid={error || undefined} aria-describedby={error ? `${testId}-error` : undefined} data-testid={testId} onChange={(e) => {
        setText(e.target.value);
        onDraftChange?.(e.target.value);
        try {
            const parsed: unknown = JSON.parse(e.target.value);
            setError(false);
            onValidityChange?.(true);
            onChange(parsed);
        } catch {
            setError(true);
            onValidityChange?.(false);
        }
    }} />{error ? <p id={`${testId}-error`} role="alert" className="mt-1 text-xs text-[var(--tnl-danger)]">{t("adminInvalidJsonValue")}</p> : null}</>;
}
