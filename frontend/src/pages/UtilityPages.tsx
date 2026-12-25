// Utility public pages: legal pages (CMS-driven), certificate verification, 404.

import { useCallback, useEffect, useRef, useState } from "react";
import "./utility-editorial.css";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowRight, BadgeCheck, Check, Copy, Download, QrCode, RotateCcw, Search, ShieldAlert, ShieldCheck } from "lucide-react";
import { apiGet, apiUrl, ApiError } from "@/lib/api/api";
import { PublicRequestError } from "@/components/site/PublicRequestError";
import { pick, useLocale } from "@/lib/i18n/i18n";
import { SignalStateSwap, Spinner, formatDate } from "@/components/site/Primitives";
import { TnlLogo } from "@/components/site/TnlLogo";
import { VerifyQrCode } from "@/components/site/VerifyQrCode";
import { CmsPage } from "@/pages/Home";
export { TermsPage, PrivacyPage } from "@/pages/LegalPages";

const SYSTEM_PAGE_ROUTES: Record<string, string> = {
    home: "/",
    member: "/member",
    activity: "/activity",
    news: "/news",
    publications: "/publications",
    contact: "/contact",
    terms: "/terms",
    privacy: "/privacy",
};

/** Any page the admin creates renders here via its slug. */
export function DynamicCmsPage() {
    const { slug } = useParams<{ slug: string }>();
    const location = useLocation();
    const canonicalRoute = slug ? SYSTEM_PAGE_ROUTES[slug] : undefined;
    if (canonicalRoute && !new URLSearchParams(location.search).has("preview")) {
        return <Navigate to={canonicalRoute} replace />;
    }
    return <CmsPage slug={slug ?? ""} testId={`cms-page-${slug ?? "unknown"}`} missing="not-found" />;
}

interface VerifyResponse {
    valid: boolean;
    name?: string;
    event_title?: string;
    event_title_id?: string | null;
    event_date?: string;
    status?: string;
    code?: string;
    issued_at?: string;
    message: string;
}

export function VerifyPage() {
    const { code } = useParams<{ code: string }>();
    const navigate = useNavigate();
    const { locale, t } = useLocale();
    const [inputCode, setInputCode] = useState(code || "");
    const [data, setData] = useState<VerifyResponse | null>(null);
    const [loading, setLoading] = useState(Boolean(code));
    const [searched, setSearched] = useState(Boolean(code));
    const [requestFailed, setRequestFailed] = useState(false);
    const [linkCopied, setLinkCopied] = useState(false);
    const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [request, setRequest] = useState({ code: code || "", attempt: 0 });
    useEffect(() => () => {
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    }, []);
    const [previousRoute, setPreviousRoute] = useState({ code, locale });
    if (previousRoute.code !== code || previousRoute.locale !== locale) {
        const codeChanged = previousRoute.code !== code;
        setPreviousRoute({ code, locale });
        if (codeChanged) {
            setInputCode(code || "");
            setRequest({ code: code || "", attempt: 0 });
            setData(null);
            setLoading(Boolean(code));
            setSearched(Boolean(code));
            setRequestFailed(false);
        } else if (request.code) {
            setData(null);
            setLoading(true);
            setRequestFailed(false);
        }
    }

    const runVerification = useCallback((targetCode: string) => {
        const clean = targetCode.trim();
        if (!clean) return;
        setRequest((previous) => ({ code: clean, attempt: previous.attempt + 1 }));
        setLoading(true);
        setSearched(true);
        setRequestFailed(false);
        setData(null);
    }, []);

    useEffect(() => {
        if (!request.code) return;
        let active = true;
        apiGet<VerifyResponse>(`/verify/${encodeURIComponent(request.code)}?lang=${locale}`)
            .then((res) => {
                if (active) setData(res);
            })
            .catch((error: unknown) => {
                if (!active) return;
                if (!(error instanceof ApiError && error.status === 404)) {
                    setRequestFailed(true);
                    return;
                }
                setData({
                    valid: false,
                    message: locale === "id"
                        ? "Sertifikat dengan kode tersebut tidak ditemukan dalam sistem validasi resmi Lab TNL ITS."
                        : "No valid certificate matched this verification code in the official TNL ITS records.",
                });
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => { active = false; };
    }, [request, locale]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const clean = inputCode.trim();
        if (!clean) return;
        if (clean === code) {
            runVerification(clean);
            return;
        }
        navigate(`/verify/${encodeURIComponent(clean)}`);
    };

    const handleReset = () => {
        setInputCode("");
        setData(null);
        setSearched(false);
        navigate("/verify");
    };

    return (
        <div className="utility-editorial verify-editorial" data-testid="verify-page">
            <section className="utility-masthead">
                <div className="tnl-container">
                    <span className="utility-kicker inline-flex items-center gap-2 mb-5">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {locale === "id" ? "Portal Verifikasi Resmi" : "Official Verification Portal"}
                    </span>
                    <h1 className="utility-title">
                        {locale === "id" ? "Verifikasi e-Sertifikat Lab TNL" : "TNL Lab e-Certificate Verification"}
                    </h1>
                    <p className="verify-intro">
                        {locale === "id"
                            ? "Sistem validasi keaslian sertifikat kegiatan, pelatihan, dan praktikum resmi dari Laboratorium Jaringan Telekomunikasi ITS."
                            : "Authenticity validation system for official activity, training, and practicum certificates issued by Telecommunication Network Laboratory ITS."}
                    </p>
                </div>
            </section>

            <section className="utility-section">
                <div className="tnl-container verify-desk">
                    {/* Search Form Card */}
                    <div className="verify-search">
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label htmlFor="verify-code" className="block font-bold uppercase mb-2">
                                    {locale === "id" ? "Masukkan Kode Sertifikat / Hasil Pindai QR" : "Enter Certificate Code / QR Scan"}
                                </label>
                                <div className="relative">
                                    <input
                                        id="verify-code"
                                        aria-describedby="verify-code-help"
                                        type="text"
                                        name="code"
                                        autoCapitalize="none"
                                        spellCheck={false}
                                        value={inputCode}
                                        onChange={(e) => setInputCode(e.target.value)}
                                        placeholder={locale === "id" ? "cth: TNL-2026-A1B2C3D4" : "e.g. TNL-2026-A1B2C3D4"}
                                        className="tnl-field pr-10 font-mono text-sm uppercase"
                                        data-testid="verify-input-code"
                                    />
                                    <QrCode className="absolute right-3 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--tnl-body)] pointer-events-none" aria-hidden="true" />
                                </div>
                                <p id="verify-code-help" className="mt-2 text-xs text-[var(--tnl-body)]">
                                    {locale === "id"
                                        ? "Kode tertera di bagian bawah lembar sertifikat fisik/PDF atau di URL hasil pemindaian QR code."
                                        : "The code is printed at the bottom of the certificate or inside the scanned QR code URL."}
                                </p>
                            </div>

                            <button
                                type="submit"
                                disabled={!inputCode.trim() || loading}
                                className="utility-button utility-button-primary w-full"
                                data-testid="verify-submit-button"
                            >
                                <Search className="h-4 w-4" />
                                {loading
                                    ? (locale === "id" ? "Memeriksa Validitas..." : "Verifying...")
                                    : (locale === "id" ? "Verifikasi Sekarang" : "Verify Certificate")}
                            </button>
                        </form>
                    </div>

                    {/* Result Card */}
                    <SignalStateSwap stateKey={loading ? "loading" : requestFailed ? "error" : searched && data ? (data.valid ? `valid-${data.code ?? "ok"}` : "invalid") : "idle"}>
                    {loading ? (
                        <div role="status" aria-live="polite" className="verify-result">
                            <Spinner label={t("loading")} />
                        </div>
                    ) : requestFailed ? (
                        <div className="verify-result" data-testid="verify-request-error">
                            <PublicRequestError locale={locale} onRetry={() => runVerification(code || inputCode)} retrying={loading} testId="verify-retry-error" />
                        </div>
                    ) : searched && data ? (
                        data.valid ? (
                            <div role="status" aria-live="polite" className="verify-result" data-testid="verify-valid">
                                <div className="flex flex-wrap items-center gap-3">
                                    <TnlLogo variant="auto" className="h-11 w-11 shrink-0" />
                                    <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold" style={{ background: "var(--tnl-status-open-bg)", color: "var(--tnl-status-open-fg)" }}>
                                        <BadgeCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                                        <span>{t("certificate_valid")}</span>
                                    </div>
                                </div>
                                <p className="utility-record-name mt-3">{data.name}</p>
                                <p className="mt-1 text-sm font-medium text-[var(--tnl-body)]">{pick(locale, data.event_title, data.event_title_id)}</p>
                                {data.event_date && (
                                    <p className="mt-1 text-xs" style={{ color: "var(--tnl-tan-text)" }}>
                                        {locale === "id" ? "Tanggal Kegiatan:" : "Event Date:"} {formatDate(data.event_date, locale)}
                                    </p>
                                )}
                                <div className="my-4 border-t border-dashed" style={{ borderColor: "var(--tnl-border)" }} />
                                {data.code ? (
                                    <>
                                        <p className="verify-record-code">{data.code}</p>
                                        <div className="verify-qr-panel" data-testid="verify-qr-panel">
                                            <div className="verify-qr-frame">
                                                <VerifyQrCode
                                                    value={`${typeof window !== "undefined" ? window.location.origin : "https://labtnl.site"}/verify/${encodeURIComponent(data.code)}`}
                                                    label={locale === "id" ? `Kode QR verifikasi untuk ${data.code}` : `Verification QR code for ${data.code}`}
                                                    size={108}
                                                />
                                            </div>
                                            <div className="min-w-0 flex-1 space-y-2">
                                                <p className="text-xs font-semibold text-[var(--tnl-heading)]">
                                                    {locale === "id" ? "Pindai atau bagikan tautan verifikasi" : "Scan or share verification link"}
                                                </p>
                                                <p className="text-xs text-[var(--tnl-body)]">
                                                    {locale === "id"
                                                        ? "Tautan ini membuka catatan keaslian resmi sertifikat secara langsung."
                                                        : "This link opens the official certificate authenticity record directly."}
                                                </p>
                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        const url = `${typeof window !== "undefined" ? window.location.origin : "https://labtnl.site"}/verify/${encodeURIComponent(data.code!)}`;
                                                        try {
                                                            await navigator.clipboard.writeText(url);
                                                            setLinkCopied(true);
                                                            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
                                                            copyTimerRef.current = setTimeout(() => setLinkCopied(false), 2000);
                                                        } catch {
                                                            setLinkCopied(false);
                                                        }
                                                    }}
                                                    className="inline-flex min-h-[44px] items-center gap-2 rounded border border-[var(--tnl-border)] bg-[var(--gsm-bg-page)] px-3 text-xs font-semibold text-[var(--tnl-heading)] transition-colors hover:border-[var(--tnl-link)]"
                                                    data-testid="verify-copy-link-button"
                                                >
                                                    <span className="tnl-t-copy-swap" data-copied={linkCopied ? "true" : "false"} aria-hidden="true">
                                                        <Copy className="tnl-t-copy-icon h-3.5 w-3.5" />
                                                        <Check className="tnl-t-check-icon h-3.5 w-3.5" />
                                                    </span>
                                                    <span>{linkCopied ? (locale === "id" ? "Tautan tersalin" : "Link copied") : (locale === "id" ? "Salin tautan" : "Copy link")}</span>
                                                </button>
                                            </div>
                                        </div>
                                    </>
                                ) : null}
                                <div className="mt-6 flex flex-col flex-wrap items-start justify-start gap-3 sm:flex-row sm:items-center">
                                    {data.code ? (
                                        <a
                                            href={apiUrl(`/certificates/${encodeURIComponent(data.code)}/pdf?lang=${locale}`)}
                                            download
                                            className="utility-button utility-button-primary"
                                            data-testid="download-certificate-btn"
                                        >
                                            <Download className="h-4 w-4" aria-hidden="true" />
                                            {locale === "id" ? "Unduh PDF Resmi" : "Download PDF Certificate"}
                                        </a>
                                    ) : null}
                                    <button
                                        type="button"
                                        onClick={handleReset}
                                        className="utility-button"
                                    >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        {locale === "id" ? "Verifikasi Sertifikat Lain" : "Check Another Code"}
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div role="status" aria-live="polite" className="verify-result tnl-t-shake" data-testid="verify-invalid">
                                <ShieldAlert className="h-10 w-10 text-[var(--destructive)]" aria-hidden="true" />
                                <h2 className="utility-title mt-4">
                                    {t("certificate_invalid")}
                                </h2>
                                <p className="mt-2 text-sm text-[var(--tnl-body)]">
                                    {data.message || (locale === "id"
                                        ? "Sertifikat dengan kode tersebut tidak ditemukan dalam sistem validasi resmi Lab TNL ITS."
                                        : "No certificate matched that verification code in our records.")}
                                </p>
                                <div className="mt-6">
                                    <button
                                        type="button"
                                        onClick={handleReset}
                                        className="utility-button"
                                    >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        {locale === "id" ? "Coba Kode Lain" : "Try Another Code"}
                                    </button>
                                </div>
                            </div>
                        )
                    ) : (
                        <div className="verify-idle">
                            <p className="utility-kicker">TNL / ITS</p>
                            <h2 className="tnl-h3 font-bold tracking-tight mt-3">{locale === "id" ? "Cara memverifikasi" : "How to verify"}</h2>
                            <ol className="mt-5 list-decimal pl-5 space-y-3 text-sm leading-relaxed">
                                <li>{locale === "id" ? "Temukan kode unik pada sertifikat atau tautan QR." : "Find the unique code on your certificate or QR link."}</li>
                                <li>{locale === "id" ? "Masukkan kode, lalu jalankan verifikasi." : "Enter the code and run verification."}</li>
                                <li>{locale === "id" ? "Cocokkan nama, kegiatan, dan tanggal dengan dokumen Anda." : "Match the name, event, and date against your document."}</li>
                            </ol>
                        </div>
                    )}
                    </SignalStateSwap>
                </div>
            </section>
        </div>
    );
}

export function NotFoundPage() {
    const { t, locale } = useLocale();
    const location = useLocation();
    return (
        <div className="utility-editorial not-found-editorial" data-testid="not-found-page">
            <div className="tnl-container">
                <p className="utility-kicker">404 / TNL · ITS</p>
                <div data-testid="not-found-empty-state">
                    <h1 className="utility-title">{t("not_found_title")}</h1>
                    <p>{t("not_found_body")}</p>
                </div>
                <div className="not-found-terminal" data-testid="not-found-terminal" aria-label={locale === "id" ? "Diagnostik rute" : "Route diagnostic"}>
                    <div className="not-found-terminal-bar">
                        <span>tnl-router · b-301</span>
                        <span className="not-found-terminal-err">HTTP 404</span>
                    </div>
                    <div className="not-found-terminal-body">
                        <p><span className="not-found-terminal-key">$ lookup </span><span>{location.pathname || "/unknown"}</span></p>
                        <p><span className="not-found-terminal-key">status  </span><span className="not-found-terminal-err">ROUTE_NOT_FOUND</span></p>
                        <p><span className="not-found-terminal-key">node    </span><span className="not-found-terminal-ok">labtnl.site · ONLINE</span></p>
                    </div>
                </div>
                <div className="not-found-actions">
                    <Link to="/" viewTransition className="utility-button utility-button-primary" data-testid="not-found-home-button">
                        {t("back_home")}
                    </Link>
                    <Link to="/contact" viewTransition className="utility-button">
                        {locale === "id" ? "Hubungi laboratorium" : "Contact the laboratory"}
                    </Link>
                </div>
                <nav className="not-found-quick-links" aria-label={locale === "id" ? "Tautan cepat" : "Quick links"}>
                    <Link to="/activity" viewTransition className="tnl-t-chevron-hover">{t("nav_activity")}<ArrowRight className="tnl-t-arrow h-4 w-4" aria-hidden="true" /></Link>
                    <Link to="/member" viewTransition className="tnl-t-chevron-hover">{t("nav_member")}<ArrowRight className="tnl-t-arrow h-4 w-4" aria-hidden="true" /></Link>
                    <Link to="/publications" viewTransition className="tnl-t-chevron-hover">{t("nav_publications")}<ArrowRight className="tnl-t-arrow h-4 w-4" aria-hidden="true" /></Link>
                    <Link to="/verify" viewTransition className="tnl-t-chevron-hover">{locale === "id" ? "Verifikasi Sertifikat" : "Verify Certificate"}<ArrowRight className="tnl-t-arrow h-4 w-4" aria-hidden="true" /></Link>
                </nav>
            </div>
        </div>
    );
}
