// Shared registration body: renders the admin-built form (conditional fields, file
// upload, honeypot, opt-in UU PDP consent), posts multipart, and handles the
// accepted / waitlisted / closed states. Used by RegistrationDialog and /open-house.

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { CheckCircle2, UploadCloud } from "lucide-react";
import { pick, useLocale } from "@/lib/i18n/i18n";
import { submitRegistrationRequest } from "@/lib/api/api";
import type { FormField, LabEvent } from "@/lib/types/types";
import { WhatsAppInviteCard } from "@/components/site/WhatsAppInviteCard";
import { SignalStateSwap } from "@/components/site/Primitives";
import { getRegistrationCopy, getRegistrationState } from "@/lib/utils/registration-state";

export { getRegistrationCopy, getRegistrationState };

function fieldKey(label: string): string {
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return `f_${slug || "field"}`;
}

const TRUE_VALUES = new Set(["1", "true", "on", "yes"]);

function normalizeCheckboxValue(raw: string | null | undefined): string {
    return TRUE_VALUES.has((raw ?? "").trim().toLowerCase()) ? "true" : "false";
}

interface SubmitResult {
    ok: boolean;
    status: string;
    message: string;
    whatsapp_group_url?: string;
}

async function submitRegistrationDirect(eventId: string, data: FormData, fallbackMessage: string): Promise<SubmitResult> {
    return submitRegistrationRequest<SubmitResult>(eventId, data, fallbackMessage);
}

export function RegistrationForm({
    event,
    onClose,
    testIdPrefix = "registration-wa-group",
    submitRegistration,
    grouped = false,
    preview = false,
}: {
    event: LabEvent;
    onClose?: () => void;
    grouped?: boolean;
    preview?: boolean;
    testIdPrefix?: string;
    submitRegistration?: { mutateAsync: (data: FormData) => Promise<unknown> };
}) {
    const { locale, t } = useLocale();
    const { closed: isClosed } = getRegistrationState(event);
    const [submitting, setSubmitting] = useState(false);
    const [result, setResult] = useState<SubmitResult | null>(null);
    const [values, setValues] = useState<Record<string, string>>({});
    const [selectedFiles, setSelectedFiles] = useState<Record<string, { name: string; size: number } | null>>({});
    const [dragFieldKey, setDragFieldKey] = useState<string | null>(null);
    const [errors, setErrors] = useState<string[]>([]);
    const formRef = useRef<HTMLFormElement>(null);

    useEffect(() => {
        if (!errors.length) return;
        const target = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
            ?? formRef.current?.querySelector<HTMLElement>('[data-testid="registration-errors"]');
        target?.focus();
    }, [errors]);

    const fields = useMemo(() => Array.isArray(event.form_fields) ? event.form_fields : [], [event.form_fields]);

    const visible = useMemo(() => {
        const definitions = new Map<string, FormField>();
        for (const f of fields) definitions.set(fieldKey(f.label), f);
        const resolved = new Map<string, boolean>();

        const isVisible = (key: string, path: Set<string>): boolean => {
            if (resolved.has(key)) return resolved.get(key) as boolean;
            if (path.has(key)) return false;
            const field = definitions.get(key);
            if (!field) return false;
            let show = true;
            if (field.show_if_field) {
                const controlKey = fieldKey(field.show_if_field);
                const controller = definitions.get(controlKey);
                if (!controller) {
                    show = false;
                } else {
                    const actual = controller.type === "checkbox"
                        ? normalizeCheckboxValue(values[controlKey])
                        : (values[controlKey] ?? "").trim();
                    const expected = controller.type === "checkbox"
                        ? normalizeCheckboxValue(field.show_if_value)
                        : (field.show_if_value ?? "").trim();
                    const nextPath = new Set(path);
                    nextPath.add(key);
                    show = isVisible(controlKey, nextPath) && actual === expected;
                }
            }
            resolved.set(key, show);
            return show;
        };

        return fields.filter((f) => isVisible(fieldKey(f.label), new Set()));
    }, [fields, values]);

    // Backend validation reports missing fields as "Label: This field is required".
    // Map those back onto the individual controls so screen readers get field-level
    // errors instead of only a detached summary.
    const fieldError = (label: string, labelId?: string | null) => {
        const prefix = `${label}:`;
        const match = errors.find((error) => error.startsWith(prefix));
        if (match) return match.slice(prefix.length).trim();
        if (labelId) {
            const idPrefix = `${labelId}:`;
            const idMatch = errors.find((error) => error.startsWith(idPrefix));
            if (idMatch) return idMatch.slice(idPrefix.length).trim();
        }
        return undefined;
    };
    const consentError = errors.find((error) => !fields.some((f) => error.startsWith(`${f.label}:`) || (f.label_id && error.startsWith(`${f.label_id}:`))) && /consent|persetujuan/i.test(error));

    const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (preview) return;
        setErrors([]);
        const form = e.currentTarget;
        const data = new FormData(form);
        data.set("consent_locale", locale);
        if (event.registration_policy) data.set("consent_policy_revision", event.registration_policy.revision);
        if (!data.get("company_website")) data.delete("company_website");
        // Drop hidden conditional fields and normalize text / NIM inputs so backend receives clean values.
        for (const f of fields) {
            const key = fieldKey(f.label);
            if (!visible.includes(f)) {
                data.delete(key);
                continue;
            }
            const raw = data.get(key);
            if (typeof raw === "string") {
                const cleaned = f.type === "nim" ? raw.replace(/\D/g, "") : raw.trim();
                data.set(key, cleaned);
            }
        }
        for (const f of visible) {
            const key = fieldKey(f.label);
            const control = form.elements.namedItem(key);
            if (f.type === "file" && control instanceof HTMLInputElement) {
                const file = control.files?.[0];
                if (file) data.set(key, file);
                continue;
            }
            const value = data.get(key);
            if (typeof value !== "string") continue;
            const text = value.trim();
            const isNim = f.type !== "checkbox" && (
                f.type === "nim" || /(?:^|[^a-z0-9])(?:nrp|nim)(?:$|[^a-z0-9])/i.test(key.replace(/^f_/, ""))
            );
            data.set(key, isNim ? text.replace(/\D/g, "") : text);
        }
        setSubmitting(true);
        try {
            const body = submitRegistration
                ? await submitRegistration.mutateAsync(data) as SubmitResult
                : await submitRegistrationDirect(event.id, data, t("registration_failed_fallback"));
            setResult(body);
            toast.success(body.message);
        } catch (error) {
            const policyChanged = error instanceof Error && "code" in error && error.code === "consent_policy_changed";
            const message = policyChanged
                ? locale === "id" ? "Kebijakan privasi telah berubah. Muat ulang dan tinjau kembali sebelum menyetujui." : "The privacy policy has changed. Reload and review it before agreeing again."
                : error instanceof Error ? error.message : t("no_backend_note");
            const structuredErrors = !policyChanged && error && typeof error === "object" && "errors" in error && Array.isArray((error as { errors?: unknown }).errors)
                ? (error as { errors: string[] }).errors.filter((item): item is string => typeof item === "string" && item.length > 0)
                : [];
            setErrors(structuredErrors.length ? structuredErrors : [message]);
            toast.error(message);
        } finally {
            setSubmitting(false);
        }
    };

    const stateKey = result ? `result-${result.status}` : isClosed ? "closed" : !fields.length ? "unavailable" : "form";

    const renderField = (f: FormField) => {
        const key = fieldKey(f.label);
        const id = `reg-${key}`;
        const errorId = `${id}-error`;
        const testId = `registration-field-${key}`;
        const displayLabel = pick(locale, f.label, f.label_id);
        const error = fieldError(f.label, f.label_id);
        const invalidProps = {
            "aria-invalid": Boolean(error),
            "aria-describedby": error ? errorId : undefined,
        };
        return (
            <div key={key} className="registration-question">
                <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
                    {displayLabel}
                    {f.required ? <span style={{ color: "var(--tnl-danger)" }}> *</span> : null}
                </label>
                {f.type === "select" ? (
                    <select
                        id={id}
                        name={key}
                        className="tnl-field"
                        required={f.required}
                        value={values[key] ?? ""}
                        onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                        {...invalidProps}
                        data-testid={testId}
                    >
                        <option value="">—</option>
                        {f.options.map((opt, optIdx) => (
                            <option key={opt} value={opt}>
                                {locale === "id" && f.options_id?.[optIdx] ? f.options_id[optIdx] : opt}
                            </option>
                        ))}
                    </select>
                ) : f.type === "textarea" ? (
                    <textarea
                        id={id}
                        name={key}
                        className="tnl-field"
                        rows={4}
                        required={f.required}
                        value={values[key] ?? ""}
                        onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                        {...invalidProps}
                        data-testid={testId}
                    />
                ) : f.type === "file" ? (
                    <div
                        className="tnl-t-dropzone"
                        data-dragging={dragFieldKey === key ? "true" : "false"}
                        data-has-file={selectedFiles[key] ? "true" : "false"}
                        data-testid={`registration-dropzone-${key}`}
                        onDragOver={(e) => {
                            e.preventDefault();
                            if (dragFieldKey !== key) setDragFieldKey(key);
                        }}
                        onDragLeave={() => {
                            if (dragFieldKey === key) setDragFieldKey(null);
                        }}
                        onDrop={(e) => {
                            e.preventDefault();
                            setDragFieldKey(null);
                            const dropped = e.dataTransfer?.files?.[0];
                            if (!dropped) return;
                            const input = formRef.current?.elements.namedItem(key);
                            if (input instanceof HTMLInputElement && typeof DataTransfer !== "undefined") {
                                const dt = new DataTransfer();
                                dt.items.add(dropped);
                                input.files = dt.files;
                            }
                            setSelectedFiles((prev) => ({ ...prev, [key]: { name: dropped.name, size: dropped.size } }));
                        }}
                    >
                        <div className="flex items-center gap-2 text-xs text-[var(--tnl-body)]">
                            {selectedFiles[key] ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: "var(--tnl-emerald-text, var(--gsm-emerald))" }} aria-hidden="true" />
                            ) : (
                                <UploadCloud className="h-4 w-4 shrink-0" style={{ color: "var(--tnl-link)" }} aria-hidden="true" />
                            )}
                            <span className="truncate font-medium">
                                {selectedFiles[key]
                                    ? `${selectedFiles[key]!.name} (${(selectedFiles[key]!.size / 1024).toFixed(selectedFiles[key]!.size >= 1024 * 1024 ? 0 : 1)} KB)`
                                    : (locale === "id" ? "Seret & lepas berkas di sini, atau pilih dari perangkat" : "Drag & drop a file here, or choose from your device")}
                            </span>
                        </div>
                        <input
                            id={id}
                            name={key}
                            type="file"
                            required={f.required}
                            onChange={(e) => {
                                const picked = e.target.files?.[0];
                                setSelectedFiles((prev) => ({ ...prev, [key]: picked ? { name: picked.name, size: picked.size } : null }));
                            }}
                            {...invalidProps}
                            data-testid={testId}
                        />
                    </div>
                ) : f.type === "checkbox" ? (
                    <label htmlFor={id} className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center">
                        <input
                            id={id}
                            name={key}
                            type="checkbox"
                            value="yes"
                            className="h-5 w-5 shrink-0"
                            required={f.required}
                            checked={normalizeCheckboxValue(values[key]) === "true"}
                            onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.checked ? "yes" : "" }))}
                            {...invalidProps}
                            data-testid={testId}
                        />
                    </label>
                ) : (
                    <input
                        id={id}
                        name={key}
                        type={f.type === "email" ? "email" : f.type === "tel" ? "tel" : "text"}
                        className="tnl-field"
                        required={f.required}
                        value={values[key] ?? ""}
                        inputMode={f.type === "nim" ? "numeric" : undefined}
                        autoComplete={
                            f.type === "email"
                                ? "email"
                                : f.type === "tel"
                                  ? "tel"
                                  : /(?:name|nama)/i.test(key)
                                    ? "name"
                                    : undefined
                        }
                        placeholder={f.type === "nim" ? (locale === "id" ? "cth. 5022201045" : "e.g. 5022201045") : f.type === "email" ? (locale === "id" ? "nama@gmail.com" : "name@gmail.com") : undefined}
                        onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                        {...invalidProps}
                        data-testid={testId}
                    />
                )}
                {error ? (
                    <p id={errorId} role="alert" className="mt-1 text-xs" style={{ color: "var(--tnl-danger)" }}>
                        {error}
                    </p>
                ) : null}
            </div>
        );
    };

    const sectionLabels = locale === "id"
        ? { details: "Data peserta", responses: "Jawaban Anda", documents: "Dokumen pendukung" }
        : { details: "Participant details", responses: "Your responses", documents: "Supporting documents" };
    const allGroups: { key: string; section: keyof typeof sectionLabels; fields: FormField[] }[] = [];
    // Group the authored sequence before visibility filtering. Stable group keys
    // keep native file inputs mounted when an earlier conditional section appears.
    for (const field of fields) {
        const section = field.section && field.section !== "auto" ? field.section
            : field.type === "file" ? "documents" : field.type === "textarea" ? "responses" : "details";
        const previous = allGroups.at(-1);
        if (previous?.section === section) previous.fields.push(field);
        else allGroups.push({ key: fieldKey(field.label), section, fields: [field] });
    }
    const fieldGroups = allGroups.map(group => ({ ...group, fields: group.fields.filter(field => visible.includes(field)) })).filter(group => group.fields.length);

    return (
        <SignalStateSwap stateKey={stateKey}>
        {result ? (
            <div className="px-7 py-10 text-center space-y-6" data-testid="registration-success" role="status" aria-live="polite">
                <svg className="tnl-t-check-draw mx-auto h-14 w-14" viewBox="0 0 56 56" fill="none" aria-hidden="true">
                    <circle className="tnl-t-check-ring" cx="28" cy="28" r="24" stroke="var(--tnl-link)" strokeWidth="2.75" />
                    <path className="tnl-t-check-mark" d="M18 29.5L25 36.5L39 21.5" stroke="var(--tnl-link)" strokeWidth="3.25" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <div>
                    <h3 className="tnl-h5 mt-2 text-[20px]">
                        {result.status === "waitlisted" ? t("waitlisted_title") : t("registration_received")}
                    </h3>
                    <p className="mt-2 text-sm text-[var(--tnl-body)]">{result.message}</p>
                </div>

                {result.status !== "waitlisted" && result.whatsapp_group_url ? (
                    <WhatsAppInviteCard url={result.whatsapp_group_url} testIdPrefix={testIdPrefix} />
                ) : null}

                {onClose ? (
                    <div>
                        <button type="button" onClick={onClose} className="tnl-btn tnl-btn-primary" data-testid="registration-done-button">
                            {t("close")}
                        </button>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => { setValues({}); setSelectedFiles({}); setErrors([]); setResult(null); }}
                        className="tnl-btn tnl-btn-outline text-sm font-medium"
                    >
                        {locale === "id" ? "Daftar Lagi untuk Rekan" : "Register Another Participant"}
                    </button>
                )}
            </div>
        ) : isClosed ? (
            <div className="px-7 py-10 text-center space-y-4" data-testid="registration-closed-dialog">
                <p className="text-base font-semibold" style={{ color: "var(--tnl-danger)" }}>
                    {getRegistrationCopy(event, locale).note}
                </p>
                <p className="text-xs text-[var(--tnl-body)]">
                    {locale === "id"
                        ? "Silakan pantau pengumuman lebih lanjut melalui media sosial atau hubungi kontak kami."
                        : "Please check our announcements or contact us for further info."}
                </p>
                {onClose ? (
                    <button type="button" onClick={onClose} className="tnl-btn tnl-btn-outline" data-testid="registration-close-dialog-btn">
                        {t("close")}
                    </button>
                ) : null}
            </div>
        ) : !fields.length ? (
            <div className="px-7 py-10 text-center text-sm text-[var(--tnl-body)]" role="status" data-testid="registration-form-unavailable">
                {locale === "id"
                    ? "Formulir pendaftaran untuk acara ini belum dikonfigurasi. Silakan hubungi penyelenggara."
                    : "The registration form for this event is not configured yet. Please contact the organizer."}
            </div>
        ) : (
        <form ref={formRef} onSubmit={onSubmit} className="space-y-4 px-7 py-6" noValidate data-testid="registration-form">
            {/* Honeypot */}
            <div className="hidden" aria-hidden="true">
                <input name="company_website" type="text" tabIndex={-1} autoComplete="off" />
            </div>

            {errors.length ? (
                <div
                    className="rounded-[6px] border px-4 py-3 text-sm"
                    style={{ borderColor: "var(--tnl-danger)", color: "var(--tnl-danger)" }}
                    role="alert"
                    tabIndex={-1}
                    data-testid="registration-errors"
                >
                    <ul className="list-disc pl-4">
                        {errors.map((err, i) => (
                            <li key={i}>{err}</li>
                        ))}
                    </ul>
                </div>
            ) : null}

            {grouped ? fieldGroups.map((group, index) => (
                <fieldset key={group.key} className="registration-fieldset" data-testid={`registration-section-${group.section}`}>
                    <legend><span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>{sectionLabels[group.section]}</legend>
                    <div className="registration-section-fields">{group.fields.map(renderField)}</div>
                </fieldset>
            )) : visible.map(renderField)}

            <div className="rounded-[6px] border p-4" style={{ borderColor: "var(--tnl-border)", background: "var(--tnl-surface)" }}>
                {grouped ? <p className="registration-consent-heading">{locale === "id" ? "Persetujuan & pengiriman" : "Consent & submission"}</p> : null}
                <label className="flex min-h-[44px] items-start gap-3 text-sm">
                    <input
                        type="checkbox"
                        name="consent"
                        value="1"
                        required
                        className="mt-2 h-5 w-5 shrink-0"
                        aria-invalid={Boolean(consentError)}
                        aria-describedby={consentError ? "reg-consent-error" : undefined}
                        key={`${event.registration_policy?.revision ?? "legacy"}:${locale}`}
                        data-testid="registration-consent-checkbox"
                    />
                    <span className="min-w-0 break-words py-1">
                        <span className="font-medium">{event.registration_policy?.notice[locale].label ?? t("consent_label")}</span>
                        <span className="mt-1 block text-xs" style={{ color: "var(--tnl-body)" }}>
                            {event.registration_policy?.notice[locale].detail ?? t("consent_detail")}
                        </span>
                    </span>
                </label>
                {event.registration_policy ? <a
                    className="tnl-link inline-flex min-h-[44px] items-center text-xs"
                    href={`${import.meta.env.BASE_URL}privacy?revision=${encodeURIComponent(event.registration_policy.revision)}`}
                    target="_blank" rel="noopener noreferrer"
                >{locale === "id" ? "Baca revisi kebijakan yang disetujui" : "Read the policy revision you are agreeing to"}</a> : null}
                {consentError ? (
                    <p id="reg-consent-error" role="alert" className="mt-1 text-xs" style={{ color: "var(--tnl-danger)" }}>
                        {consentError}
                    </p>
                ) : null}
            </div>

            <button type="submit" className="tnl-btn tnl-btn-primary tnl-t-btn-loading w-full" disabled={submitting} aria-busy={submitting || undefined} data-testid="registration-submit-button">
                {submitting ? (
                    <>
                        <span className="tnl-t-btn-spinner" aria-hidden="true" />
                        <span>{t("submitting")}</span>
                    </>
                ) : t("submit_registration")}
            </button>
        </form>
        )}
        </SignalStateSwap>
    );
}
