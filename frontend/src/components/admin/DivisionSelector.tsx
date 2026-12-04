import { useId } from "react";
import { Check } from "lucide-react";
import { useAdminT } from "@/lib/i18n/admin-i18n";

export function DivisionSelector({ value, onChange, label, children }: { value: string[]; onChange: (value: string[]) => void; label?: string; children?: React.ReactNode }) {
    const t = useAdminT();
    const id = useId();
    const choices = [...new Set(["BPH", "Academic", "Research", "Social", "Internal", "External", ...value])];
    return (
        <fieldset className="space-y-2" aria-describedby={`${id}-help`}>
            <legend className="text-xs font-semibold uppercase tracking-wide text-[var(--tnl-tan-text)]">
                {label ?? t("adminDivisions")}
            </legend>
            <p id={`${id}-help`} className="text-xs text-[var(--tnl-body)]">{t("adminDivisionsHelp")}</p>
            <div className="flex flex-wrap gap-2">
                {choices.map((choice) => {
                    const checked = value.includes(choice);
                    return (
                        <label
                            key={choice}
                            className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                                checked
                                    ? "border-[var(--gsm-primary)] bg-[var(--gsm-primary)] text-white"
                                    : "border-[var(--tnl-border)] bg-[var(--tnl-surface)] text-[var(--tnl-body)] hover:bg-[var(--tnl-surface-2)]"
                            }`}
                        >
                            <input
                                type="checkbox"
                                className="sr-only"
                                checked={checked}
                                onChange={(e) => onChange(e.target.checked ? [...value, choice] : value.filter((v) => v !== choice))}
                            />
                            {checked ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
                            <span>{choice}</span>
                        </label>
                    );
                })}
            </div>
            {children}
        </fieldset>
    );
}
