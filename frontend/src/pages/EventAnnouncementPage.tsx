import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, MessageCircle, RotateCcw, Sparkles } from "lucide-react";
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
    const { locale, t } = useLocale();
    const { data: event, isLoading, isError, error, refetch, isFetching } = useEvent(slug);
    const [nrpInput, setNrpInput] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [result, setResult] = useState<EventAnnouncementCheckResult | null>(null);
    const [copied, setCopied] = useState(false);
    const resultHeadingRef = useRef<HTMLHeadingElement>(null);
    const nrpInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (result) {
            window.scrollTo({ top: 0, behavior: "smooth" });
            resultHeadingRef.current?.focus();
        }
    }, [result]);

    if (isLoading) {
        return (
            <div className="event-portal announcement-portal" data-testid="event-announcement-page">
                <div className="announcement-stage">
                    <div className="tnl-container announcement-shell announcement-center">
                        <Spinner label={t("loading")} />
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
            ? `Masukkan Nomor Registrasi Pokok (NRP) yang kamu gunakan saat mendaftar ${eventTitle} untuk melihat hasil seleksi dan arahan tahap selanjutnya.`
            : `Enter the Student ID (NRP) you submitted during ${eventTitle} registration to view your selection status and next steps.`);

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setFormError(null);
        const digits = nrpInput.replace(/\D/g, "");
        if (digits.length < 5) {
            setFormError(locale === "id" ? "Masukkan NRP yang valid (minimal 5 angka)." : "Please enter a valid NRP (at least 5 digits).");
            return;
        }
        setSubmitting(true);
        try {
            const payload = await apiPost<EventAnnouncementCheckResult>(
                `/public/events/${encodeURIComponent(eventKey)}/announcement/check`,
                { nrp: digits },
            );
            setResult(payload);
        } catch (err) {
            setFormError(extractErrorMessage(err, locale));
        } finally {
            setSubmitting(false);
        }
    };

    const handleReset = () => {
        setResult(null);
        setNrpInput("");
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

    return (
        <article
            className="utility-editorial event-portal announcement-portal"
            data-testid="event-announcement-page"
            data-portal-accent={event.portal_accent || "sand"}
            data-outcome={outcome || "gate"}
        >
            <div className="announcement-stage">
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

                    <div className="announcement-center">
                        {!event.announcement_enabled ? (
                            <section className="announcement-frame" data-testid="announcement-not-open">
                                <img src="/assets/events/portal-selection-seal.svg" alt="" aria-hidden="true" className="announcement-seal" width={240} height={240} />
                                <div className="announcement-kicker-row">
                                    <span className="announcement-badge">{locale === "id" ? "SEGERA HADIR" : "COMING SOON"}</span>
                                    <span className="announcement-event-tag">{eventTitle}</span>
                                </div>
                                <h1 className="announcement-display">{pageTitle}</h1>
                                <p className="announcement-lead">
                                    {locale === "id"
                                        ? "Hasil seleksi untuk program ini belum dipublikasikan. Pantau terus pengumuman resmi di portal acara dan Instagram @tnlab_its."
                                        : "Selection results for this programme have not been published yet. Stay tuned to the event portal and Instagram @tnlab_its."}
                                </p>
                                <div className="announcement-footer-actions">
                                    <Link to={portalHref} className="announcement-secondary-btn">
                                        <ArrowLeft aria-hidden="true" className="size-4" />
                                        {locale === "id" ? "Kembali ke Portal Acara" : "Return to Event Portal"}
                                    </Link>
                                </div>
                            </section>
                        ) : !result ? (
                            /* STEP 1: NRP Verification Gate */
                            <section className="announcement-frame" aria-labelledby="announcement-gate-title" data-testid="announcement-gate">
                                <img src="/assets/events/portal-selection-seal.svg" alt="" aria-hidden="true" className="announcement-seal" width={240} height={240} />
                                <div className="announcement-kicker-row">
                                    <span className="announcement-badge">
                                        <Sparkles aria-hidden="true" className="size-3.5" />
                                        {locale === "id" ? "PENGUMUMAN SELEKSI" : "OFFICIAL SELECTION"}
                                    </span>
                                    <span className="announcement-event-tag">{eventTitle}</span>
                                </div>

                                <h1 id="announcement-gate-title" className="announcement-display">
                                    {pageTitle}
                                </h1>
                                <p className="announcement-lead">{pageIntro}</p>

                                <form className="announcement-form" onSubmit={handleSubmit} noValidate data-testid="announcement-check-form">
                                    <div>
                                        <label htmlFor="announcement-nrp" className="announcement-field-label">
                                            {locale === "id" ? "Nomor Registrasi Pokok (NRP)" : "Student ID (NRP)"}
                                        </label>
                                        <div className="announcement-input-row">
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
                                            <button
                                                type="submit"
                                                disabled={submitting || !nrpInput.trim()}
                                                className="announcement-submit"
                                                data-testid="announcement-check-submit"
                                            >
                                                {submitting
                                                    ? (locale === "id" ? "Memeriksa…" : "Checking…")
                                                    : (locale === "id" ? "Cek Hasil Seleksi" : "Check Selection Result")}
                                                <ArrowRight aria-hidden="true" className="size-4" />
                                            </button>
                                        </div>
                                    </div>
                                    {formError ? (
                                        <p id="announcement-nrp-error" role="alert" className="announcement-error" data-testid="announcement-error">
                                            {formError}
                                        </p>
                                    ) : null}
                                    <p id="announcement-nrp-privacy" className="announcement-privacy">
                                        {locale === "id"
                                            ? "NRP hanya digunakan untuk mencocokkan status kelulusan seleksi secara langsung dan tidak dipublikasikan."
                                            : "Your NRP is used strictly for private status verification and is never publicly listed."}
                                    </p>
                                </form>
                            </section>
                        ) : (
                            /* STEP 2: Grandeur Result Stage */
                            <section
                                className="announcement-frame"
                                aria-labelledby="announcement-result-heading"
                                data-testid={`announcement-result-${result.status}`}
                            >
                                <img src="/assets/events/portal-selection-seal.svg" alt="" aria-hidden="true" className="announcement-seal" width={240} height={240} />
                                <div className="announcement-kicker-row">
                                    <span className="announcement-badge" data-testid="announcement-result-badge">
                                        {isAccepted
                                            ? (locale === "id" ? "LOLOS SELEKSI · OFFICIAL SELECTION" : "SELECTED · OFFICIAL SELECTION")
                                            : (locale === "id" ? "HASIL SELEKSI · OFFICIAL NOTICE" : "SELECTION NOTICE")}
                                    </span>
                                    <span className="announcement-event-tag">{pick(locale, result.event_title, result.event_title_id)}</span>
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

                                <dl className="announcement-dossier" data-testid="announcement-result-dossier">
                                    {result.name ? (
                                        <div>
                                            <dt>{locale === "id" ? "Nama Peserta" : "Participant"}</dt>
                                            <dd data-testid="announcement-result-name">{result.name}</dd>
                                        </div>
                                    ) : null}
                                    <div>
                                        <dt>NRP</dt>
                                        <dd data-testid="announcement-result-nrp">{result.nrp}</dd>
                                    </div>
                                    <div>
                                        <dt>{locale === "id" ? "Status Seleksi" : "Status"}</dt>
                                        <dd>
                                            {isAccepted
                                                ? (locale === "id" ? "Dinyatakan Lolos" : "Accepted")
                                                : (locale === "id" ? "Belum Lolos" : "Not Selected")}
                                        </dd>
                                    </div>
                                </dl>

                                {pick(locale, result.message, result.message_id) ? (
                                    <p className="announcement-lead" data-testid="announcement-result-message">
                                        {pick(locale, result.message, result.message_id)}
                                    </p>
                                ) : isAccepted ? (
                                    <p className="announcement-lead" data-testid="announcement-result-message">
                                        {locale === "id"
                                            ? "Selamat bergabung dalam langkah lanjutan program ini bersama Laboratorium Jaringan Telekomunikasi ITS. Segera bergabung ke grup WhatsApp resmi di bawah ini untuk koordinasi briefing, pembagian tim, dan jadwal selanjutnya."
                                            : "Welcome to the next stage with Telecommunication Network Laboratory ITS. Please join the official WhatsApp group below for onboarding, team placement, and upcoming schedules."}
                                    </p>
                                ) : (
                                    <p className="announcement-lead" data-testid="announcement-result-message">
                                        {locale === "id"
                                            ? "Kami sangat mengapresiasi antusiasme, gagasan, dan waktu yang telah kamu curahkan dalam proses seleksi ini. Perjalanan inovasi tidak berhenti di sini — tetap terhubung bersama Laboratorium Jaringan Telekomunikasi ITS untuk kesempatan riset, pelatihan, dan kolaborasi mendatang."
                                            : "We genuinely appreciate the enthusiasm, ideas, and effort you brought to this selection. Your journey does not end here — stay connected with Telecommunication Network Laboratory ITS for upcoming research, training, and collaboration opportunities."}
                                    </p>
                                )}

                                {isAccepted && result.whatsapp_group_url ? (
                                    <div className="announcement-wa-card" data-testid="announcement-whatsapp-card">
                                        <p className="announcement-wa-eyebrow">
                                            {locale === "id" ? "LANGKAH WAJIB SELANJUTNYA · KOORDINASI RESMI" : "REQUIRED NEXT STEP · OFFICIAL COORDINATION"}
                                        </p>
                                        <h2 className="announcement-wa-title">
                                            {locale === "id" ? "Grup WhatsApp Resmi Peserta Lolos" : "Official Accepted Participants WhatsApp Group"}
                                        </h2>
                                        <p className="announcement-privacy">
                                            {locale === "id"
                                                ? "Gunakan tautan resmi di bawah untuk masuk ke grup koordinasi peserta terpilih. Mohon tidak membagikan tautan ini kepada pihak di luar daftar peserta lolos."
                                                : "Use the official invite below to enter the coordination group. Please keep this link private to selected participants."}
                                        </p>
                                        <div className="announcement-wa-actions">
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
                                        </div>
                                    </div>
                                ) : null}

                                {isAccepted && result.next_steps && result.next_steps.length > 0 ? (
                                    <div className="announcement-next-steps" data-testid="announcement-next-steps">
                                        <h3>{locale === "id" ? "Agenda & Langkah Selanjutnya" : "Post-Selection Schedule"}</h3>
                                        <ol>
                                            {result.next_steps.map((step, i) => (
                                                <li key={i}>
                                                    <span className="announcement-step-num" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                                                    <div>
                                                        <p className="font-semibold text-[var(--tnl-inverse-foreground)]">{pick(locale, step.title, step.title_id)}</p>
                                                        {pick(locale, step.detail, step.detail_id) ? (
                                                            <p className="mt-1 text-sm leading-relaxed text-[var(--tnl-inverse-foreground)]/75 whitespace-pre-line">
                                                                {pick(locale, step.detail, step.detail_id)}
                                                            </p>
                                                        ) : null}
                                                        {step.date ? (
                                                            <time dateTime={step.date} className="mt-1.5 block font-mono text-xs text-[var(--portal-accent)]">
                                                                {formatDate(step.date, locale)}
                                                            </time>
                                                        ) : null}
                                                    </div>
                                                </li>
                                            ))}
                                        </ol>
                                    </div>
                                ) : null}

                                <div className="announcement-footer-actions">
                                    <button
                                        type="button"
                                        onClick={handleReset}
                                        className="announcement-secondary-btn"
                                        data-testid="announcement-check-another"
                                    >
                                        <RotateCcw aria-hidden="true" className="size-4" />
                                        {locale === "id" ? "Cek NRP Lain" : "Check Another NRP"}
                                    </button>
                                    <div className="flex flex-wrap gap-3">
                                        {!isAccepted ? (
                                            <Link to="/activity?tab=events" className="announcement-secondary-btn">
                                                {locale === "id" ? "Jelajahi Program TNL Lainnya" : "Explore Other TNL Programmes"}
                                                <ArrowRight aria-hidden="true" className="size-4" />
                                            </Link>
                                        ) : null}
                                        <Link to={portalHref} className="announcement-secondary-btn">
                                            {locale === "id" ? "Kembali ke Portal Acara" : "Back to Event Portal"}
                                        </Link>
                                    </div>
                                </div>
                            </section>
                        )}
                    </div>
                </div>
            </div>
        </article>
    );
}
