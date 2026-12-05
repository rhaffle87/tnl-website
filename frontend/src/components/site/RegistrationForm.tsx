// Shared registration body: renders the admin-built form (conditional fields, file
// upload, honeypot, opt-in UU PDP consent), posts multipart, and handles the
// accepted / waitlisted / closed states. Used by RegistrationDialog and /open-house.

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { CheckCircle2 } from "lucide-react";
import { useLocale } from "@/lib/i18n/i18n";
import { apiUrl } from "@/lib/api/api";
import type { FormField, LabEvent } from "@/lib/types/types";
import { WhatsAppInviteCard } from "@/components/site/WhatsAppInviteCard";
import { formatDate, SignalStateSwap } from "@/components/site/Primitives";

function fieldKey(label: string): string {
    const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return `f_${slug || "field"}`;
}

interface SubmitResult {
    ok: boolean;
    status: string;
    message: string;
    whatsapp_group_url?: string;
}

async function submitRegistrationDirect(eventId: string, data: FormData): Promise<SubmitResult> {
    const response = await fetch(apiUrl(`/registrations/${encodeURIComponent(eventId)}`), {
        method: "POST",
        body: data,
        cache: "no-store",
    });
    const body = await response.json().catch(() => null) as SubmitResult | { detail?: unknown } | null;
    if (response.ok) return body as SubmitResult;
    const detail = body && typeof body === "object" && "detail" in body ? body.detail : undefined;
    if (typeof detail === "string") throw new Error(detail);
    if (detail && typeof detail === "object") {
        const value = detail as { code?: string; message?: string; missing?: string[]; errors?: string[] };
        if (value.code === "consent_policy_changed") throw Object.assign(new Error(value.message || "Policy changed."), { code: value.code });
        const list = [
            ...(value.missing ?? []).map((field) => `${field}: This field is required`),
            ...(value.errors ?? []),
        ];
        throw new Error(list.join(". ") || value.message || "Registration failed.");
    }
    throw new Error("Registration failed.");
}

export function getRegistrationState(event: Pick<LabEvent, "registration_unavailable" | "registration_state" | "is_full" | "reg_status" | "closed_reason" | "waitlist_open" | "is_deadline_passed" | "registration_closed">) {
    if (event.registration_unavailable) return { full: false, closed: true, waitlist: false };
    if (event.registration_state) {
        const full = event.registration_state === "full";
        const waitlist = full && event.waitlist_open === true;
        return { full, closed: event.registration_state !== "open" && !waitlist, waitlist };
    }
    const full = Boolean(event.is_full || event.reg_status === "full" || event.closed_reason === "full");
    const explicitlyClosed = Boolean(
        event.is_deadline_passed ||
        ["deadline", "closed", "past", "upcoming"].includes(event.closed_reason ?? "") ||
        ["closed", "past", "upcoming"].includes(event.reg_status ?? "")
    );
    const waitlistAllowed = full && event.waitlist_open === true && !explicitlyClosed;
    const closed = explicitlyClosed || (Boolean(event.registration_closed) && !waitlistAllowed) || (full && event.waitlist_open === false);
    return { full, closed, waitlist: full && !closed };
}

export function getRegistrationCopy(event: LabEvent, locale: "en" | "id") {
    if (event.registration_unavailable) return {
        label: locale === "id" ? "Pendaftaran Sementara Tidak Tersedia" : "Registration Temporarily Unavailable",
        note: locale === "id" ? "Silakan coba lagi beberapa saat lagi." : "Please try again shortly.",
    };
    const { full, closed, waitlist } = getRegistrationState(event);
    const legacyClosure = !event.registration_state && Boolean(event.is_deadline_passed ||
        ["closed", "past"].includes(event.reg_status ?? "") ||
        ["deadline", "closed", "past"].includes(event.closed_reason ?? ""));
    const notYetOpen = event.registration_state === "not_yet_open" || (!event.registration_state && !legacyClosure &&
        (event.reg_status === "upcoming" || event.closed_reason === "upcoming"));
    if (notYetOpen) {
        const date = formatDate(event.reg_open_date, locale);
        return {
            label: locale === "id" ? "Pendaftaran Belum Dibuka" : "Registration Not Yet Open",
            note: date ? (locale === "id" ? `Pendaftaran dibuka pada ${date}.` : `Registration opens on ${date}.`)
                : (locale === "id" ? "Pendaftaran akan segera dibuka." : "Registration opens soon."),
        };
    }
    if (waitlist) return {
        label: locale === "id" ? "Daftar Tunggu" : "Join Waitlist",
        note: locale === "id" ? "Kuota penuh; pendaftaran daftar tunggu dibuka." : "The event is full, but the waitlist is open.",
    };
    if (closed && full && !legacyClosure) return {
        label: locale === "id" ? "Kuota Penuh" : "Capacity Full",
        note: locale === "id" ? "Kuota peserta telah terpenuhi." : "Capacity is full.",
    };
    if (closed) return {
        label: locale === "id" ? "Pendaftaran Ditutup" : "Registration Closed",
        note: locale === "id" ? "Pendaftaran untuk program ini telah ditutup." : "Registration for this programme has closed.",
    };
    return { label: locale === "id" ? "Daftar sekarang" : "Register now", note: "" };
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
    const [errors, setErrors] = useState<string[]>([]);
    const formRef = useRef<HTMLFormElement>(null);

    useEffect(() => {
        if (!errors.length) return;
        const target = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
            ?? formRef.current?.querySelector<HTMLElement>('[data-testid="registration-errors"]');
        target?.focus();
    }, [errors]);

    const fields = useMemo(() => Array.isArray(event.form_fields) ? event.form_fields : [], [event.form_fields]);

    const visible = fields.filter((f) => {
        if (!f.show_if_field) return true;
        return values[fieldKey(f.show_if_field)] === f.show_if_value;
    });

    // Backend validation reports missing fields as "Label: This field is required".
    // Map those back onto the individual controls so screen readers get field-level
    // errors instead of only a detached summary.
    const fieldError = (label: string) => {
        const prefix = `${label}:`;
        const match = errors.find((error) => error.startsWith(prefix));
        return match ? match.slice(prefix.length) : undefined;
    };
    const consentError = errors.find((error) => /consent|persetujuan/i.test(error));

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
            data.set(key, f.type === "nim" || /(?:nrp|nim)/i.test(key) ? text.replace(/\D/g, "") : text);
        }
        setSubmitting(true);
        try {
            const body = submitRegistration
                ? await submitRegistration.mutateAsync(data) as SubmitResult
                : await submitRegistrationDirect(event.id, data);
            setResult(body);
            toast.success(body.message);
        } catch (error) {
            const policyChanged = error instanceof Error && "code" in error && error.code === "consent_policy_changed";
            const message = policyChanged
                ? locale === "id" ? "Kebijakan privasi telah berubah. Muat ulang dan tinjau kembali sebelum menyetujui." : "The privacy policy has changed. Reload and review it before agreeing again."
                : error instanceof Error ? error.message : t("no_backend_note");
            setErrors([message]);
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
        const error = fieldError(f.label);
        const invalidProps = {
            "aria-invalid": Boolean(error),
            "aria-describedby": error ? errorId : undefined,
        };
        return (
            <div key={key} className="registration-question">
                <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
                    {f.label}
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
                        {f.options.map((opt) => (
                            <option key={opt} value={opt}>
                                {opt}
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
                    <input id={id} name={key} type="file" className="tnl-field pt-3" required={f.required} {...invalidProps} data-testid={testId} />
                ) : f.type === "checkbox" ? (
                    <input
                        id={id}
                        name={key}
                        type="checkbox"
                        className="h-5 w-5"
                        required={f.required}
                        onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.checked ? "yes" : "" }))}
                        {...invalidProps}
                        data-testid={testId}
                    />
                ) : (
                    <input
                        id={id}
                        name={key}
                        type={f.type === "email" ? "email" : f.type === "tel" ? "tel" : "text"}
                        className="tnl-field"
                        required={f.required}
                        value={values[key] ?? ""}
                        inputMode={f.type === "nim" ? "numeric" : undefined}
                        autoComplete={f.type === "email" ? "email" : f.type === "tel" ? "tel" : undefined}
                        placeholder={f.type === "nim" ? "cth. 5022201045" : f.type === "email" ? (locale === "id" ? "nama@gmail.com" : "name@gmail.com") : undefined}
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
                <CheckCircle2 className="mx-auto h-12 w-12" style={{ color: "var(--tnl-link)" }} aria-hidden="true" />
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
                        onClick={() => { setValues({}); setErrors([]); setResult(null); }}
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

            <button type="submit" className="tnl-btn tnl-btn-primary w-full" disabled={submitting} data-testid="registration-submit-button">
                {submitting ? t("submitting") : t("submit_registration")}
            </button>
        </form>
        )}
        </SignalStateSwap>
    );
}
