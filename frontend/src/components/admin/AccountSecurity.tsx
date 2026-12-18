import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { apiPost } from "@/lib/api/api";
import { useMe } from "@/lib/api/hooks";
import { endSession } from "@/lib/api/session";
import { useAdminLocale, useAdminT } from "@/lib/i18n/admin-i18n";
import { AdminCard, AdminErrorBanner, AdminSectionHeader, ConfirmButton, adminError } from "@/pages/admin/AdminUI";
import { PasswordField } from "@/components/admin/PasswordField";

interface Setup { secret: string; email: string; otpauth_uri: string; expires_at: string }
interface SecurityResult { ok: boolean; totp_enabled?: boolean; recovery_codes?: string[] }

export function AccountSecurity() {
    const { data: me } = useMe();
    const { locale } = useAdminLocale();
    const loc = locale === "id" ? "id-ID" : "en-GB";
    const t = useAdminT();
    const qc = useQueryClient();
    const navigate = useNavigate();
    const [setup, setSetup] = useState<Setup | null>(null);
    const [codes, setCodes] = useState<string[]>([]);
    const [password, setPassword] = useState("");
    const [code, setCode] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [confirmDirty, setConfirmDirty] = useState(false);
    const [confirmError, setConfirmError] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [emailStatus, setEmailStatus] = useState("");
    const [error, setError] = useState("");
    const [enabled, setEnabled] = useState<boolean | null>(null);
    const isEnabled = enabled ?? me?.totp_enabled ?? false;
    const act = async (action: "totp-setup" | "totp-confirm" | "totp-recovery-codes" | "totp-disable") => {
        if (!me || busy) return;
        setBusy(true);
        setError("");
        setMessage("");
        try {
            if (action === "totp-setup") {
                setSetup(await apiPost<Setup>(`/admin/users/${me.id}/${action}`, { ...(password ? { password } : {}), ...(code ? { code } : {}) }));
            } else {
                const result = await apiPost<SecurityResult>(`/admin/users/${me.id}/${action}`, action === "totp-confirm" ? { code } : { password, code });
                setCodes(result.recovery_codes ?? []);
                if (action === "totp-confirm") { setSetup(null); setEnabled(true); }
                if (action === "totp-disable") { setSetup(null); setEnabled(false); }
                setMessage(t("adminSecurityUpdated"));
                void qc.invalidateQueries({ queryKey: ["auth", "me"] });
            }
            setPassword("");
            setCode("");
        } catch (err) { setError(adminError(err, t("adminSecurityError"))); }
        finally { setBusy(false); }
    };
    const changePassword = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (busy) return;
        const values = new FormData(event.currentTarget);
        const nextPw = String(values.get("password") ?? "");
        const confirmPw = String(values.get("confirm") ?? "");
        if (nextPw !== confirmPw) {
            setConfirmDirty(true);
            setConfirmError(t("adminAuthPasswordMismatch"));
            document.getElementById("change-confirm-password")?.focus();
            return;
        }
        setConfirmError("");
        setBusy(true);
        setError("");
        try {
            await apiPost("/auth/password/change", {
                current_password: values.get("current_password"),
                password: nextPw,
                ...(isEnabled ? { code: values.get("code") } : {}),
            });
            await endSession().catch(() => undefined);
            navigate("/admin/login", { replace: true });
        } catch (err) { setError(adminError(err, t("adminSecurityError"))); }
        finally { setBusy(false); }
    };
    const requestEmailChange = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (busy) return;
        const values = new FormData(event.currentTarget);
        setBusy(true);
        setError("");
        setEmailStatus("");
        try {
            await apiPost("/auth/email-change/request", {
                current_password: values.get("current_password"),
                new_email: values.get("new_email"),
                ...(isEnabled ? { code: values.get("code") } : {}),
            });
            setEmailStatus(t("adminSecurityEmailRequested"));
            event.currentTarget.reset();
        } catch (err) { setError(adminError(err, t("adminSecurityError"))); }
        finally { setBusy(false); }
    };
    if (!me?.id) return null;
    return <AdminCard testId="account-security">
        <AdminSectionHeader title={t("adminSecurityTitle")} description={t("adminSecurityDescription")} />
        {me.must_change_password ? (
            <div role="status" data-testid="account-default-password-warning" className="mt-3 rounded-lg border border-[var(--tnl-warning-border)] bg-[var(--tnl-warning-bg)] px-3.5 py-2.5 text-sm text-[var(--tnl-warning-ink)]">
                {t("adminSecurityDefaultPasswordWarning")}
            </div>
        ) : null}
        <p className="mt-3 text-sm">{t(isEnabled ? "adminSecurityEnabled" : "adminSecurityDisabled")}</p>
        {isEnabled && me.recovery_codes_remaining !== undefined ? <p className="mt-1 text-xs text-[var(--tnl-body)]">{t("adminSecurityRemaining").replace("{count}", String(me.recovery_codes_remaining))}</p> : null}
        <form className="mt-4 space-y-3" aria-label={t("adminSecurityTitle")} aria-busy={busy} onSubmit={(e) => { e.preventDefault(); void act(setup ? "totp-confirm" : isEnabled ? "totp-recovery-codes" : "totp-setup"); }}>
            {!setup ? (
                <PasswordField
                    id="security-password"
                    name="password"
                    label={t("adminSecurityPassword")}
                    autoComplete="current-password"
                    required={isEnabled}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    toggleTestId="security-password-toggle"
                    showLabel={t("adminAuthShowPassword")}
                    hideLabel={t("adminAuthHidePassword")}
                    capsLockLabel={t("adminAuthCapsLock")}
                />
            ) : <div className="space-y-2 rounded-lg border border-[var(--tnl-border)] p-3">
                <p className="text-xs">{t("adminSecuritySetupHelp").replace("{time}", new Date(setup.expires_at).toLocaleString(loc))}</p>
                <label htmlFor="security-secret" className="block text-sm font-medium">{t("adminSecuritySecret")}</label>
                <input id="security-secret" className="tnl-field font-mono" value={setup.secret} readOnly autoComplete="off" />
                <a href={setup.otpauth_uri} className="inline-flex min-h-11 items-center text-sm text-[var(--tnl-link)] underline">{t("adminSecurityOpenAuthenticator")}</a>
            </div>}
            {setup || isEnabled ? <div>
                <label htmlFor="security-code" className="mb-1.5 block text-sm font-medium">{t("adminSecurityCode")}</label>
                <input id="security-code" name="code" type="text" autoComplete="one-time-code" inputMode={setup ? "numeric" : "text"} pattern={setup ? "[0-9]{6}" : undefined} required value={code} onChange={(e) => setCode(e.target.value)} className="tnl-field" autoCapitalize="none" spellCheck={false} />
            </div> : null}
            <div className="flex flex-wrap gap-2">
                <button type="submit" className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm" disabled={busy}>{t(setup ? "adminSecurityConfirm" : isEnabled ? "adminSecurityRegenerate" : "adminSecuritySetup")}</button>
                {isEnabled ? <ConfirmButton label={t("adminSecurityDisable")} question={t("adminSecurityDisableQuestion")} confirmLabel={t("adminConfirm")} onConfirm={() => {
                    if (!password || !code) { setError(t("adminSecurityProofRequired")); return; }
                    return act("totp-disable");
                }} testId="security-disable" /> : null}
            </div>
        </form>
        {codes.length ? <div className="mt-4 space-y-3 rounded-lg border border-[var(--tnl-border)] p-3" data-testid="security-recovery-codes">
            <h3 className="font-semibold">{t("adminSecurityCodes")}</h3>
            <p className="text-sm">{t("adminSecurityCodesHelp")}</p>
            <ul className="grid gap-2 font-mono text-sm sm:grid-cols-2">{codes.map((item) => <li key={item}>{item}</li>)}</ul>
            <button type="button" className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm" onClick={() => setCodes([])}>{t("adminSecurityCodesDismiss")}</button>
        </div> : null}
        <form onSubmit={(e) => void changePassword(e)} className="mt-6 space-y-3 border-t border-[var(--tnl-border)] pt-4" aria-label={t("adminSecurityChangePassword")} data-testid="account-change-password-form">
            <PasswordField
                id="change-current-password"
                name="current_password"
                label={t("adminSecurityPassword")}
                autoComplete="current-password"
                enterKeyHint="next"
                toggleTestId="account-current-password-toggle"
                showLabel={t("adminAuthShowPassword")}
                hideLabel={t("adminAuthHidePassword")}
                capsLockLabel={t("adminAuthCapsLock")}
            />
            <PasswordField
                id="change-new-password"
                name="password"
                label={t("adminSecurityNewPassword")}
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                enterKeyHint="next"
                hint={t("adminAuthPasswordRules")}
                value={newPassword}
                onChange={(e) => {
                    const nextVal = e.target.value;
                    setNewPassword(nextVal);
                    if (confirmError && confirmPassword === nextVal) {
                        setConfirmError("");
                    }
                }}
                toggleTestId="account-new-password-toggle"
                showLabel={t("adminAuthShowPassword")}
                hideLabel={t("adminAuthHidePassword")}
                capsLockLabel={t("adminAuthCapsLock")}
            />
            <PasswordField
                id="change-confirm-password"
                name="confirm"
                label={t("adminAuthRepeatPassword")}
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
                enterKeyHint="done"
                value={confirmPassword}
                onChange={(e) => {
                    const nextConfirm = e.target.value;
                    setConfirmPassword(nextConfirm);
                    if (confirmError && nextConfirm === newPassword) {
                        setConfirmError("");
                    }
                }}
                onBlur={() => {
                    if (confirmPassword || confirmDirty) {
                        setConfirmDirty(true);
                        setConfirmError(confirmPassword && confirmPassword !== newPassword ? t("adminAuthPasswordMismatch") : "");
                    }
                }}
                error={confirmError}
                toggleTestId="account-confirm-password-toggle"
                showLabel={t("adminAuthShowPassword")}
                hideLabel={t("adminAuthHidePassword")}
                capsLockLabel={t("adminAuthCapsLock")}
            />
            {isEnabled ? <div><label htmlFor="change-password-code" className="mb-1.5 block text-sm font-medium">{t("adminSecurityCode")}</label><input id="change-password-code" name="code" className="tnl-field" autoComplete="one-time-code" required /></div> : null}
            <button type="submit" className="tnl-btn tnl-btn-primary h-11 min-h-11 text-sm" disabled={busy}>{t("adminSecurityChangePassword")}</button>
        </form>
        <form onSubmit={(e) => void requestEmailChange(e)} className="mt-6 space-y-3 border-t border-[var(--tnl-border)] pt-4" aria-label={t("adminSecurityChangeEmailTitle")} data-testid="account-email-change-form">
            <h3 className="text-sm font-semibold text-[var(--tnl-heading)]">{t("adminSecurityChangeEmailTitle")}</h3>
            <div>
                <label htmlFor="email-change-new" className="mb-1.5 block text-sm font-medium">{t("adminRecoveryNewEmail")}</label>
                <input id="email-change-new" name="new_email" type="email" className="tnl-field" autoComplete="email" autoCapitalize="none" spellCheck={false} required />
            </div>
            <PasswordField
                id="email-change-password"
                name="current_password"
                label={t("adminSecurityPassword")}
                autoComplete="current-password"
                enterKeyHint={isEnabled ? "next" : "done"}
                toggleTestId="account-email-password-toggle"
                showLabel={t("adminAuthShowPassword")}
                hideLabel={t("adminAuthHidePassword")}
                capsLockLabel={t("adminAuthCapsLock")}
            />
            {isEnabled ? <div><label htmlFor="email-change-code" className="mb-1.5 block text-sm font-medium">{t("adminSecurityCode")}</label><input id="email-change-code" name="code" className="tnl-field" autoComplete="one-time-code" required /></div> : null}
            <button type="submit" className="tnl-btn tnl-btn-outline h-11 min-h-11 text-sm" disabled={busy}>{t("adminSecurityChangeEmailButton")}</button>
            {emailStatus ? <p className="text-sm text-[var(--tnl-emerald-text)]" role="status">{emailStatus}</p> : null}
        </form>
        {error ? <div className="mt-4"><AdminErrorBanner message={error} /></div> : null}
        {message ? <p className="mt-3 text-sm" role="status">{message}</p> : null}
    </AdminCard>;
}
