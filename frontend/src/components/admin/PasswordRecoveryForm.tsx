import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { apiPost } from "@/lib/api/api";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { adminError } from "@/pages/admin/AdminUI";

type RecoveryTab = "reset" | "password" | "email";

export function PasswordRecoveryForm({ token, onBack }: { token?: string | null; onBack?: () => void }) {
    const t = useAdminT();
    const [tab, setTab] = useState<RecoveryTab>("reset");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const confirmRef = useRef<HTMLInputElement>(null);
    const requestIdRef = useRef(0);
    const isConfirm = token !== undefined;

    const switchTab = (next: RecoveryTab) => {
        requestIdRef.current += 1;
        setTab(next);
        setBusy(false);
        setMessage("");
        setError("");
    };

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (busy) return;
        const values = new FormData(event.currentTarget);
        setError("");
        if ((isConfirm || tab === "password") && values.get("password") !== values.get("confirm")) {
            setError(t("adminAuthPasswordMismatch"));
            confirmRef.current?.focus();
            return;
        }
        const requestId = ++requestIdRef.current;
        setBusy(true);
        try {
            if (isConfirm) {
                await apiPost("/auth/password-reset/confirm", { token, password: values.get("password") });
                if (requestIdRef.current === requestId) setMessage(t("adminRecoveryDone"));
            } else if (tab === "reset") {
                await apiPost("/auth/password-reset/request", { email: values.get("email") });
                if (requestIdRef.current === requestId) setMessage(t("adminRecoverySent"));
            } else if (tab === "password") {
                const code = String(values.get("code") ?? "").trim();
                await apiPost("/auth/self-service/change-password", {
                    email: values.get("email"),
                    current_password: values.get("current_password"),
                    password: values.get("password"),
                    ...(code ? { code } : {}),
                });
                if (requestIdRef.current === requestId) setMessage(t("adminRecoveryPasswordDone"));
            } else {
                const code = String(values.get("code") ?? "").trim();
                await apiPost("/auth/email-change/request", {
                    current_email: values.get("current_email"),
                    current_password: values.get("current_password"),
                    new_email: values.get("new_email"),
                    ...(code ? { code } : {}),
                });
                if (requestIdRef.current === requestId) setMessage(t("adminRecoveryEmailSent"));
            }
        } catch (err) {
            if (requestIdRef.current === requestId) setError(adminError(err, t("adminRecoveryError")));
        } finally {
            if (requestIdRef.current === requestId) setBusy(false);
        }
    };

    const backControl = onBack ? (
        <button type="button" className="inline-flex min-h-11 items-center text-sm text-[var(--tnl-link)] underline" onClick={onBack}>
            {t("adminRecoveryBack")}
        </button>
    ) : (
        <Link to="/admin/login" className="inline-flex min-h-11 items-center text-sm text-[var(--tnl-link)] underline">
            {t("adminRecoveryBack")}
        </Link>
    );

    if (isConfirm) {
        return (
            <div className="space-y-4">
                {!token ? (
                    <p role="alert" className="text-sm text-[var(--tnl-danger)]">{t("adminRecoveryMissing")}</p>
                ) : message ? (
                    <p role="status" className="text-sm">{message}</p>
                ) : (
                    <form onSubmit={(e) => void submit(e)} className="space-y-4" aria-label={t("adminRecoveryTitle")} aria-busy={busy}>
                        <div>
                            <label htmlFor="reset-password" className="mb-1.5 block text-sm font-medium">{t("adminSecurityNewPassword")}</label>
                            <input id="reset-password" name="password" type="password" required minLength={8} autoComplete="new-password" className="tnl-field" />
                        </div>
                        <div>
                            <label htmlFor="reset-confirm" className="mb-1.5 block text-sm font-medium">{t("adminAuthRepeatPassword")}</label>
                            <input id="reset-confirm" ref={confirmRef} name="confirm" type="password" required minLength={8} autoComplete="new-password" className="tnl-field" />
                        </div>
                        {error ? <p role="alert" className="text-sm text-[var(--tnl-danger)]">{error}</p> : null}
                        <button type="submit" className="tnl-btn tnl-btn-primary h-11 min-h-11 w-full" disabled={busy}>
                            {t(busy ? "adminWorking" : "adminRecoveryConfirm")}
                        </button>
                    </form>
                )}
                {backControl}
            </div>
        );
    }

    const tabs: Array<{ id: RecoveryTab; label: string }> = [
        { id: "reset", label: t("adminRecoveryTabReset") },
        { id: "password", label: t("adminRecoveryTabPassword") },
        { id: "email", label: t("adminRecoveryTabEmail") },
    ];

    return (
        <div className="space-y-4" data-testid="recovery-tabs-container">
            <div
                role="tablist"
                aria-label={t("adminRecoveryTitle")}
                className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--tnl-border)] bg-[var(--gsm-bg-recessed)] p-1.5"
            >
                {tabs.map((item) => {
                    const selected = tab === item.id;
                    return (
                        <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            data-testid={`recovery-tab-${item.id}`}
                            onClick={() => switchTab(item.id)}
                            className={`min-h-11 rounded-lg px-2 py-2 text-xs font-semibold transition-all duration-150 ${
                                selected
                                    ? "bg-[var(--tnl-green)] text-[var(--primary-foreground)] shadow-sm"
                                    : "text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"
                            }`}
                        >
                            {item.label}
                        </button>
                    );
                })}
            </div>

            {message ? (
                <p role="status" className="tnl-login-view-enter text-sm text-[var(--tnl-emerald-text)]" data-testid="recovery-status">{message}</p>
            ) : (
                <form key={tab} onSubmit={(e) => void submit(e)} className="tnl-login-view-enter space-y-4" aria-label={t("adminRecoveryTitle")} aria-busy={busy} data-testid={`recovery-form-${tab}`}>
                    {tab === "reset" ? (
                        <div>
                            <label htmlFor="reset-email" className="mb-1.5 block text-sm font-medium">{t("adminAuthEmail")}</label>
                            <input id="reset-email" name="email" type="email" required autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" className="tnl-field" />
                        </div>
                    ) : tab === "password" ? (
                        <>
                            <div>
                                <label htmlFor="self-pw-email" className="mb-1.5 block text-sm font-medium">{t("adminRecoveryIdentifierLabel")}</label>
                                <input id="self-pw-email" name="email" type="text" required autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" className="tnl-field" />
                            </div>
                            <div>
                                <label htmlFor="self-pw-current" className="mb-1.5 block text-sm font-medium">{t("adminSecurityPassword")}</label>
                                <input id="self-pw-current" name="current_password" type="password" required autoComplete="current-password" enterKeyHint="next" className="tnl-field" />
                            </div>
                            <div>
                                <label htmlFor="self-pw-new" className="mb-1.5 block text-sm font-medium">{t("adminSecurityNewPassword")}</label>
                                <input id="self-pw-new" name="password" type="password" required minLength={8} autoComplete="new-password" enterKeyHint="next" className="tnl-field" />
                            </div>
                            <div>
                                <label htmlFor="self-pw-confirm" className="mb-1.5 block text-sm font-medium">{t("adminAuthRepeatPassword")}</label>
                                <input id="self-pw-confirm" ref={confirmRef} name="confirm" type="password" required minLength={8} autoComplete="new-password" enterKeyHint="done" className="tnl-field" />
                            </div>
                            <div>
                                <label htmlFor="self-pw-code" className="mb-1.5 block text-sm font-medium">{`${t("adminSecurityCode")} (${t("adminOptional")})`}</label>
                                <input id="self-pw-code" name="code" type="text" autoComplete="one-time-code" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" className="tnl-field" />
                            </div>
                        </>
                    ) : (
                        <>
                            <div>
                                <label htmlFor="self-email-current" className="mb-1.5 block text-sm font-medium">{t("adminRecoveryIdentifierLabel")}</label>
                                <input id="self-email-current" name="current_email" type="text" required autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" className="tnl-field" />
                            </div>
                            <div>
                                <label htmlFor="self-email-password" className="mb-1.5 block text-sm font-medium">{t("adminSecurityPassword")}</label>
                                <input id="self-email-password" name="current_password" type="password" required autoComplete="current-password" enterKeyHint="next" className="tnl-field" />
                            </div>
                            <div>
                                <label htmlFor="self-email-new" className="mb-1.5 block text-sm font-medium">{t("adminRecoveryNewEmail")}</label>
                                <input id="self-email-new" name="new_email" type="email" required autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" className="tnl-field" />
                            </div>
                            <div>
                                <label htmlFor="self-email-code" className="mb-1.5 block text-sm font-medium">{`${t("adminSecurityCode")} (${t("adminOptional")})`}</label>
                                <input id="self-email-code" name="code" type="text" autoComplete="one-time-code" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" className="tnl-field" />
                            </div>
                        </>
                    )}
                    {error ? <p role="alert" className="text-sm text-[var(--tnl-danger)]" data-testid="recovery-error">{error}</p> : null}
                    <button type="submit" className="tnl-btn tnl-btn-primary tnl-login-submit h-12 min-h-12 w-full" disabled={busy} data-testid="recovery-submit">
                        {t(busy ? "adminWorking" : tab === "reset" ? "adminRecoveryRequest" : tab === "password" ? "adminRecoveryChangePasswordSubmit" : "adminRecoveryChangeEmailSubmit")}
                    </button>
                </form>
            )}
            {backControl}
        </div>
    );
}
