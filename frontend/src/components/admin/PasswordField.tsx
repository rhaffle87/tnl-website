import { useState, type ChangeEvent, type FocusEvent, type KeyboardEvent, type RefObject } from "react";
import { AlertCircle, AlertTriangle, Eye, EyeOff } from "lucide-react";

export interface PasswordFieldProps {
    id: string;
    name: string;
    label: string;
    autoComplete: string;
    required?: boolean;
    disabled?: boolean;
    minLength?: number;
    maxLength?: number;
    enterKeyHint?: "next" | "done";
    value?: string;
    defaultValue?: string;
    onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
    onBlur?: (event: FocusEvent<HTMLInputElement>) => void;
    inputRef?: RefObject<HTMLInputElement | null>;
    hint?: string;
    error?: string;
    inputTestId?: string;
    toggleTestId: string;
    showLabel: string;
    hideLabel: string;
    capsLockLabel?: string;
    capsLockTestId?: string;
}

/** Accessible password input with reveal toggle, Caps Lock warning, above-field hint, and inline validation error. */
export function PasswordField({
    id,
    name,
    label,
    autoComplete,
    required = true,
    disabled = false,
    minLength,
    maxLength,
    enterKeyHint,
    value,
    defaultValue,
    onChange,
    onBlur,
    inputRef,
    hint,
    error,
    inputTestId,
    toggleTestId,
    showLabel,
    hideLabel,
    capsLockLabel,
    capsLockTestId,
}: PasswordFieldProps) {
    const [visible, setVisible] = useState(false);
    const [capsLockOn, setCapsLockOn] = useState(false);

    const hintId = hint ? `${id}-hint` : undefined;
    const errorId = error ? `${id}-error` : undefined;
    const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

    const handleKeyState = (event: KeyboardEvent<HTMLInputElement>) => {
        if (typeof event.getModifierState === "function") {
            setCapsLockOn(event.getModifierState("CapsLock"));
        }
    };

    return (
        <div>
            <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
                {label}
            </label>
            {hint ? (
                <p id={hintId} className="mb-1.5 text-xs text-[var(--tnl-body)]">
                    {hint}
                </p>
            ) : null}
            <div className="relative">
                <input
                    id={id}
                    ref={inputRef}
                    name={name}
                    type={visible ? "text" : "password"}
                    required={required}
                    disabled={disabled}
                    minLength={minLength}
                    maxLength={maxLength}
                    autoComplete={autoComplete}
                    enterKeyHint={enterKeyHint}
                    value={value}
                    defaultValue={defaultValue}
                    onChange={onChange}
                    onKeyDown={handleKeyState}
                    onKeyUp={handleKeyState}
                    onBlur={(event) => {
                        setCapsLockOn(false);
                        onBlur?.(event);
                    }}
                    aria-invalid={error ? "true" : undefined}
                    aria-describedby={describedBy}
                    data-testid={inputTestId}
                    className="tnl-field pr-14"
                />
                <button
                    type="button"
                    onClick={() => setVisible((prev) => !prev)}
                    aria-pressed={visible}
                    aria-label={visible ? hideLabel : showLabel}
                    data-testid={toggleTestId}
                    className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-[var(--tnl-tan-text)] transition-colors hover:text-[var(--tnl-heading)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gsm-border-focus)]"
                >
                    {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
            </div>
            {capsLockOn && capsLockLabel ? (
                <p
                    className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--tnl-warning-ink)]"
                    data-testid={capsLockTestId}
                >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{capsLockLabel}</span>
                </p>
            ) : null}
            {error ? (
                <p
                    id={errorId}
                    role="alert"
                    className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--tnl-danger)]"
                >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{error}</span>
                </p>
            ) : null}
        </div>
    );
}
