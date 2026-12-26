// TNL Studio sign-in: email + password, plus Direct Google OIDC sign-in
// restricted to the ITS domains. Invite acceptance lives at /admin/invite/:token.

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Fingerprint, KeyRound, Moon, Sun } from "lucide-react";
import { ApiError, apiGet, apiPost } from "@/lib/api/api";
import { beginSession } from "@/lib/api/session";
import {
    getPasskeyCapabilities,
    parseRequestOptions,
    serializeCredential,
    signalUnknownCredentialSafe,
} from "@/lib/auth/passkeys";
import { useApplyThemeTokens, useThemeMode } from "@/lib/theme/theme";
import { useQuery } from "@tanstack/react-query";
import { TnlLogo } from "@/components/site/TnlLogo";
import type { AuthUser, GoogleAuthConfig } from "@/lib/types/types";
import { useAdminLocale, useAdminT } from "@/lib/i18n/admin-i18n";
import { PasswordRecoveryForm } from "@/components/admin/PasswordRecoveryForm";
import "./admin-login.css";

function errorText(err: unknown, fallback: string): string {
    if (err instanceof ApiError) {
        const detail = (err.body as { detail?: unknown })?.detail;
        if (typeof detail === "string") return detail;
        if (Array.isArray(detail) && detail.length && typeof detail[0]?.msg === "string") return detail[0].msg;
    }
    return fallback;
}

function requiresTwoFactor(err: unknown): boolean {
    if (!(err instanceof ApiError)) return false;
    const body = err.body as {
        code?: unknown;
        detail?: unknown;
        requires_code?: unknown;
        two_factor_required?: unknown;
    };
    if (body?.requires_code === true || body?.two_factor_required === true) return true;
    if (typeof body?.code === "string" && /^(two[-_]?factor|mfa|otp|verification)/i.test(body.code)) return true;
    const detail = body?.detail;
    if (typeof detail === "string") return /two[- ]?factor|verification code|\botp\b|\bmfa\b/i.test(detail);
    if (detail && typeof detail === "object") {
        const structured = detail as { code?: unknown; message?: unknown };
        if (typeof structured.code === "string" && /two[-_]?factor|mfa|otp|verification/i.test(structured.code)) return true;
        if (typeof structured.message === "string" && /two[- ]?factor|verification code|\botp\b|\bmfa\b/i.test(structured.message)) return true;
    }
    return false;
}

function Shell({ title, subtitle, viewKey, children }: { title: string; subtitle: string; viewKey?: string; children: React.ReactNode }) {
    useApplyThemeTokens();
    const { isDark, toggleTheme } = useThemeMode();
    const { locale, setLocale } = useAdminLocale();
    const t = useAdminT();
    const headingRef = useRef<HTMLHeadingElement>(null);
    const prevViewKeyRef = useRef<string | undefined>(viewKey);

    useEffect(() => {
        if (viewKey !== undefined && prevViewKeyRef.current !== viewKey) {
            prevViewKeyRef.current = viewKey;
            headingRef.current?.focus({ preventScroll: true });
        }
    }, [viewKey]);
    return (
        <div className="flex h-dvh max-h-dvh overflow-hidden" style={{ background: "var(--tnl-surface)" }} data-testid="login-shell">
            <section
                className="tnl-hero-gradient tnl-login-brand hidden w-[46%] flex-col justify-center p-12 lg:flex"
                data-testid="login-brand-panel"
                aria-label={t("adminAuthBrandLabel")}
            >
                <div className="tnl-login-aurora" aria-hidden="true" />
                <svg
                    className="tnl-login-rf-arcs"
                    viewBox="0 0 400 400"
                    fill="none"
                    aria-hidden="true"
                >
                    <circle cx="280" cy="280" r="90" stroke="currentColor" strokeWidth="1" className="tnl-login-rf-ring" />
                    <circle cx="280" cy="280" r="155" stroke="currentColor" strokeWidth="1" strokeDasharray="4 8" className="tnl-login-rf-ring tnl-login-rf-ring--2" />
                    <circle cx="280" cy="280" r="220" stroke="currentColor" strokeWidth="1" className="tnl-login-rf-ring tnl-login-rf-ring--3" />
                </svg>

                <div className="relative z-10">
                    <div className="mb-12">
                        <TnlLogo variant="light" className="h-12 w-12" />
                    </div>
                    <span
                        className="font-mono text-xs font-semibold uppercase tracking-[0.26em]"
                        style={{ color: "var(--tnl-tan)" }}
                        data-testid="login-eyebrow"
                    >
                        TNL STUDIO
                    </span>
                    <p
                        className="tnl-h2 mt-4 max-w-md text-[34px] font-semibold leading-[1.12] tracking-tight"
                        style={{ color: "var(--tnl-inverse-foreground)" }}
                        data-testid="login-brand-title"
                    >
                        {t("adminAuthLabName")}
                    </p>
                    <p
                        className="mt-4 max-w-md text-[15px] leading-relaxed"
                        style={{ color: "color-mix(in srgb, var(--tnl-inverse-foreground) 80%, transparent)" }}
                    >
                        {t("adminAuthDescription")}
                    </p>
                </div>
            </section>
            <section className="tnl-login-stage px-5 py-4 sm:px-8 lg:px-12 lg:py-6" data-testid="login-form-panel">
                <div className="tnl-login-toolbar">
                    <Link
                        to="/"
                        className="tnl-login-back-link"
                        data-testid="login-back-to-site"
                    >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>{t("adminAuthBackToSite")}</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setLocale(locale === "id" ? "en" : "id")}
                            className="tnl-login-utility-btn px-3 text-xs font-bold tracking-wider"
                            aria-label={t("adminLocaleToggleLabel")}
                            title={t("adminLocaleToggleLabel")}
                            data-testid="admin-locale-toggle"
                        >
                            {t("adminLocaleCode")}
                        </button>
                        <button
                            type="button"
                            onClick={toggleTheme}
                            className="tnl-login-utility-btn"
                            aria-label={isDark ? t("adminLightMode") : t("adminDarkMode")}
                            data-testid="login-theme-toggle"
                        >
                            {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
                        </button>
                    </div>
                </div>

                <div className="tnl-login-body">
                    <div className="tnl-login-card">
                        <div data-testid="login-mobile-brand">
                            <div className="mb-5 flex items-center gap-2.5 lg:hidden">
                                <TnlLogo variant="auto" className="h-8 w-8 shrink-0" />
                                <div className="min-w-0">
                                    <span className="block font-mono text-xs font-bold uppercase tracking-[0.2em] text-[var(--tnl-tan-text)]">
                                        TNL Studio
                                    </span>
                                    <span className="block truncate text-xs text-[var(--tnl-muted)]">
                                        {t("adminAuthLabName")}
                                    </span>
                                </div>
                            </div>
                            <h1
                                ref={headingRef}
                                tabIndex={-1}
                                className="tnl-h4 text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] focus:outline-none"
                            >
                                {title}
                            </h1>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--tnl-body)]">{subtitle}</p>
                        <div className="tnl-login-view-enter mt-7">{children}</div>
                    </div>
                    <footer className="tnl-login-footer" data-testid="login-footer-links">
                        <Link to="/privacy">{t("adminAuthPrivacyLink")}</Link>
                        <span aria-hidden="true">·</span>
                        <Link to="/contact">{t("adminAuthHelpLink")}</Link>
                    </footer>
                </div>
            </section>
        </div>
    );
}

export default function AdminLogin() {
    const navigate = useNavigate();
    const t = useAdminT();
    const [params, setSearchParams] = useSearchParams();
    const googleChallenge = params.get("google") === "two-factor";
    const recovering = params.get("mode") === "recovery";
    const [busy, setBusy] = useState(false);
    const [needsCode, setNeedsCode] = useState(googleChallenge);
    const [recoveryCode, setRecoveryCode] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [capsLockOn, setCapsLockOn] = useState(false);
    const [cooldown, setCooldown] = useState(0);
    const [inlineError, setInlineError] = useState(params.has("google_error") ? t("adminAuthLoginError") : "");
    const [passkeySupported, setPasskeySupported] = useState(false);
    const [passkeyBusy, setPasskeyBusy] = useState(false);
    const conditionalAbortRef = useRef<AbortController | null>(null);
    const codeRef = useRef<HTMLInputElement>(null);
    const emailRef = useRef<HTMLInputElement>(null);
    const passwordRef = useRef<HTMLInputElement>(null);

    const setRecovering = (next: boolean) => {
        setSearchParams((prev) => {
            const updated = new URLSearchParams(prev);
            if (next) updated.set("mode", "recovery");
            else updated.delete("mode");
            return updated;
        });
    };

    useEffect(() => {
        if (needsCode) codeRef.current?.focus();
    }, [needsCode]);

    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = window.setInterval(() => {
            setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
        }, 1000);
        return () => window.clearInterval(timer);
    }, [cooldown]);

    const handlePasswordKey = (event: KeyboardEvent<HTMLInputElement>) => {
        if (typeof event.getModifierState === "function") {
            setCapsLockOn(event.getModifierState("CapsLock"));
        }
    };

    const { data: googleConfig } = useQuery({
        queryKey: ["auth", "google-config"],
        queryFn: () => apiGet<GoogleAuthConfig>("/auth/google/config"),
        retry: false,
    });

    const { data: passkeyConfig } = useQuery({
        queryKey: ["auth", "passkey-config"],
        queryFn: () => apiGet<{ enabled: boolean; rp_id: string }>("/auth/passkeys/config"),
        retry: false,
    });

    const passkeyEnabled = passkeyConfig?.enabled !== false;

    const verifyPasskeyAssertion = useCallback(async (credential: PublicKeyCredential, rpId: string | undefined) => {
        const encoded = serializeCredential(credential);
        try {
            const loggedIn = await apiPost<AuthUser>("/auth/passkeys/login/verify", { credential: encoded });
            await beginSession();
            toast.success(t("adminAuthSignedIn"));
            navigate(loggedIn.must_change_password ? "/admin/account?first_login=1" : "/admin", { replace: true });
        } catch (err) {
            if (err instanceof ApiError && err.status === 404) {
                await signalUnknownCredentialSafe(rpId, encoded.id);
                const msg = t("adminAuthPasskeyUnknown");
                toast.error(msg);
                setInlineError(msg);
                return;
            }
            const msg = errorText(err, t("adminAuthPasskeyError"));
            toast.error(msg);
            setInlineError(msg);
        }
    }, [navigate, t]);

    const startConditionalAutofill = useCallback(async (signalGuard?: { active: boolean }) => {
        if (recovering || googleChallenge) return;
        const caps = await getPasskeyCapabilities();
        if (signalGuard && !signalGuard.active) return;
        setPasskeySupported(caps.supported);
        if (!caps.supported || !caps.conditionalGet || !passkeyEnabled) return;
        conditionalAbortRef.current?.abort();
        const controller = new AbortController();
        conditionalAbortRef.current = controller;
        try {
            const rawOptions = await apiPost<Record<string, unknown>>("/auth/passkeys/login/options", {});
            if (controller.signal.aborted || (signalGuard && !signalGuard.active)) return;
            const publicKey = parseRequestOptions(rawOptions);
            const credential = (await navigator.credentials.get({
                publicKey,
                signal: controller.signal,
                mediation: "conditional",
            })) as PublicKeyCredential | null;
            if (!credential || controller.signal.aborted || (signalGuard && !signalGuard.active)) return;
            await verifyPasskeyAssertion(credential, publicKey.rpId);
        } catch (err) {
            const name = err instanceof Error ? err.name : "";
            if (name === "NotAllowedError" || name === "AbortError") return;
        }
    }, [recovering, googleChallenge, passkeyEnabled, verifyPasskeyAssertion]);

    useEffect(() => {
        if (recovering || googleChallenge || !passkeyEnabled) return;
        const guard = { active: true };
        void Promise.resolve().then(() => {
            if (guard.active) void startConditionalAutofill(guard);
        });
        return () => {
            guard.active = false;
            conditionalAbortRef.current?.abort();
            conditionalAbortRef.current = null;
        };
    }, [recovering, googleChallenge, passkeyEnabled, startConditionalAutofill]);

    const signInWithPasskey = async () => {
        if (busy || passkeyBusy || cooldown > 0) return;
        conditionalAbortRef.current?.abort();
        const controller = new AbortController();
        conditionalAbortRef.current = controller;
        setInlineError("");
        setPasskeyBusy(true);
        try {
            const rawOptions = await apiPost<Record<string, unknown>>("/auth/passkeys/login/options", {});
            const publicKey = parseRequestOptions(rawOptions);
            let assertion: PublicKeyCredential | null = null;
            try {
                assertion = (await navigator.credentials.get({
                    publicKey,
                    signal: controller.signal,
                })) as PublicKeyCredential | null;
            } catch (err) {
                const name = err instanceof Error ? err.name : "";
                if (name === "NotAllowedError" || name === "AbortError") {
                    void startConditionalAutofill();
                    return;
                }
                const msg = t("adminAuthPasskeyError");
                toast.error(msg);
                setInlineError(msg);
                return;
            }
            if (!assertion) {
                void startConditionalAutofill();
                return;
            }
            await verifyPasskeyAssertion(assertion, publicKey.rpId);
        } catch (err) {
            const msg = errorText(err, t("adminAuthPasskeyError"));
            toast.error(msg);
            setInlineError(msg);
        } finally {
            setPasskeyBusy(false);
        }
    };

    const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (busy || cooldown > 0) return;
        const data = new FormData(e.currentTarget);
        setInlineError("");
        setBusy(true);
        try {
            const loggedIn = googleChallenge
                ? await apiPost<AuthUser>("/auth/google/complete", { code: String(data.get("code") ?? "") })
                : await apiPost<AuthUser>("/auth/login", {
                    email: String(data.get("email") ?? ""),
                    password: String(data.get("password") ?? ""),
                    code: String(data.get("code") ?? "") || null,
                });
            await beginSession();
            toast.success(t("adminAuthSignedIn"));
            navigate(loggedIn.must_change_password ? "/admin/account?first_login=1" : "/admin", { replace: true });
        } catch (err) {
            const message = errorText(err, t("adminAuthLoginError"));
            const twoFactor = requiresTwoFactor(err);
            if (twoFactor) {
                setNeedsCode(true);
            } else if (err instanceof ApiError && err.status === 429) {
                const retryAfter = (err.body as { retry_after?: unknown } | undefined)?.retry_after;
                const seconds = typeof retryAfter === "number" && Number.isFinite(retryAfter) && retryAfter > 0
                    ? Math.ceil(retryAfter)
                    : 30;
                setCooldown(seconds);
            } else if (!googleChallenge) {
                if (emailRef.current && !emailRef.current.value.trim()) {
                    emailRef.current.focus();
                } else {
                    passwordRef.current?.focus();
                }
            }
            toast.error(message);
            setInlineError(message);
        } finally {
            setBusy(false);
        }
    };

    const signInWithGoogle = () => {
        if (!googleConfig?.auth_base) {
            toast.error(t("adminAuthGoogleDisabled"));
            return;
        }
        const base = import.meta.env.BASE_URL.replace(/\/$/, "");
        window.location.href = googleConfig.auth_base.startsWith("/api/") ? `${base}${googleConfig.auth_base}` : googleConfig.auth_base;
    };

    if (recovering) {
        return (
            <Shell
                title={t("adminRecoveryTitle")}
                subtitle={t("adminRecoveryDescription")}
                viewKey="recovery"
            >
                <PasswordRecoveryForm onBack={() => setRecovering(false)} />
            </Shell>
        );
    }

    return (
        <Shell
            title={t("adminAuthSignIn")}
            subtitle={t("adminAuthLoginSubtitle")}
            viewKey={googleChallenge ? "google-2fa" : "login"}
        >
            <form onSubmit={onSubmit} className="space-y-4" data-testid="admin-login-form" aria-busy={busy}>
                {!googleChallenge ? <>
                <div>
                    <span
                        className="mb-1.5 block font-mono text-xs uppercase tracking-[0.2em]"
                        style={{ color: "var(--tnl-tan-text)" }}
                        data-testid="login-field-label-email"
                    >
                        {t("adminAuthEmail").toUpperCase()}
                    </span>
                    <label className="sr-only" htmlFor="login-email">{t("adminAuthEmail")}</label>
                    <input
                        id="login-email"
                        ref={emailRef}
                        name="email"
                        type="text"
                        className="tnl-field"
                        required
                        autoComplete="username webauthn"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        enterKeyHint="next"
                        aria-invalid={inlineError ? "true" : undefined}
                        aria-describedby={inlineError ? "login-error-message" : undefined}
                        onChange={() => { if (inlineError) setInlineError(""); }}
                        data-testid="login-email-input"
                    />
                </div>
                <div>
                    <span
                        className="mb-1.5 block font-mono text-xs uppercase tracking-[0.2em]"
                        style={{ color: "var(--tnl-tan-text)" }}
                        data-testid="login-field-label-password"
                    >
                        {t("adminAuthPassword").toUpperCase()}
                    </span>
                    <label className="sr-only" htmlFor="login-password">{t("adminAuthPassword")}</label>
                    <div className="relative">
                        <input
                            id="login-password"
                            ref={passwordRef}
                            name="password"
                            type={showPassword ? "text" : "password"}
                            className="tnl-field pr-14"
                            required
                            autoComplete="current-password"
                            enterKeyHint={needsCode ? "next" : "done"}
                            aria-invalid={inlineError ? "true" : undefined}
                            aria-describedby={inlineError ? "login-error-message" : undefined}
                            onChange={() => { if (inlineError) setInlineError(""); }}
                            onKeyDown={handlePasswordKey}
                            onKeyUp={handlePasswordKey}
                            onBlur={() => setCapsLockOn(false)}
                            data-testid="login-password-input"
                        />
                        <button
                            type="button"
                            className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-[var(--tnl-tan-text)] transition-colors hover:text-[var(--tnl-heading)]"
                            aria-pressed={showPassword}
                            aria-label={showPassword ? t("adminAuthHidePassword") : t("adminAuthShowPassword")}
                            data-testid="login-password-toggle"
                            onClick={() => setShowPassword((value) => !value)}
                        >
                            {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                        </button>
                    </div>
                    {capsLockOn ? (
                        <p
                            className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--tnl-warning-ink)]"
                            data-testid="login-caps-lock-warning"
                        >
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{t("adminAuthCapsLock")}</span>
                        </p>
                    ) : null}
                </div>
                </> : null}
                {needsCode ? (
                    <div className="tnl-login-2fa-reveal">
                        <span
                            className="mb-1.5 block font-mono text-xs uppercase tracking-[0.2em]"
                            style={{ color: "var(--tnl-tan-text)" }}
                            data-testid="login-field-label-code"
                        >
                            {t("adminAuthTwoFactorCode").toUpperCase()}
                        </span>
                        <label className="sr-only" htmlFor="login-code">{t("adminAuthTwoFactorCode")}</label>
                        <input
                            id="login-code"
                            ref={codeRef}
                            name="code"
                            inputMode={recoveryCode ? "text" : "numeric"}
                            autoComplete="one-time-code"
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            enterKeyHint="done"
                            required
                            className="tnl-field"
                            onChange={() => { if (inlineError) setInlineError(""); }}
                            data-testid="login-totp-input"
                        />
                        <p className="mt-1 text-xs text-[var(--tnl-body)]">{t(recoveryCode ? "adminSecurityCode" : "adminAuthTwoFactorHint")}</p>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                            <button type="button" aria-pressed={recoveryCode} className="inline-flex min-h-11 items-center text-sm text-[var(--tnl-link)] underline" onClick={() => { setRecoveryCode(!recoveryCode); codeRef.current?.focus(); }}>{t(recoveryCode ? "adminUseAuthenticatorCode" : "adminUseRecoveryCode")}</button>
                            {googleChallenge ? (
                                <Link
                                    to="/admin/login"
                                    className="inline-flex min-h-11 items-center text-sm text-[var(--tnl-body)] underline hover:text-[var(--tnl-link)]"
                                    data-testid="login-google-cancel"
                                >
                                    {t("adminAuthGoogleCancel")}
                                </Link>
                            ) : null}
                        </div>
                    </div>
                ) : null}
                <div
                    id="login-error-message"
                    className="min-h-5 text-sm leading-relaxed"
                    data-state={inlineError ? "error" : undefined}
                    style={{ color: "var(--tnl-danger)" }}
                    role="alert"
                    aria-live="polite"
                    data-testid="login-error"
                >
                    {inlineError}
                </div>
                {cooldown > 0 ? (
                    <p
                        className="rounded-lg border border-[var(--tnl-warning-border)] bg-[var(--tnl-warning-bg)] px-3 py-2 text-xs text-[var(--tnl-warning-ink)]"
                        role="status"
                        data-testid="login-rate-limit-notice"
                    >
                        {t("adminAuthRateLimitWait").replace("{seconds}", String(cooldown))}
                    </p>
                ) : null}
                <button type="submit" className="tnl-btn tnl-btn-primary tnl-login-submit w-full" disabled={busy || passkeyBusy || cooldown > 0} data-testid="login-submit-button">
                    {busy ? <span className="tnl-login-spinner" aria-hidden="true" /> : null}
                    {busy ? t("adminAuthSigningIn") : t("adminAuthSignIn")}
                    {!busy ? <ArrowRight className="tnl-login-submit-icon h-4 w-4" aria-hidden="true" /> : null}
                </button>
            </form>
            {passkeySupported && passkeyConfig?.enabled !== false && !googleChallenge ? (
                <button
                    type="button"
                    onClick={() => void signInWithPasskey()}
                    disabled={busy || passkeyBusy || cooldown > 0}
                    className="tnl-btn tnl-btn-outline mt-3 h-11 min-h-11 w-full"
                    data-testid="login-passkey-button"
                >
                    {passkeyBusy ? <span className="tnl-login-spinner" aria-hidden="true" /> : <Fingerprint className="h-4 w-4" aria-hidden="true" />}
                    {t(passkeyBusy ? "adminAuthPasskeyBusy" : "adminAuthPasskeySignIn")}
                </button>
            ) : null}
            {!googleChallenge ? (
                <div className="mt-3 flex justify-center">
                    <button
                        type="button"
                        className="inline-flex min-h-11 items-center text-sm font-medium text-[var(--tnl-link)] underline-offset-4 hover:underline"
                        onClick={() => setRecovering(true)}
                    >
                        {t("adminRecoveryForgot")}
                    </button>
                </div>
            ) : null}

            {googleConfig?.enabled && !googleChallenge ? (
                <>
                    <div className="my-5 flex items-center gap-3 text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                        <span className="h-px flex-1" style={{ background: "var(--tnl-border)" }} />
                        {t("adminAuthOr")}
                        <span className="h-px flex-1" style={{ background: "var(--tnl-border)" }} />
                    </div>
                    <button type="button" onClick={signInWithGoogle} className="tnl-btn tnl-btn-outline h-11 min-h-11 w-full" data-testid="login-google-button">
                        {t("adminAuthGoogleContinue")}
                    </button>
                    <p className="mt-3 text-xs text-[var(--tnl-body)]">
                        {t("adminAuthGoogleAccounts").replace("{domains}", googleConfig.allowed_domains.map((d) => `@${d}`).join(` ${t("adminAuthOr")} `))}
                    </p>
                </>
            ) : null}
        </Shell>
    );
}

export function AdminPasswordReset() {
    const [params] = useSearchParams();
    const t = useAdminT();
    return <Shell title={t("adminRecoveryTitle")} subtitle={t("adminRecoveryConfirmDescription")}><PasswordRecoveryForm token={params.get("token")} /></Shell>;
}

export function AdminEmailConfirm() {
    const [params] = useSearchParams();
    const t = useAdminT();
    const token = params.get("token");
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [error, setError] = useState("");

    const confirm = async () => {
        if (!token || busy) return;
        setBusy(true);
        setError("");
        try {
            await apiPost<{ ok: boolean; email: string }>("/auth/email-change/confirm", { token });
            setDone(true);
            toast.success(t("adminEmailConfirmDone"));
        } catch (err) {
            setError(errorText(err, t("adminEmailConfirmError")));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Shell title={t("adminEmailConfirmTitle")} subtitle={t("adminEmailConfirmDescription")}>
            <div className="space-y-4" data-testid="email-confirm-panel">
                {!token ? (
                    <p role="alert" className="text-sm text-[var(--tnl-danger)]">{t("adminEmailConfirmMissing")}</p>
                ) : done ? (
                    <div
                        className="tnl-login-view-enter space-y-4 rounded-xl border border-[var(--gsm-emerald)] bg-[var(--gsm-bg-elevated)] p-4"
                        data-testid="email-confirm-success-card"
                    >
                        <div className="flex items-start gap-2.5 text-sm font-medium text-[var(--tnl-emerald-text)]" role="status">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{t("adminEmailConfirmDone")}</span>
                        </div>
                        <Link to="/admin/login" className="tnl-btn tnl-btn-primary tnl-login-submit w-full">
                            <span>{t("adminAuthContinueToSignIn")}</span>
                            <ArrowRight className="tnl-login-submit-icon h-4 w-4" aria-hidden="true" />
                        </Link>
                    </div>
                ) : (
                    <>
                        {error ? <p role="alert" className="text-sm text-[var(--tnl-danger)]">{error}</p> : null}
                        <button
                            type="button"
                            onClick={() => void confirm()}
                            disabled={busy}
                            className="tnl-btn tnl-btn-primary tnl-login-submit h-12 min-h-12 w-full"
                            data-testid="email-confirm-submit"
                        >
                            {busy ? t("adminWorking") : t("adminEmailConfirmButton")}
                        </button>
                    </>
                )}
                {!done ? (
                    <Link to="/admin/login" className="inline-flex min-h-11 items-center text-sm text-[var(--tnl-link)] underline">
                        {t("adminRecoveryBack")}
                    </Link>
                ) : null}
            </div>
        </Shell>
    );
}

export function AdminInviteAccept() {
    const { token } = useParams<{ token: string }>();
    const navigate = useNavigate();
    const t = useAdminT();
    const [busy, setBusy] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [inlineError, setInlineError] = useState("");
    const confirmRef = useRef<HTMLInputElement>(null);

    const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const password = String(data.get("password") ?? "");
        if (password !== String(data.get("confirm") ?? "")) {
            setInlineError(t("adminAuthPasswordMismatch"));
            confirmRef.current?.focus();
            return;
        }
        setInlineError("");
        setBusy(true);
        try {
            await apiPost<AuthUser>("/auth/accept-invite", { token, password });
            await beginSession();
            toast.success(t("adminAuthInviteSuccess"));
            navigate("/admin", { replace: true });
        } catch (err) {
            const message = errorText(err, t("adminAuthInviteError"));
            setInlineError(message);
            toast.error(message);
        } finally {
            setBusy(false);
        }
    };

    const labelClass = "mb-1.5 block font-mono text-xs uppercase tracking-[0.2em]";
    const labelStyle = { color: "var(--tnl-tan-text)" };

    return (
        <Shell title={t("adminAuthInviteTitle")} subtitle={t("adminAuthInviteSubtitle")}>
            <form onSubmit={onSubmit} className="space-y-4" data-testid="invite-accept-form" aria-busy={busy}>
                <div>
                    <span className={labelClass} style={labelStyle} data-testid="invite-field-label-password">
                        {t("adminAuthNewPassword").toUpperCase()}
                    </span>
                    <label className="sr-only" htmlFor="invite-password">{t("adminAuthNewPassword")}</label>
                    <div className="relative">
                        <input id="invite-password" name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" className="tnl-field pr-14" required minLength={8} disabled={busy} data-testid="invite-password-input" />
                        <button
                            type="button"
                            onClick={() => setShowPassword((value) => !value)}
                            aria-pressed={showPassword}
                            aria-label={showPassword ? t("adminAuthHidePassword") : t("adminAuthShowPassword")}
                            className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-[var(--tnl-tan-text)] transition-colors hover:text-[var(--tnl-heading)]"
                            data-testid="invite-password-toggle"
                        >
                            {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                        </button>
                    </div>
                    <p className="mt-1 text-xs text-[var(--tnl-body)]">{t("adminAuthPasswordHint")}</p>
                </div>
                <div>
                    <span className={labelClass} style={labelStyle} data-testid="invite-field-label-confirm">
                        {t("adminAuthRepeatPassword").toUpperCase()}
                    </span>
                    <label className="sr-only" htmlFor="invite-confirm">{t("adminAuthRepeatPassword")}</label>
                    <div className="relative">
                        <input id="invite-confirm" ref={confirmRef} name="confirm" type={showConfirm ? "text" : "password"} autoComplete="new-password" className="tnl-field pr-14" required minLength={8} disabled={busy} data-testid="invite-confirm-input" />
                        <button
                            type="button"
                            onClick={() => setShowConfirm((value) => !value)}
                            aria-pressed={showConfirm}
                            aria-label={showConfirm ? t("adminAuthHidePassword") : t("adminAuthShowPassword")}
                            className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md text-[var(--tnl-tan-text)] transition-colors hover:text-[var(--tnl-heading)]"
                            data-testid="invite-confirm-toggle"
                        >
                            {showConfirm ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                        </button>
                    </div>
                </div>
                <div role="alert" aria-live="polite" className="min-h-5 text-sm" style={{ color: "var(--tnl-danger)" }} data-testid="invite-error">
                    {inlineError}
                </div>
                <button type="submit" className="tnl-btn tnl-btn-primary tnl-login-submit w-full" disabled={busy} data-testid="invite-submit-button">
                    {busy ? t("adminAuthSavingPassword") : t("adminAuthSetPassword")}
                    {!busy ? <KeyRound className="h-4 w-4" aria-hidden="true" /> : null}
                </button>
            </form>
        </Shell>
    );
}
