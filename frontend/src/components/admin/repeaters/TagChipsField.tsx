import { useId, useState, type KeyboardEvent, type ClipboardEvent } from "react";
import { X, Tag } from "lucide-react";
import { useAdminT } from "@/lib/i18n/admin-i18n";

export interface TagChipsFieldProps {
    label?: string;
    value: string[] | string;
    onChange: (tags: string[]) => void;
    placeholder?: string;
    help?: string;
    testId?: string;
}

export function TagChipsField({
    label,
    value,
    onChange,
    placeholder,
    help,
    testId,
}: TagChipsFieldProps) {
    const t = useAdminT();
    const [inputValue, setInputValue] = useState("");
    const listId = useId();
    const helpId = useId();

    // Normalize value to string[]
    const tags: string[] = Array.isArray(value)
        ? value
        : typeof value === "string"
        ? value.split(",").map((s) => s.trim()).filter(Boolean)
        : [];

    const addTag = (rawText: string) => {
        const trimmed = rawText.trim();
        if (!trimmed) return;

        // Support pasting or typing comma-separated tokens
        const tokens = trimmed
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);

        const newTags = [...tags];
        for (const token of tokens) {
            // Prevent duplicate tags (case-insensitive check)
            if (!newTags.some((existing) => existing.toLowerCase() === token.toLowerCase())) {
                newTags.push(token);
            }
        }

        if (newTags.length !== tags.length) {
            onChange(newTags);
        }
        setInputValue("");
    };

    const removeTag = (indexToRemove: number) => {
        const next = tags.filter((_, idx) => idx !== indexToRemove);
        onChange(next);
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            addTag(inputValue);
        } else if (e.key === "Backspace" && !inputValue && tags.length > 0) {
            // Remove last tag when backspacing on empty input
            removeTag(tags.length - 1);
        }
    };

    const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
        const text = e.clipboardData.getData("text");
        if (text && text.includes(",")) {
            e.preventDefault();
            addTag(text);
        }
    };

    return (
        <div className="space-y-1.5" data-testid={testId}>
            {label && (
                <label htmlFor={listId} className="flex items-center gap-1.5 text-sm font-medium">
                    <Tag className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
                    <span>{label}</span>
                </label>
            )}

            <ul
                aria-label={label}
                aria-describedby={help ? helpId : undefined}
                className="m-0 flex min-h-[46px] list-none flex-wrap items-center gap-1.5 rounded-lg border p-1.5 transition-colors focus-within:ring-2 focus-within:ring-[var(--gsm-emerald)]/30 focus-within:border-[var(--gsm-emerald)]"
                style={{
                    backgroundColor: "var(--tnl-surface-2)",
                    borderColor: "var(--tnl-border)",
                }}
            >
                {tags.map((tag, idx) => (
                    <li
                        key={`${tag}-${idx}`}
                        className="inline-flex items-center gap-1 rounded-md pl-2.5 text-xs font-medium transition-colors"
                        style={{
                            backgroundColor: "var(--card)",
                            color: "var(--foreground)",
                            border: "1px solid var(--tnl-border)",
                        }}
                        data-testid={`tag-chip-${idx}`}
                    >
                        <span>{tag}</span>
                        <button
                            type="button"
                            onClick={() => removeTag(idx)}
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md opacity-60 hover:opacity-100 hover:bg-[var(--tnl-danger)]/10 hover:text-[var(--tnl-danger)] transition-colors"
                            aria-label={t("adminRemoveTag").replace("{tag}", tag)}
                            data-testid={`tag-chip-remove-${idx}`}
                        >
                            <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                    </li>
                ))}

                <li className="min-w-[140px] flex-1 list-none">
                <input
                    id={listId}
                    type="text"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={handleKeyDown}
                    onPaste={handlePaste}
                    onBlur={() => {
                        if (inputValue.trim()) {
                            addTag(inputValue);
                        }
                    }}
                    placeholder={tags.length === 0 ? placeholder ?? t("adminTagPlaceholder") : t("adminTagAddMore")}
                    className="min-h-11 w-full bg-transparent px-2 py-1 text-sm outline-none placeholder:text-[var(--tnl-muted)]"
                    data-testid={testId ? `${testId}-input` : "tag-chips-input"}
                />
                </li>
            </ul>

            {help && (
                <p id={helpId} className="text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                    {help}
                </p>
            )}
        </div>
    );
}
