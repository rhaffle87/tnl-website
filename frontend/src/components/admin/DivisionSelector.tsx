import { useId } from "react";
import { Check } from "lucide-react";
import { useAdminT, type AdminStringKey } from "@/lib/i18n/admin-i18n";

const CANONICAL_DIVISIONS: Array<{ value: string; label: string; labelKey?: AdminStringKey }> = [
    { value: "bph", label: "BPH", labelKey: "adminDivisionBph" },
    { value: "external", label: "External", labelKey: "adminDivisionExternal" },
    { value: "academic", label: "Academic", labelKey: "adminDivisionAcademic" },
    { value: "research", label: "Research", labelKey: "adminDivisionResearch" },
    { value: "social", label: "Social", labelKey: "adminDivisionSocial" },
    { value: "internal", label: "Internal", labelKey: "adminDivisionInternal" },
];

export function DivisionSelector({ value, onChange, label, children }: { value: string[]; onChange: (value: string[]) => void; label?: string; children?: React.ReactNode }) {
    const t = useAdminT();
    const id = useId();
    const known = new Set(CANONICAL_DIVISIONS.map((d) => d.value));
    const choices: Array<{ value: string; label: string; labelKey?: AdminStringKey }> = [
        ...CANONICAL_DIVISIONS,
        ...value.filter((v) => !known.has(v)).map((v) => ({ value: v, label: v })),
    ];
    return (
        <fieldset className="space-y-2" aria-describedby={`${id}-help`}>
            <legend className="text-xs font-semibold uppercase tracking-wide text-[var(--tnl-tan-text)]">
                {label ?? t("adminDivisions")}
            </legend>
            <p id={`${id}-help`} className="text-xs text-[var(--tnl-body)]">{t("adminDivisionsHelp")}</p>
            <div className="flex flex-wrap gap-2">
                {choices.map((choice) => {
                    const checked = value.includes(choice.value);
                    return (
                        <label
                            key={choice.value}
                            className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors focus-within:ring-2 focus-within:ring-[var(--gsm-border-focus)] focus-within:ring-offset-1 ${
                                checked
                                    ? "border-[var(--tnl-green)] bg-[var(--tnl-green)] text-[var(--primary-foreground)]"
                                    : "border-[var(--tnl-border)] bg-[var(--tnl-surface)] text-[var(--tnl-body)] hover:bg-[var(--tnl-surface-2)]"
                            }`}
                        >
                            <input
                                type="checkbox"
                                className="sr-only"
                                checked={checked}
                                onChange={(e) => onChange(e.target.checked ? [...value, choice.value] : value.filter((v) => v !== choice.value))}
                            />
                            {checked ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
                            <span>{choice.labelKey ? t(choice.labelKey) : choice.label}</span>
                        </label>
                    );
                })}
            </div>
            {children}
        </fieldset>
    );
}
