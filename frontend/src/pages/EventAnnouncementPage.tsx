import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, MessageCircle, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { ApiError, apiPost } from "@/lib/api/api";
import { useEvent } from "@/lib/api/hooks";
import { pick, useLocale } from "@/lib/i18n/i18n";
import type { EventAnnouncementCheckResult } from "@/lib/types/types";
import { TnlLogo } from "@/components/site/TnlLogo";
import { EmptyState, formatDate, Spinner } from "@/components/site/Primitives";
import { PublicRequestError } from "@/components/site/PublicRequestError";
import "./utility-editorial.css";
import "./activity-editorial.css";
import "./event-portal.css";
import "./event-announcement.css";

function extractErrorMessage(err: unknown, locale: "en" | "id"): string {
    if (err instanceof ApiError) {
        if (err.status === 429) {
            return locale === "id"
                ? "Terlalu banyak percobaan pengecekan. Silakan tunggu beberapa menit lalu coba lagi."
                : "Too many verification attempts. Please wait a few minutes and try again.";
        }
        const detail = err.body && typeof err.body === "object" && "detail" in err.body
            ? (err.body as { detail?: unknown }).detail
            : undefined;
        if (typeof detail === "string" && detail.trim()) return detail;
    }
    return locale === "id"
        ? "Gagal memverifikasi NRP. Silakan periksa koneksi Anda dan coba lagi."
        : "Could not verify NRP right now. Please check your connection and try again.";
}

export default function EventAnnouncementPage() {
    const { slug } = useParams<{ slug: string }>();
    return <EventAnnouncementContent key={slug ?? "__none__"} slug={slug} />;
}

function EventAnnouncementContent({ slug }: { slug?: string }) {
    const { locale, t } = useLocale();
    const { data: event, isLoading, isError, error, refetch, isFetching } = useEvent(slug);
    const [nrpInput, setNrpInput] = useState("");
    const [nameInput, setNameInput] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [result, setResult] = useState<EventAnnouncementCheckResult | null>(null);
    const [copied, setCopied] = useState(false);
    const resultHeadingRef = useRef<HTMLHeadingElement>(null);
    const nrpInputRef = useRef<HTMLInputElement>(null);
    const nameInputRef = useRef<HTMLInputElement>(null);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    useEffect(() => {
        if (result) {
            const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
            window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
            resultHeadingRef.current?.focus({ preventScroll: true });
        }
    }, [result]);

    if (isLoading) {
        return (
            <div className="event-portal announcement-portal" data-testid="event-announcement-page">
                <div className="announcement-stage">
                    <div className="tnl-container announcement-shell">
                        <div className="announcement-main">
                            <Spinner label={t("loading")} />
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    if (!event) {
        return (
            <div className="event-detail-editorial" data-testid="event-announcement-page">
                <header className="event-detail-header">
                    <div className="tnl-container">
                        <Link to="/activity?tab=events" className="activity-detail-link">
                            ← {locale === "id" ? "Semua acara" : "All events"}
                        </Link>
                        <p className="event-detail-kicker mt-4">TNL / {t("nav_events")}</p>
                    </div>
                </header>
                <section className="tnl-container tnl-section event-detail-content">
                    {isError && !(error instanceof ApiError && error.status === 404) ? (
                        <PublicRequestError locale={locale} onRetry={() => void refetch()} retrying={isFetching} testId="event-announcement-request-error" />
                    ) : (
                        <EmptyState
                            title={locale === "id" ? "Pengumuman tidak ditemukan" : "Announcement unavailable"}
                            body={locale === "id" ? "Halaman pengumuman seleksi ini tidak tersedia atau acara belum dipublikasikan." : "This selection announcement page is unavailable or the event is not published."}
                            testId="event-announcement-unavailable"
                        />
                    )}
                </section>
            </div>
        );
    }

    const eventKey = event.slug || event.id;
    const portalHref = `/activity/events/${encodeURIComponent(eventKey)}`;
    const eventTitle = pick(locale, event.title, event.title_id);
    const heroImage = event.hero_image || "/assets/events/portal-network.svg";
    const pageTitle = pick(locale, event.announcement_title, event.announcement_title_id)
        || (locale === "id" ? "Pengumuman Hasil Seleksi" : "Selection Results Announcement");
    const pageIntro = pick(locale, event.announcement_intro, event.announcement_intro_id)
        || (locale === "id"
            ? `Masukkan Nomor Registrasi Pokok (NRP) dan nama lengkap yang Anda gunakan saat mendaftar ${eventTitle} untuk melihat hasil seleksi.`
            : `Enter the Student ID (NRP) and full name you submitted during ${eventTitle} registration to view your selection status.`);

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setFormError(null);
        const digits = nrpInput.replace(/\D/g, "");
        const trimmedName = nameInput.trim();
        if (digits.length < 5) {
            setFormError(locale === "id" ? "Masukkan NRP yang valid (minimal 5 angka)." : "Please enter a valid NRP (at least 5 digits).");
            nrpInputRef.current?.focus();
            return;
        }
        if (trimmedName.length < 2) {
            setFormError(locale === "id" ? "Masukkan nama lengkap yang Anda daftarkan." : "Please enter the full name you registered with.");
            nameInputRef.current?.focus();
            return;
        }
        setSubmitting(true);
        try {
            const payload = await apiPost<EventAnnouncementCheckResult>(
                `/public/events/${encodeURIComponent(eventKey)}/announcement/check`,
                { nrp: digits, name: trimmedName },
            );
            if (!mountedRef.current) return;
            setResult(payload);
        } catch (err) {
            if (!mountedRef.current) return;
            setFormError(extractErrorMessage(err, locale));
        } finally {
            if (mountedRef.current) setSubmitting(false);
        }
    };

    const handleReset = () => {
        setResult(null);
        setNrpInput("");
        setNameInput("");
        setFormError(null);
        setCopied(false);
        window.setTimeout(() => nrpInputRef.current?.focus(), 30);
    };

    const handleCopyWa = async (url: string) => {
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            toast.success(locale === "id" ? "Tautan grup WhatsApp disalin." : "WhatsApp group link copied.");
            window.setTimeout(() => setCopied(false), 3000);
        } catch {
            toast.error(locale === "id" ? "Gagal menyalin tautan." : "Could not copy link.");
        }
    };

    const outcome = result?.status;
    const isAccepted = outcome === "accepted";
    const resolvedEventTitle = result ? pick(locale, result.event_title, result.event_title_id) : eventTitle;
    const resultMessage = result
        ? (pick(locale, result.message, result.message_id)
            || (isAccepted
                ? (locale === "id"
                    ? "Selamat bergabung di tahap selanjutnya bersama Laboratorium Jaringan Telekomunikasi ITS. Segera bergabung ke grup WhatsApp resmi di bawah untuk koordinasi dan jadwal onboarding."
                    : "Welcome to the next stage with Telecommunication Network Laboratory ITS. Join the official WhatsApp group below for onboarding and team coordination.")
                : (locale === "id"
                    ? "Kami mengapresiasi antusiasme dan usaha Anda dalam proses seleksi ini. Tetap terhubung bersama Laboratorium Jaringan Telekomunikasi ITS untuk program dan kolaborasi riset mendatang."
                    : "We appreciate your enthusiasm and effort throughout this selection. Stay connected with Telecommunication Network Laboratory ITS for upcoming programmes and research opportunities.")))
        : "";

    return (
        <article
            className="utility-editorial event-portal announcement-portal"
            data-testid="event-announcement-page"
            data-portal-accent={event.portal_accent || "sand"}
            data-outcome={outcome || "gate"}
        >
            <header className="announcement-stage">
                <div className="announcement-backdrop" aria-hidden="true">
                    <img src={heroImage} alt="" fetchPriority="high" width={1600} height={900} />
                </div>

                <div className="tnl-container announcement-shell">
                    <div className="portal-topline">
                        <Link to={portalHref} viewTransition className="portal-back" data-testid="announcement-back-portal">
                            <ArrowLeft aria-hidden="true" className="size-4" />
                            {locale === "id" ? "Kembali ke portal acara" : "Back to event portal"}
                        </Link>
                        <div className="flex items-center gap-3">
                            <TnlLogo variant="white" className="size-7 shrink-0" />
                            <span className="portal-imprint">TNL / ITS</span>
                        </div>
                    </div>

                    <div className="announcement-main">
                        {!event.announcement_enabled ? (
                            <section className="announcement-content" data-testid="announcement-not-open">
                                <div className="announcement-eyebrow">
                                    <span className="announcement-status-pill">{locale === "id" ? "Segera Hadir" : "Coming Soon"}</span>
                                    <span className="announcement-sep" aria-hidden="true">/</span>
                                    <span>{eventTitle}</span>
                                </div>
                                <h1 className="announcement-display">{pageTitle}</h1>
                                <p className="announcement-lead">
                                    {locale === "id"
                                        ? "Hasil seleksi untuk program ini belum dipublikasikan. Pantau pengumuman resmi di portal acara dan Instagram @tnlab_its."
                                        : "Selection results for this programme have not been published yet. Follow official updates on the event portal and Instagram @tnlab_its."}
                                </p>
                                <div className="announcement-actions">
                                    <Link to={portalHref} className="announcement-secondary-btn">
                                        <ArrowLeft aria-hidden="true" className="size-4" />
                                        {locale === "id" ? "Kembali ke Portal Acara" : "Return to Event Portal"}
                                    </Link>
                                </div>
                            </section>
                        ) : !result ? (
                            /* STEP 1: Whole-page NRP Verification Gate */
                            <section className="announcement-content" aria-labelledby="announcement-gate-title" data-testid="announcement-gate">
                                <div className="announcement-eyebrow">
                                    <span className="announcement-status-pill">
                                        {locale === "id" ? "Pengumuman Seleksi" : "Selection Results"}
                                    </span>
                                    <span className="announcement-sep" aria-hidden="true">/</span>
                                    <span>{eventTitle}</span>
                                </div>

                                <h1 id="announcement-gate-title" className="announcement-display">
                                    {pageTitle}
                                </h1>
                                <p className="announcement-lead">{pageIntro}</p>

                                <form className="announcement-form" onSubmit={handleSubmit} noValidate data-testid="announcement-check-form">
                                    <div className="announcement-fields-grid">
                                        <div className="announcement-field-group">
                                            <label htmlFor="announcement-nrp" className="announcement-field-label">
                                                {locale === "id" ? "Nomor Registrasi Pokok (NRP)" : "Student ID (NRP)"}
                                            </label>
                                            <input
                                                ref={nrpInputRef}
                                                id="announcement-nrp"
                                                name="nrp"
                                                type="text"
                                                inputMode="numeric"
                                                autoComplete="off"
                                                spellCheck={false}
                                                value={nrpInput}
                                                onChange={(e) => {
                                                    setNrpInput(e.target.value);
                                                    if (formError) setFormError(null);
                                                }}
                                                placeholder={locale === "id" ? "Contoh: 5048251007" : "e.g. 5048251007"}
                                                className="announcement-nrp-input"
                                                aria-invalid={Boolean(formError)}
                                                aria-describedby={formError ? "announcement-nrp-error" : "announcement-nrp-privacy"}
                                                data-testid="announcement-nrp-input"
                                            />
                                        </div>
                                        <div className="announcement-field-group">
                                            <label htmlFor="announcement-name" className="announcement-field-label">
                                                {locale === "id" ? "Nama Lengkap Pendaftar" : "Registered Full Name"}
                                            </label>
                                            <input
                                                ref={nameInputRef}
                                                id="announcement-name"
                                                name="name"
                                                type="text"
                                                autoComplete="name"
                                                value={nameInput}
                                                onChange={(e) => {
                                                    setNameInput(e.target.value);
                                                    if (formError) setFormError(null);
                                                }}
                                                placeholder={locale === "id" ? "Sesuai formulir pendaftaran" : "As submitted at registration"}
                                                className="announcement-nrp-input announcement-name-input"
                                                aria-invalid={Boolean(formError)}
                                                aria-describedby={formError ? "announcement-nrp-error" : "announcement-nrp-privacy"}
                                                data-testid="announcement-name-input"
                                            />
                                        </div>
                                    </div>
                                    <div className="announcement-input-row">
                                        <button
                                            type="submit"
                                            disabled={submitting}
                                            className="announcement-submit"
                                            data-testid="announcement-check-submit"
                                        >
                                            {submitting
                                                ? (locale === "id" ? "Memeriksa…" : "Checking…")
                                                : (locale === "id" ? "Cek Hasil Seleksi" : "Check Result")}
                                            <ArrowRight aria-hidden="true" className="size-4" />
                                        </button>
                                    </div>
                                    {formError ? (
                                        <p id="announcement-nrp-error" role="alert" className="announcement-error" data-testid="announcement-error">
                                            {formError}
                                        </p>
                                    ) : null}
                                    <p id="announcement-nrp-privacy" className="announcement-privacy">
                                        {locale === "id"
                                            ? "NRP dan nama lengkap hanya digunakan untuk verifikasi status secara langsung dan tidak dipublikasikan."
                                            : "Your NRP and full name are used strictly for private status verification and are never publicly listed."}
                                    </p>
                                </form>
                            </section>
                        ) : (
                            /* STEP 2: Whole-page Minimalist Result Reveal */
                            <section
                                className="announcement-content"
                                aria-labelledby="announcement-result-heading"
                                data-testid={`announcement-result-${result.status}`}
                            >
                                <div className="announcement-eyebrow">
                                    <span className="announcement-status-pill" data-testid="announcement-result-badge">
                                        {isAccepted
                                            ? (locale === "id" ? "Lolos Seleksi" : "Official Selection")
                                            : (locale === "id" ? "Hasil Seleksi" : "Selection Notice")}
                                    </span>
                                    <span className="announcement-sep" aria-hidden="true">/</span>
                                    <span>{resolvedEventTitle}</span>
                                </div>

                                <h1
                                    id="announcement-result-heading"
                                    ref={resultHeadingRef}
                                    tabIndex={-1}
                                    className="announcement-display"
                                    data-testid="announcement-result-headline"
                                >
                                    {pick(locale, result.headline, result.headline_id)}
                                </h1>
                                <p className="announcement-subtitle" data-testid="announcement-result-subtitle">
                                    {pick(locale, result.subtitle, result.subtitle_id)}
                                </p>
                                <p className="announcement-lead" data-testid="announcement-result-message">
                                    {resultMessage}
                                </p>

                                <div className="announcement-actions">
                                    {isAccepted && result.whatsapp_group_url ? (
                                        <div className="announcement-action-row" data-testid="announcement-whatsapp-card">
                                            <a
                                                href={result.whatsapp_group_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="announcement-wa-cta"
                                                data-testid="announcement-whatsapp-link"
                                            >
                                                <MessageCircle aria-hidden="true" className="size-4" />
                                                {locale === "id" ? "Gabung Grup WhatsApp Resmi" : "Join Official WhatsApp Group"}
                                                <ExternalLink aria-hidden="true" className="size-4" />
                                            </a>
                                            <button
                                                type="button"
                                                onClick={() => void handleCopyWa(result.whatsapp_group_url!)}
                                                className="announcement-secondary-btn"
                                                data-testid="announcement-whatsapp-copy"
                                            >
                                                {copied ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
                                                {copied
                                                    ? (locale === "id" ? "Tautan Disalin" : "Copied")
                                                    : (locale === "id" ? "Salin Tautan" : "Copy Link")}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleReset}
                                                className="announcement-ghost-btn"
                                                data-testid="announcement-check-another"
                                            >
                                                <RotateCcw aria-hidden="true" className="size-4" />
                                                {locale === "id" ? "Cek NRP Lain" : "Check Another NRP"}
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="announcement-action-row">
                                            <button
                                                type="button"
                                                onClick={handleReset}
                                                className="announcement-secondary-btn"
                                                data-testid="announcement-check-another"
                                            >
                                                <RotateCcw aria-hidden="true" className="size-4" />
                                                {locale === "id" ? "Cek NRP Lain" : "Check Another NRP"}
                                            </button>
                                            {!isAccepted ? (
                                                <Link to="/activity?tab=events" className="announcement-ghost-btn">
                                                    {locale === "id" ? "Jelajahi Program TNL Lainnya" : "Explore Other TNL Programmes"}
                                                    <ArrowRight aria-hidden="true" className="size-4" />
                                                </Link>
                                            ) : null}
                                        </div>
                                    )}

                                    {isAccepted && result.whatsapp_group_url ? (
                                        <p className="announcement-privacy">
                                            {locale === "id"
                                                ? "Mohon menjaga tautan grup koordinasi ini khusus untuk peserta terpilih."
                                                : "Please keep this official coordination group invite private to selected participants."}
                                        </p>
                                    ) : null}
                                </div>
                            </section>
                        )}
                    </div>

                    {/* Architectural bottom facts strip anchoring 100svh, matching EventPortal */}
                    {result ? (
                        <dl className="announcement-facts" data-testid="announcement-result-dossier">
                            {result.name ? (
                                <div>
                                    <dt>{locale === "id" ? "Peserta" : "Participant"}</dt>
                                    <dd data-testid="announcement-result-name">{result.name}</dd>
                                </div>
                            ) : null}
                            <div>
                                <dt>NRP</dt>
                                <dd data-testid="announcement-result-nrp">{result.nrp}</dd>
                            </div>
                            <div>
                                <dt>{locale === "id" ? "Status" : "Status"}</dt>
                                <dd data-accent={isAccepted ? "true" : undefined}>
                                    {isAccepted
                                        ? (locale === "id" ? "Lolos Seleksi" : "Accepted")
                                        : (locale === "id" ? "Belum Lolos" : "Not Selected")}
                                </dd>
                            </div>
                            <div>
                                <dt>{locale === "id" ? "Program" : "Programme"}</dt>
                                <dd>{resolvedEventTitle}</dd>
                            </div>
                        </dl>
                    ) : (
                        <dl className="announcement-facts">
                            <div>
                                <dt>{locale === "id" ? "Program" : "Programme"}</dt>
                                <dd>{eventTitle}</dd>
                            </div>
                            <div>
                                <dt>{locale === "id" ? "Tahap" : "Stage"}</dt>
                                <dd>
                                    {event.announcement_enabled
                                        ? (locale === "id" ? "Pengumuman Seleksi Dibuka" : "Selection Results Open")
                                        : (locale === "id" ? "Menunggu Publikasi" : "Pending Publication")}
                                </dd>
                            </div>
                            <div>
                                <dt>{locale === "id" ? "Penyelenggara" : "Host"}</dt>
                                <dd>{locale === "id" ? "Laboratorium Jaringan Telekomunikasi · ITS" : "Telecommunication Network Laboratory · ITS"}</dd>
                            </div>
                        </dl>
                    )}
                </div>
            </header>

            {result && isAccepted && result.next_steps && result.next_steps.length > 0 ? (
                <section className="announcement-schedule-band" data-testid="announcement-next-steps">
                    <div className="tnl-container">
                        <div className="portal-section-grid">
                            <div className="portal-section-heading">
                                <p className="portal-label">{locale === "id" ? "Tahap Selanjutnya" : "Next Steps"}</p>
                                <h2>{locale === "id" ? "Agenda Pasca-Seleksi" : "Post-Selection Schedule"}</h2>
                            </div>
                            <ol className="announcement-schedule-list">
                                {result.next_steps.map((step, i) => (
                                    <li key={i}>
                                        <span className="portal-program-number" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                                        <div>
                                            <h3 className="text-base font-medium text-[var(--tnl-heading)]">{pick(locale, step.title, step.title_id)}</h3>
                                            {pick(locale, step.detail, step.detail_id) ? (
                                                <p className="mt-1.5 text-sm leading-relaxed text-[var(--tnl-body)] whitespace-pre-line">
                                                    {pick(locale, step.detail, step.detail_id)}
                                                </p>
                                            ) : null}
                                            {step.date ? (
                                                <time dateTime={step.date} className="mt-2 block font-mono text-xs text-[var(--tnl-tan-text)]">
                                                    {formatDate(step.date, locale)}
                                                </time>
                                            ) : null}
                                        </div>
                                    </li>
                                ))}
                            </ol>
                        </div>
                    </div>
                </section>
            ) : null}
        </article>
    );
}
