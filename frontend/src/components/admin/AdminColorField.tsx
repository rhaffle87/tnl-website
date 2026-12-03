import { useId, useState } from "react";
import { useAdminT } from "@/lib/i18n/admin-i18n";

function pickerColor(value: string): { hex: string; alpha: number; alphaText?: string; hexAlpha?: string } | null {
    const raw = value.trim();
    const hex = raw.match(/^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i);
    if (hex) {
        const expanded = hex[1].length <= 4 ? [...hex[1]].map((digit) => digit + digit).join("") : hex[1];
        const hexAlpha = expanded.length === 8 ? expanded.slice(6) : undefined;
        return { hex: `#${expanded.slice(0, 6)}`, alpha: hexAlpha === undefined ? 1 : parseInt(hexAlpha, 16) / 255, hexAlpha };
    }
    if (raw.toLowerCase() === "transparent") return { hex: "#000000", alpha: 0, alphaText: "0" };
    const rgb = raw.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0?\.\d+|[01](?:\.\d+)?))?\s*\)$/i);
    if (!rgb || rgb.slice(1, 4).some((channel) => Number(channel) > 255) || (rgb[4] !== undefined && Number(rgb[4]) > 1)) return null;
    return { hex: `#${rgb.slice(1, 4).map((channel) => Number(channel).toString(16).padStart(2, "0")).join("")}`, alpha: Number(rgb[4] ?? 1), alphaText: rgb[4] };
}

export function opaqueColorForContrast(value: string): string {
    const color = pickerColor(value);
    return /^rgba?\(/i.test(value.trim()) && color?.alpha === 1 ? color.hex : value;
}

function rgba(hex: string, alpha: string): string {
    return `rgba(${[1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16)).join(", ")}, ${alpha})`;
}

export function AdminColorField({
    label,
    description,
    value,
    onChange,
    disabled = false,
    allowAlpha = false,
    testId,
    pickerTestId,
}: {
    label: string;
    description?: string;
    value: string;
    onChange: (value: string) => void;
    disabled?: boolean;
    allowAlpha?: boolean;
    testId: string;
    pickerTestId?: string;
}) {
    const t = useAdminT();
    const id = useId();
    const color = pickerColor(value);
    const [opacityEdit, setOpacityEdit] = useState<{ colorValue: string; text: string } | null>(null);
    const opacity = opacityEdit?.colorValue === value ? opacityEdit.text : color ? String(Number((color.alpha * 100).toFixed(2))) : "";
    const invalidOpacity = Boolean(color && (opacity.trim() === "" || !Number.isFinite(Number(opacity)) || Number(opacity) < 0 || Number(opacity) > 100));
    const descriptionId = description ? `${id}-description` : undefined;
    const helpId = !color ? `${id}-format` : undefined;

    return (
        <div className="min-w-0 space-y-2.5" data-testid={`${testId}-row`}>
            <div>
                <label htmlFor={`${id}-value`} className="block text-sm font-semibold text-[var(--tnl-heading)]">{label}</label>
                {description ? <p id={descriptionId} className="mt-0.5 text-xs text-[var(--tnl-muted)]">{description}</p> : null}
            </div>
            <div className="flex min-w-0 flex-wrap items-end gap-2.5">
                <div
                    className="relative h-11 w-14 shrink-0 overflow-hidden rounded-md has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--tnl-link)]"
                    style={{ backgroundImage: "conic-gradient(var(--muted) 25%, var(--card) 0 50%, var(--muted) 0 75%, var(--card) 0)", backgroundSize: "8px 8px", forcedColorAdjust: "none" }}
                    data-testid={`${testId}-checkerboard`}
                >
                    <span className="absolute inset-0 rounded-md border border-[var(--tnl-border)]" style={{ backgroundColor: color ? value.trim() : undefined }} aria-hidden="true" data-testid={`${testId}-swatch`} />
                    <input
                        type="color"
                        value={color?.hex ?? "#000000"}
                        onChange={(event) => {
                            if (!color) return;
                            const nextHex = event.target.value;
                            onChange(color.hexAlpha !== undefined ? nextHex + color.hexAlpha : color.alphaText !== undefined ? rgba(nextHex, color.alphaText) : nextHex);
                        }}
                        disabled={disabled || !color}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                        aria-label={label}
                        aria-describedby={[descriptionId, helpId].filter(Boolean).join(" ") || undefined}
                        data-testid={pickerTestId ?? `${testId}-picker`}
                    />
                </div>
                <input
                    id={`${id}-value`}
                    type="text"
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    disabled={disabled}
                    spellCheck={false}
                    autoComplete="off"
                    className="tnl-field h-11 min-w-0 flex-[1_1_12rem] rounded-full px-3 font-mono text-xs"
                    aria-label={t("adminThemeColourValue").replace("{label}", label)}
                    aria-describedby={[descriptionId, helpId].filter(Boolean).join(" ") || undefined}
                    aria-invalid={!color || undefined}
                    data-testid={`${testId}-value`}
                />
                {allowAlpha ? <div className="w-32 shrink-0">
                    <label htmlFor={`${id}-opacity`} className="mb-1 block text-xs text-[var(--tnl-body)]">{t("adminColorOpacity")}</label>
                    <input
                        id={`${id}-opacity`}
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        inputMode="decimal"
                        value={opacity}
                        onChange={(event) => {
                            const text = event.target.value;
                            if (!color || text.trim() === "" || !Number.isFinite(Number(text)) || Number(text) < 0 || Number(text) > 100) {
                                setOpacityEdit({ colorValue: value, text });
                                return;
                            }
                            // RGBA keeps the chosen percentage exact instead of rounding it to an alpha byte.
                            const next = rgba(color.hex, String(Number((Number(text) / 100).toPrecision(15))));
                            setOpacityEdit({ colorValue: next, text });
                            onChange(next);
                        }}
                        disabled={disabled || !color}
                        className="tnl-field h-11 min-w-0 w-full px-3 font-mono text-xs"
                        aria-label={t("adminColorOpacityFor").replace("{label}", label)}
                        aria-invalid={invalidOpacity || undefined}
                        aria-describedby={invalidOpacity ? `${id}-opacity-error` : helpId}
                        data-testid={`${testId}-opacity`}
                    />
                </div> : null}
            </div>
            {!color ? <p id={helpId} className="text-xs text-[var(--tnl-muted)]">{t("adminColorFormatHelp")}</p> : null}
            {allowAlpha && invalidOpacity ? <p id={`${id}-opacity-error`} className="text-xs text-[var(--tnl-danger)]">{t("adminColorOpacityError")}</p> : null}
        </div>
    );
}
