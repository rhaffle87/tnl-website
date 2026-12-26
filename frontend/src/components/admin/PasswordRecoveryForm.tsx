import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { apiPost } from "@/lib/api/api";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { adminError } from "@/pages/admin/AdminUI";
import { PasswordField } from "@/components/admin/PasswordField";

type RecoveryTab = "reset" | "password" | "email";

export function PasswordRecoveryForm({ token, onBack }: { token?: string | null; onBack?: () => void }) {
    const t = useAdminT();
    const [tab, setTab] = useState<RecoveryTab>("reset");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [confirmError, setConfirmError] = useState("");
    const newPasswordRef = useRef<HTMLInputElement>(null);
    const confirmRef = useRef<HTMLInputElement>(null);
    const requestIdRef = useRef(0);
    const isConfirm = token !== undefined;

    const switchTab = (next: RecoveryTab) => {
        requestIdRef.current += 1;
        setTab(next);
        setBusy(false);
        setMessage("");
        setError("");
        setConfirmError("");
    };

    const syncMatchOnChange = () => {
        if (!confirmError) return;
        const pw = newPasswordRef.current?.value ?? "";
        const conf = confirmRef.current?.value ?? "";
        if (pw === conf) {
            setConfirmError("");
        }
    };

    const validateConfirmOnBlur = () => {
        const pw = newPasswordRef.current?.value ?? "";
        const conf = confirmRef.current?.value ?? "";
        if (conf && pw !== conf) {
            setConfirmError(t("adminAuthPasswordMismatch"));
        } else if (pw === conf) {
            setConfirmError("");
        }
    };

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (busy) return;
        const values = new FormData(event.currentTarget);
        setError("");
        if ((isConfirm || tab === "password") && values.get("password") !== values.get("confirm")) {
            setConfirmError(t("adminAuthPasswordMismatch"));
            confirmRef.current?.focus();
            return;
        }
        setConfirmError("");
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

    const renderSuccessCard = (statusText: string) => (
        <div
            className="tnl-login-view-enter space-y-4 rounded-xl border border-[var(--gsm-emerald)] bg-[var(--gsm-bg-elevated)] p-4"
            data-testid="recovery-success-card"
        >
            <div className="flex items-start gap-2.5 text-sm font-medium text-[var(--tnl-emerald-text)]" role="status" data-testid="recovery-status">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{statusText}</span>
            </div>
            {onBack ? (
                <button
                    type="button"
                    onClick={onBack}
                    className="tnl-btn tnl-btn-primary tnl-login-submit w-full"
                    data-testid="recovery-continue-signin"
                >
                    <span>{t("adminAuthContinueToSignIn")}</span>
                    <ArrowRight className="tnl-login-submit-icon h-4 w-4" aria-hidden="true" />
                </button>
            ) : (
                <Link
                    to="/admin/login"
                    className="tnl-btn tnl-btn-primary tnl-login-submit w-full"
                    data-testid="recovery-continue-signin"
                >
                    <span>{t("adminAuthContinueToSignIn")}</span>
                    <ArrowRight className="tnl-login-submit-icon h-4 w-4" aria-hidden="true" />
                </Link>
            )}
        </div>
    );

    if (isConfirm) {
        return (
            <div className="space-y-4">
                {!token ? (
                    <p role="alert" className="text-sm text-[var(--tnl-danger)]">{t("adminRecoveryMissing")}</p>
                ) : message ? (
                    renderSuccessCard(message)
                ) : (
                    <form onSubmit={(e) => void submit(e)} className="space-y-4" aria-label={t("adminRecoveryTitle")} aria-busy={busy}>
                        <PasswordField
                            id="reset-password"
                            name="password"
                            label={t("adminSecurityNewPassword")}
                            autoComplete="new-password"
                            minLength={8}
                            maxLength={72}
                            enterKeyHint="next"
                            inputRef={newPasswordRef}
                            onChange={syncMatchOnChange}
                            hint={t("adminAuthPasswordRules")}
                            toggleTestId="reset-password-toggle"
                            showLabel={t("adminAuthShowPassword")}
                            hideLabel={t("adminAuthHidePassword")}
                            capsLockLabel={t("adminAuthCapsLock")}
                        />
                        <PasswordField
                            id="reset-confirm"
                            name="confirm"
                            label={t("adminAuthRepeatPassword")}
                            autoComplete="new-password"
                            minLength={8}
                            maxLength={72}
                            enterKeyHint="done"
                            inputRef={confirmRef}
                            onChange={syncMatchOnChange}
                            onBlur={validateConfirmOnBlur}
                            error={confirmError}
                            toggleTestId="reset-confirm-toggle"
                            showLabel={t("adminAuthShowPassword")}
                            hideLabel={t("adminAuthHidePassword")}
                            capsLockLabel={t("adminAuthCapsLock")}
                        />
                        {error ? <p role="alert" className="text-sm text-[var(--tnl-danger)]">{error}</p> : null}
                        <button type="submit" className="tnl-btn tnl-btn-primary tnl-login-submit h-12 min-h-12 w-full" disabled={busy}>
                            {t(busy ? "adminWorking" : "adminRecoveryConfirm")}
                        </button>
                    </form>
                )}
                {!message ? backControl : null}
            </div>
        );
    }

    const tabs: Array<{ id: RecoveryTab; label: string; hintKey: "adminRecoveryTabResetHint" | "adminRecoveryTabPasswordHint" | "adminRecoveryTabEmailHint" }> = [
        { id: "reset", label: t("adminRecoveryTabReset"), hintKey: "adminRecoveryTabResetHint" },
        { id: "password", label: t("adminRecoveryTabPassword"), hintKey: "adminRecoveryTabPasswordHint" },
        { id: "email", label: t("adminRecoveryTabEmail"), hintKey: "adminRecoveryTabEmailHint" },
    ];
    const activeHint = t(tabs.find((item) => item.id === tab)?.hintKey ?? "adminRecoveryTabResetHint");

    return (
        <div className="space-y-4" data-testid="recovery-tabs-container">
            <div
                role="tablist"
                aria-label={t("adminRecoveryTitle")}
                className="grid grid-cols-1 gap-1.5 rounded-xl border border-[var(--tnl-border)] bg-[var(--gsm-bg-recessed)] p-1.5 min-[380px]:grid-cols-3"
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
                                    ? "bg-[var(--tnl-action-bg)] text-[var(--tnl-action-fg)] shadow-sm"
                                    : "text-[var(--tnl-body)] hover:text-[var(--tnl-heading)]"
                            }`}
                        >
                            {item.label}
                        </button>
                    );
                })}
            </div>
            <p className="text-xs leading-relaxed text-[var(--tnl-body)]" data-testid="recovery-tab-hint">
                {activeHint}
            </p>

            {message ? (
                renderSuccessCard(message)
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
                            <PasswordField
                                id="self-pw-current"
                                name="current_password"
                                label={t("adminSecurityPassword")}
                                autoComplete="current-password"
                                enterKeyHint="next"
                                toggleTestId="recovery-current-password-toggle"
                                showLabel={t("adminAuthShowPassword")}
                                hideLabel={t("adminAuthHidePassword")}
                                capsLockLabel={t("adminAuthCapsLock")}
                            />
                            <PasswordField
                                id="self-pw-new"
                                name="password"
                                label={t("adminSecurityNewPassword")}
                                autoComplete="new-password"
                                minLength={8}
                                maxLength={72}
                                enterKeyHint="next"
                                inputRef={newPasswordRef}
                                onChange={syncMatchOnChange}
                                hint={t("adminAuthPasswordRules")}
                                toggleTestId="recovery-new-password-toggle"
                                showLabel={t("adminAuthShowPassword")}
                                hideLabel={t("adminAuthHidePassword")}
                                capsLockLabel={t("adminAuthCapsLock")}
                            />
                            <PasswordField
                                id="self-pw-confirm"
                                name="confirm"
                                label={t("adminAuthRepeatPassword")}
                                autoComplete="new-password"
                                minLength={8}
                                maxLength={72}
                                enterKeyHint="done"
                                inputRef={confirmRef}
                                onChange={syncMatchOnChange}
                                onBlur={validateConfirmOnBlur}
                                error={confirmError}
                                toggleTestId="recovery-confirm-password-toggle"
                                showLabel={t("adminAuthShowPassword")}
                                hideLabel={t("adminAuthHidePassword")}
                                capsLockLabel={t("adminAuthCapsLock")}
                            />
                            <div>
                                <label htmlFor="self-pw-code" className="mb-1.5 block text-sm font-medium">{`${t("adminSecurityCode")} (${t("adminOptional")})`}</label>
                                <input id="self-pw-code" name="code" type="text" autoComplete="one-time-code" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" aria-describedby="self-pw-code-hint" className="tnl-field" />
                                <p id="self-pw-code-hint" className="mt-1 text-xs text-[var(--tnl-body)]">{t("adminRecoveryCodeHint")}</p>
                            </div>
                        </>
                    ) : (
                        <>
                            <div>
                                <label htmlFor="self-email-current" className="mb-1.5 block text-sm font-medium">{t("adminRecoveryIdentifierLabel")}</label>
                                <input id="self-email-current" name="current_email" type="text" required autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" className="tnl-field" />
                            </div>
                            <PasswordField
                                id="self-email-password"
                                name="current_password"
                                label={t("adminSecurityPassword")}
                                autoComplete="current-password"
                                enterKeyHint="next"
                                toggleTestId="recovery-email-password-toggle"
                                showLabel={t("adminAuthShowPassword")}
                                hideLabel={t("adminAuthHidePassword")}
                                capsLockLabel={t("adminAuthCapsLock")}
                            />
                            <div>
                                <label htmlFor="self-email-new" className="mb-1.5 block text-sm font-medium">{t("adminRecoveryNewEmail")}</label>
                                <input id="self-email-new" name="new_email" type="email" required autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" className="tnl-field" />
                            </div>
                            <div>
                                <label htmlFor="self-email-code" className="mb-1.5 block text-sm font-medium">{`${t("adminSecurityCode")} (${t("adminOptional")})`}</label>
                                <input id="self-email-code" name="code" type="text" autoComplete="one-time-code" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="done" aria-describedby="self-email-code-hint" className="tnl-field" />
                                <p id="self-email-code-hint" className="mt-1 text-xs text-[var(--tnl-body)]">{t("adminRecoveryCodeHint")}</p>
                            </div>
                        </>
                    )}
                    {error ? <p role="alert" className="text-sm text-[var(--tnl-danger)]" data-testid="recovery-error">{error}</p> : null}
                    <button type="submit" className="tnl-btn tnl-btn-primary tnl-login-submit h-12 min-h-12 w-full" disabled={busy} data-testid="recovery-submit">
                        {t(busy ? "adminWorking" : tab === "reset" ? "adminRecoveryRequest" : tab === "password" ? "adminRecoveryChangePasswordSubmit" : "adminRecoveryChangeEmailSubmit")}
                    </button>
                </form>
            )}
            {!message ? backControl : null}
        </div>
    );
}
