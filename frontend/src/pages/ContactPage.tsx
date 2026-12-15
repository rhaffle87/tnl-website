import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import {
    Check,
    CheckCircle2,
    Copy,
    MapPin,
    Navigation,
    Send,
    ArrowUpRight,
} from "lucide-react";
import { apiPost, ApiError } from "@/lib/api/api";
import { pick, pickProp, useLocale } from "@/lib/i18n/i18n";
import { usePage, useSettings } from "@/lib/api/hooks";
import { getContactMapLinks } from "@/lib/utils/contact-map";
import { parseInstagram } from "@/lib/utils/instagram";
import { EASE_OUT_EXPO, SPRING_MICRO } from "@/lib/motion/presets";
import { BlockRenderer } from "@/components/site/Blocks";
import { Spinner } from "@/components/site/Primitives";
import { PublicRequestError } from "@/components/site/PublicRequestError";
import type { Block } from "@/lib/types/types";
import { visibleCmsBlocks } from "@/lib/utils/cms-blocks";
import "./editorial-content.css";

interface ContactResponse {
    ok: boolean;
    message: string;
}

const TOPIC_PILLS = [
    { id: "research", short_id: "Riset", short_en: "Research", label_id: "Kolaborasi Riset", label_en: "Research Collaboration" },
    { id: "training", short_id: "Pelatihan", short_en: "Training", label_id: "Pelatihan & Sertifikasi", label_en: "Training & Certification" },
    { id: "academic", short_id: "Praktikum", short_en: "Practicum", label_id: "Praktikum / Akademik", label_en: "Practicum / Academics" },
    { id: "visit", short_id: "Kunjungan", short_en: "Lab Visit", label_id: "Kunjungan Lab / Umum", label_en: "Lab Visit / General Inquiry" },
] as const;

export function ContactContent({ blocks }: { blocks?: Block[] }) {
    const { locale } = useLocale();
    const reducedMotion = useReducedMotion();
    const { data: settings } = useSettings();
    const isId = locale === "id";
    const mapLinks = getContactMapLinks(settings?.contact?.maps_url);
    const [params] = useSearchParams();
    const initialPill = TOPIC_PILLS.find((pill) => pill.id === params.get("topic"));

    // Form state
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [subject, setSubject] = useState(() => initialPill ? (isId ? initialPill.label_id : initialPill.label_en) : "");
    const [message, setMessage] = useState(() => {
        const ref = params.get("ref");
        return !ref ? "" : isId
            ? `Halo, saya ingin meminta akses modul praktikum (referensi: ${ref}). Mohon informasinya. Terima kasih.`
            : `Hello, I would like to request access to practicum modules (reference: ${ref}). Please advise. Thank you.`;
    });
    const [consent, setConsent] = useState<typeof locale | null>(null);
    const [companyWebsite, setCompanyWebsite] = useState("");
    const [activePill, setActivePill] = useState<string | null>(() => initialPill?.id ?? null);

    const [sending, setSending] = useState(false);
    const submitting = useRef(false);
    const [requestError, setRequestError] = useState("");
    const [submitErrorTick, setSubmitErrorTick] = useState(0);
    const errorSummary = useRef<HTMLDivElement>(null);
    const successRef = useRef<HTMLDivElement>(null);
    const pendingResetFocusRef = useRef(false);
    const addressTimerRef = useRef<number | null>(null);
    const emailTimerRef = useRef<number | null>(null);
    const [done, setDone] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        if (submitErrorTick > 0) errorSummary.current?.focus();
    }, [submitErrorTick]);

    useEffect(() => {
        if (done) successRef.current?.focus();
    }, [done]);

    useEffect(() => () => {
        if (addressTimerRef.current !== null) window.clearTimeout(addressTimerRef.current);
        if (emailTimerRef.current !== null) window.clearTimeout(emailTimerRef.current);
    }, []);

    // Deep-link prefill: /contact?topic=academic&ref=practicum-CISCO from the
    // practicum card's "Contact us" CTA selects the matching pill and seeds the message.

    // Copy states
    const [copiedAddress, setCopiedAddress] = useState(false);
    const [copiedEmail, setCopiedEmail] = useState(false);

    const fullAddress = pick(locale, settings?.contact?.address, settings?.contact?.address_id).trim() ||
        (isId
            ? "Gedung B, Ruang B-301, Departemen Teknik Elektro, FTEIC, Institut Teknologi Sepuluh Nopember (ITS), Keputih, Sukolilo, Surabaya 60111"
            : "Building B, Room B-301, Department of Electrical Engineering, FTEIC, Institut Teknologi Sepuluh Nopember (ITS), Keputih, Sukolilo, Surabaya 60111");
    const officialEmail = settings?.contact?.email || "telconnetlab@gmail.com";
    const instagram = parseInstagram(settings?.social?.instagram, "tnlab_its");
    const igUrl = instagram?.url ?? "https://www.instagram.com/tnlab_its/";
    const igHandle = instagram?.handle ?? "@tnlab_its";

    const clearFieldError = (field: string) => {
        setErrors((prev) => {
            if (!(field in prev)) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });
    };

    const handleCopyAddress = async () => {
        try {
            await navigator.clipboard.writeText(fullAddress);
            setCopiedAddress(true);
            toast.success(isId ? "Alamat berhasil disalin ke papan klip!" : "Address copied to clipboard!");
            if (addressTimerRef.current !== null) window.clearTimeout(addressTimerRef.current);
            addressTimerRef.current = window.setTimeout(() => {
                setCopiedAddress(false);
                addressTimerRef.current = null;
            }, 2000);
        } catch {
            toast.error(isId ? "Gagal menyalin alamat." : "Failed to copy address.");
        }
    };

    const handleCopyEmail = async () => {
        try {
            await navigator.clipboard.writeText(officialEmail);
            setCopiedEmail(true);
            toast.success(isId ? "Email berhasil disalin!" : "Email copied to clipboard!");
            if (emailTimerRef.current !== null) window.clearTimeout(emailTimerRef.current);
            emailTimerRef.current = window.setTimeout(() => {
                setCopiedEmail(false);
                emailTimerRef.current = null;
            }, 2000);
        } catch {
            toast.error(isId ? "Gagal menyalin email." : "Failed to copy email.");
        }
    };

    const handleSelectPill = (pill: typeof TOPIC_PILLS[number]) => {
        const text = isId ? pill.label_id : pill.label_en;
        setActivePill(pill.id);
        setSubject(text);
        clearFieldError("subject");
    };

    const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (submitting.current) return;
        setRequestError("");
        const next: Record<string, string> = {};

        if (!name.trim()) {
            next.name = isId ? "Nama lengkap wajib diisi." : "Full name is required.";
        }
        if (!email.trim()) {
            next.email = isId ? "Email wajib diisi." : "Email address is required.";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            next.email = isId ? "Format email tidak valid." : "Please enter a valid email address.";
        }
        if (!subject.trim()) {
            next.subject = isId ? "Subjek pesan wajib diisi." : "Subject is required.";
        }
        if (!message.trim()) {
            next.message = isId ? "Isi pesan wajib diisi." : "Message body is required.";
        }
        if (consent !== locale) {
            next.consent = isId
                ? "Persetujuan pemrosesan data (UU PDP No. 27/2022) wajib dicentang."
                : "You must consent to data processing under PDP Law No. 27/2022.";
        }

        setErrors(next);
        if (Object.keys(next).length > 0) {
            setSubmitErrorTick((n) => n + 1);
            return;
        }

        submitting.current = true;
        setSending(true);
        try {
            const payload = {
                name: name.trim(),
                email: email.trim(),
                subject: subject.trim(),
                message: message.trim(),
                company_website: companyWebsite.trim(),
                consent: consent === locale,
                consent_locale: locale,
                consent_notice_version: "contact-page-v1",
            };
            const res = await apiPost<ContactResponse>("/contact", payload);
            setDone(true);
            toast.success(res.message || (isId ? "Pesan Anda berhasil dikirim!" : "Your message has been sent!"));
        } catch (err) {
            const errorMsg =
                err instanceof ApiError && typeof (err.body as { detail?: string })?.detail === "string"
                    ? (err.body as { detail: string }).detail
                    : isId
                      ? "Gagal mengirim pesan. Silakan coba lagi."
                      : "Failed to send message. Please try again.";
            setRequestError(errorMsg);
            setSubmitErrorTick((n) => n + 1);
            toast.error(errorMsg);
        } finally {
            submitting.current = false;
            setSending(false);
        }
    };

    const handleResetForm = () => {
        setName("");
        setEmail("");
        setSubject("");
        setMessage("");
        setConsent(null);
        setCompanyWebsite("");
        setActivePill(null);
        setRequestError("");
        setErrors({});
        pendingResetFocusRef.current = true;
        setDone(false);
    };

    const activeErrors = Object.entries(errors).filter(([, msg]) => Boolean(msg));

    const renderHero = (props: Record<string, unknown>) => {
        const pageEyebrow = pickProp(locale, props, "eyebrow");
        const pageTitle = pickProp(locale, props, "title");
        const pageDescription = pickProp(locale, props, "description");
        return (
            <section className="signal-inner-hero" data-testid="block-inner-hero">
                <div className="tnl-container signal-scroll-fade py-3.5 lg:py-4">
                    <div className="tnl-eyebrow mb-1.5">
                        <span>{(typeof pageEyebrow === "string" && pageEyebrow.trim()) || "ROOM B-301 · SURABAYA"}</span>
                    </div>
                    <h1 className="tnl-hero-title font-bold" style={{ color: "var(--tnl-heading)" }} data-testid="inner-hero-title">
                        {(typeof pageTitle === "string" && pageTitle.trim()) || (isId ? "Hubungi Kami" : "Contact the Lab")}
                    </h1>
                    <p className="mt-1.5 max-w-2xl text-sm sm:text-base" style={{ color: "var(--tnl-body)" }} data-testid="inner-hero-description">
                        {(typeof pageDescription === "string" && pageDescription.trim()) || (isId
                            ? "Kolaborasi riset, pelatihan, praktikum, dan kunjungan Laboratorium TNL ITS."
                            : "Research collaboration, training, practicums, and laboratory visits at ITS.")}
                    </p>
                </div>
            </section>
        );
    };
    const directory = (
                    <div className="editorial-contact-directory">
                        {/* Card 1: Laboratory Address */}
                        <div className="signal-scroll-fade">
                        <div className="tnl-card tnl-scroll-reveal overflow-hidden flex flex-col" data-testid="contact-address-card">
                            <div className="tnl-card-header flex items-center justify-between">
                                <span className="text-xs font-mono font-bold uppercase tracking-widest text-[var(--tnl-tan-text)]">
                                    {isId ? "LOKASI" : "LOCATION"}
                                </span>
                                {mapLinks.coordinatesLabel && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--gsm-border-input)] bg-[var(--gsm-bg-surface)] px-2.5 py-0.5 text-xs font-mono text-[var(--tnl-emerald-text)]">
                                        <MapPin className="h-3 w-3" aria-hidden="true" />
                                        <span>{mapLinks.coordinatesLabel}</span>
                                    </span>
                                )}
                            </div>

                            <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                                <div>
                                    <h2 className="tnl-h3 font-bold tracking-tight text-[var(--foreground)]">
                                        {isId ? "Gedung B, Ruang B-301" : "Building B, Room B-301"}
                                    </h2>
                                    <address className="mt-1.5 text-sm leading-relaxed text-[var(--tnl-body)] not-italic" data-testid="contact-full-address">
                                        {fullAddress}
                                    </address>
                                </div>

                                <div className="pt-1">
                                    <button
                                        type="button"
                                        onClick={handleCopyAddress}
                                        className="tnl-btn tnl-btn-outline min-h-[40px] px-3.5 text-xs font-semibold"
                                        data-testid="copy-address-button"
                                    >
                                        {copiedAddress ? (
                                            <>
                                                <Check className="editorial-copy-icon h-3.5 w-3.5 text-[var(--tnl-emerald-text)]" aria-hidden="true" />
                                                <span className="text-[var(--tnl-emerald-text)]">
                                                    {isId ? "Alamat Tersalin!" : "Address Copied!"}
                                                </span>
                                            </>
                                        ) : (
                                            <>
                                                <Copy className="editorial-copy-icon h-3.5 w-3.5" aria-hidden="true" />
                                                <span>{isId ? "Salin Alamat" : "Copy Address"}</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>
                        </div>

                        {/* Card 2: Email & Official Channels */}
                        <div className="signal-scroll-fade">
                        <div className="tnl-card tnl-scroll-reveal overflow-hidden flex flex-col" data-testid="contact-channels-card">
                            <div className="tnl-card-header flex items-center justify-between">
                                <span className="text-xs font-mono font-bold uppercase tracking-widest text-[var(--tnl-tan-text)]">
                                    {isId ? "KANAL RESMI" : "CHANNELS"}
                                </span>
                            </div>

                            <div className="p-4 space-y-2.5">
                                <div className="tnl-inset-tile flex flex-wrap items-center justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                        <span className="block text-xs font-mono uppercase tracking-wider text-[var(--tnl-tan-text)]">
                                            Email
                                        </span>
                                        <a
                                            href={`mailto:${officialEmail}`}
                                            className="text-sm font-semibold hover:underline text-[var(--foreground)] truncate block"
                                            data-testid="official-email-link"
                                        >
                                            {officialEmail}
                                        </a>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleCopyEmail}
                                        aria-label={copiedEmail ? (isId ? "Email tersalin" : "Email copied") : (isId ? "Salin email" : "Copy email")}
                                        className="tnl-btn tnl-btn-outline min-h-[40px] px-3 text-xs font-semibold shrink-0"
                                        data-testid="copy-email-button"
                                    >
                                        {copiedEmail ? (
                                            <>
                                                <Check className="editorial-copy-icon h-3.5 w-3.5 text-[var(--tnl-emerald-text)]" aria-hidden="true" />
                                                <span className="text-[var(--tnl-emerald-text)]">{isId ? "Tersalin" : "Copied"}</span>
                                            </>
                                        ) : (
                                            <>
                                                <Copy className="editorial-copy-icon h-3.5 w-3.5" aria-hidden="true" />
                                                <span>{isId ? "Salin" : "Copy"}</span>
                                            </>
                                        )}
                                    </button>
                                </div>

                                <div className="tnl-inset-tile flex flex-wrap items-center justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                        <span className="block text-xs font-mono uppercase tracking-wider text-[var(--tnl-tan-text)]">
                                            Instagram
                                        </span>
                                        <span className="text-sm font-semibold text-[var(--foreground)] truncate block">
                                            {igHandle}
                                        </span>
                                    </div>
                                    <a
                                        href={igUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="tnl-btn tnl-btn-outline min-h-[40px] px-3 text-xs font-semibold shrink-0"
                                        data-testid="official-instagram-link"
                                    >
                                        <span>{isId ? "Buka" : "Open"}</span>
                                        <span className="sr-only"> Instagram {igHandle}</span>
                                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                                    </a>
                                </div>
                            </div>
                        </div>
                        </div>

                        {/* Card 3: Operational Hours & Quick Links — flex-1 to equalize column height */}
                        <div className="signal-scroll-fade flex flex-1 flex-col">
                        <div className="tnl-card tnl-scroll-reveal overflow-hidden flex flex-col flex-1 justify-between" data-testid="contact-hours-card">
                            <div>
                                <div className="tnl-card-header flex items-center justify-between">
                                    <span className="text-xs font-mono font-bold uppercase tracking-widest text-[var(--tnl-tan-text)]">
                                        {isId ? "JAM OPERASIONAL" : "OPERATING HOURS"}
                                    </span>
                                </div>

                                <div className="p-4">
                                    <div className="divide-y divide-[var(--tnl-border)] text-sm">
                                        <div className="py-2.5 first:pt-0 flex items-center justify-between gap-2">
                                            <span className="text-xs sm:text-sm font-medium text-[var(--tnl-body)]">
                                                {isId ? "Layanan B-301" : "Office"}
                                            </span>
                                            <span className="font-mono font-semibold text-xs sm:text-sm text-[var(--foreground)]">
                                                {isId ? "Senin – Jumat" : "Mon – Fri"} · 08:00 – 16:00 WIB
                                            </span>
                                        </div>
                                        <div className="py-2.5 last:pb-0 flex items-center justify-between gap-2">
                                            <span className="text-xs sm:text-sm font-medium text-[var(--tnl-body)]">
                                                {isId ? "Praktikum" : "Practicum"}
                                            </span>
                                            <span className="font-mono font-semibold text-xs sm:text-sm text-[var(--foreground)]">
                                                16:00 – 20:00 WIB
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="editorial-contact-shortcuts">
                                <span className="block text-xs font-mono font-bold uppercase tracking-wider text-[var(--tnl-tan-text)] mb-2.5">
                                    {isId ? "Akses Cepat" : "Quick Links"}
                                </span>
                                <div className="flex flex-wrap gap-2 text-xs">
                                    <Link
                                        to="/open-house"
                                        className="tnl-btn tnl-btn-outline min-h-[40px] px-3 text-xs font-semibold"
                                    >
                                        <span>Open House</span>
                                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                                    </Link>
                                    <Link
                                        to="/activity"
                                        className="tnl-btn tnl-btn-outline min-h-[40px] px-3 text-xs font-semibold"
                                    >
                                        <span>{isId ? "Kegiatan & Riset" : "Activities & Research"}</span>
                                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                                    </Link>
                                    <Link
                                        to="/verify"
                                        className="tnl-btn tnl-btn-outline min-h-[40px] px-3 text-xs font-semibold"
                                    >
                                        <span>{isId ? "Verifikasi Sertifikat" : "Verify Certificate"}</span>
                                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                                    </Link>
                                </div>
                            </div>
                        </div>
                        </div>
                    </div>
    );
    const compose = (
                    <div className="editorial-contact-compose signal-scroll-fade">
                        <div className="tnl-card tnl-scroll-reveal overflow-hidden flex flex-col h-full" data-testid="contact-form-container">
                            {/* Header Strip */}
                            <div className="tnl-card-header">
                                <div className="inline-flex items-center gap-2 text-xs font-mono font-bold tracking-wider text-[var(--tnl-emerald-text)] uppercase">
                                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{isId ? "PESAN LANGSUNG" : "DIRECT INQUIRY"}</span>
                                </div>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--foreground)] mt-1">
                                    {isId ? "Kirim Pesan" : "Send a Message"}
                                </h2>
                            </div>

                            <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
                                <div>
                                    {/* Quick Topic Pills */}
                                    <div className="pb-2.5 border-b border-[var(--tnl-border)] mb-2.5">
                                        <span id="contact-topic-label" className="block text-xs font-mono font-semibold text-[var(--tnl-tan-text)] uppercase tracking-wider mb-1.5">
                                            {isId ? "Topik" : "Topic"}
                                        </span>
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="group" aria-labelledby="contact-topic-label">
                                            {TOPIC_PILLS.map((pill) => {
                                                const displayLabel = isId ? pill.short_id : pill.short_en;
                                                const fullLabel = isId ? pill.label_id : pill.label_en;
                                                const isSelected = activePill === pill.id;
                                                return (
                                                    <button
                                                        key={pill.id}
                                                        type="button"
                                                        onClick={() => handleSelectPill(pill)}
                                                        aria-pressed={isSelected}
                                                        aria-label={fullLabel}
                                                        data-motion-pill={!reducedMotion ? "true" : undefined}
                                                        className={`relative overflow-hidden inline-flex min-h-[44px] w-full items-center justify-center rounded-full px-2.5 py-1 text-center text-xs whitespace-nowrap transition-all ${
                                                            isSelected
                                                                ? "bg-[var(--gsm-primary)] text-white border border-[var(--gsm-primary)] dark:bg-[var(--gsm-accent)] dark:text-[var(--gsm-accent-ink)] dark:border-[var(--gsm-accent)] font-semibold"
                                                                : "border border-[var(--gsm-border-input)] bg-[var(--gsm-bg-surface)] dark:bg-[var(--gsm-bg-recessed)] text-[var(--foreground)] hover:border-[var(--gsm-primary)] dark:hover:border-[var(--gsm-accent)] font-medium"
                                                        }`}
                                                        data-testid={`topic-pill-${pill.id}`}
                                                    >
                                                        {!reducedMotion && isSelected ? (
                                                            <m.span
                                                                layoutId="contact-topic-active-pill"
                                                                className="editorial-topic-pill-bg"
                                                                aria-hidden="true"
                                                                transition={SPRING_MICRO}
                                                            />
                                                        ) : null}
                                                        <span className="relative z-10 min-w-0">{displayLabel}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <AnimatePresence mode="wait" initial={false}>
                                    {done ? (
                                        <m.div
                                            ref={successRef}
                                            tabIndex={-1}
                                            key="contact-success"
                                            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
                                            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                                            className="rounded-2xl border border-[var(--gsm-emerald)] bg-[var(--gsm-bg-elevated)] p-8 text-center space-y-4 my-auto"
                                            data-testid="contact-form-success"
                                            role="status"
                                        >
                                            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--gsm-bg-recessed)] text-[var(--tnl-emerald-text)]">
                                                <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
                                            </div>
                                            <div>
                                                <h3 className="tnl-h3 font-bold text-[var(--foreground)]">
                                                    {isId ? "Pesan Berhasil Terkirim!" : "Message Successfully Sent!"}
                                                </h3>
                                                <p className="mt-2 text-sm leading-relaxed text-[var(--tnl-body)] max-w-md mx-auto">
                                                    {isId
                                                        ? "Terima kasih telah menghubungi Laboratorium TNL ITS. Tim kami akan meninjau pesan Anda dan membalasnya ke alamat email yang Anda cantumkan."
                                                        : "Thank you for contacting the TNL Laboratory at ITS. Our administrative desk will review your inquiry and follow up at your provided email address."}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={handleResetForm}
                                                className="tnl-btn tnl-btn-primary px-5 text-xs font-bold"
                                                data-testid="send-another-message-button"
                                            >
                                                <span>{isId ? "Kirim Pesan Lain" : "Send Another Message"}</span>
                                            </button>
                                        </m.div>
                                    ) : (
                                        <m.form
                                            key="contact-form"
                                            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
                                            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                                            onSubmit={onSubmit}
                                            className="space-y-2.5"
                                            noValidate
                                            data-testid="contact-form"
                                        >
                                            {activeErrors.length || requestError ? <div ref={errorSummary} tabIndex={-1} role="alert" className="public-form-error" data-testid="contact-error-summary">
                                                <p>{requestError || (isId ? "Periksa kolom berikut sebelum mengirim." : "Check these fields before sending.")}</p>
                                                {activeErrors.length ? <ul>{activeErrors.map(([key, error]) => <li key={key}><a href={`#contact-${key === "consent" ? "pdp-consent" : key}`} onClick={(event) => { event.preventDefault(); document.getElementById(`contact-${key === "consent" ? "pdp-consent" : key}`)?.focus(); }}>{error}</a></li>)}</ul> : null}
                                            </div> : null}
                                            {/* Honeypot */}
                                            <div className="hidden" aria-hidden="true">
                                                <label htmlFor="company_website">Company website</label>
                                                <input
                                                    id="company_website"
                                                    name="company_website"
                                                    type="text"
                                                    tabIndex={-1}
                                                    autoComplete="off"
                                                    value={companyWebsite}
                                                    onChange={(e) => setCompanyWebsite(e.target.value)}
                                                />
                                            </div>

                                            {/* Keep identity fields readable within the available form width. */}
                                            <div className="editorial-contact-identity-fields">
                                                <div>
                                                    <label htmlFor="contact-name" className="mb-1.5 block text-xs font-semibold tracking-wide text-[var(--foreground)]">
                                                        {isId ? "Nama" : "Name"}{" "}
                                                        <span className="text-[var(--gsm-accent)]" aria-hidden="true">*</span>
                                                    </label>
                                                    <input
                                                        ref={(el) => {
                                                            if (el && pendingResetFocusRef.current) {
                                                                pendingResetFocusRef.current = false;
                                                                el.focus();
                                                            }
                                                        }}
                                                        id="contact-name"
                                                        name="name"
                                                        type="text"
                                                        autoComplete="name"
                                                        maxLength={200}
                                                        value={name}
                                                        onChange={(e) => {
                                                            setName(e.target.value);
                                                            clearFieldError("name");
                                                        }}
                                                        placeholder={isId ? "Budi Prasetyo" : "Jane Doe"}
                                                        className="tnl-input min-h-[44px]"
                                                        required
                                                        data-testid="contact-name-input"
                                                        aria-invalid={!!errors.name}
                                                        aria-describedby={errors.name ? "contact-name-error" : undefined}
                                                    />
                                                    {errors.name ? (
                                                        <p id="contact-name-error" className="mt-1 text-xs font-medium text-[var(--tnl-danger)]" data-testid="contact-name-error">
                                                            {errors.name}
                                                        </p>
                                                    ) : null}
                                                </div>

                                                <div>
                                                    <label htmlFor="contact-email" className="mb-1.5 block text-xs font-semibold tracking-wide text-[var(--foreground)]">
                                                        Email{" "}
                                                        <span className="text-[var(--gsm-accent)]" aria-hidden="true">*</span>
                                                    </label>
                                                    <input
                                                        id="contact-email"
                                                        name="email"
                                                        type="email"
                                                        autoComplete="email"
                                                        maxLength={254}
                                                        value={email}
                                                        onChange={(e) => {
                                                            setEmail(e.target.value);
                                                            clearFieldError("email");
                                                        }}
                                                        placeholder="email@example.com"
                                                        className="tnl-input min-h-[44px]"
                                                        required
                                                        data-testid="contact-email-input"
                                                        aria-invalid={!!errors.email}
                                                        aria-describedby={errors.email ? "contact-email-error" : undefined}
                                                    />
                                                    {errors.email ? (
                                                        <p id="contact-email-error" className="mt-1 text-xs font-medium text-[var(--tnl-danger)]" data-testid="contact-email-error">
                                                            {errors.email}
                                                        </p>
                                                    ) : null}
                                                </div>
                                            </div>

                                            {/* Subject */}
                                            <div>
                                                <label htmlFor="contact-subject" className="mb-1.5 block text-xs font-semibold tracking-wide text-[var(--foreground)]">
                                                    {isId ? "Subjek" : "Subject"}{" "}
                                                    <span className="text-[var(--gsm-accent)]" aria-hidden="true">*</span>
                                                </label>
                                                <input
                                                    id="contact-subject"
                                                    name="subject"
                                                    type="text"
                                                    maxLength={200}
                                                    value={subject}
                                                    onChange={(e) => {
                                                        const nextSubject = e.target.value;
                                                        setSubject(nextSubject);
                                                        const matchedPill = TOPIC_PILLS.find(
                                                            (pill) => (isId ? pill.label_id : pill.label_en) === nextSubject.trim()
                                                        );
                                                        setActivePill(matchedPill?.id ?? null);
                                                        clearFieldError("subject");
                                                    }}
                                                    placeholder={isId ? "Perihal pesan..." : "Subject..."}
                                                    className="tnl-input min-h-[44px]"
                                                    required
                                                    data-testid="contact-subject-input"
                                                    aria-invalid={!!errors.subject}
                                                    aria-describedby={errors.subject ? "contact-subject-error" : undefined}
                                                />
                                                {errors.subject ? (
                                                    <p id="contact-subject-error" className="mt-1 text-xs font-medium text-[var(--tnl-danger)]" data-testid="contact-subject-error">
                                                        {errors.subject}
                                                    </p>
                                                ) : null}
                                            </div>

                                            {/* Message */}
                                            <div>
                                                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                                    <label htmlFor="contact-message" className="block text-xs font-semibold tracking-wide text-[var(--foreground)]">
                                                        {isId ? "Pesan" : "Message"}{" "}
                                                        <span className="text-[var(--gsm-accent)]" aria-hidden="true">*</span>
                                                    </label>
                                                    {message.length > 0 ? (
                                                        <span className="text-xs font-mono text-[var(--tnl-tan-text)]">
                                                            {message.length} / 5000 {isId ? "karakter" : "chars"}
                                                        </span>
                                                    ) : null}
                                                </div>
                                                <textarea
                                                    id="contact-message"
                                                    name="message"
                                                    rows={2}
                                                    maxLength={5000}
                                                    value={message}
                                                    onChange={(e) => {
                                                        setMessage(e.target.value);
                                                        clearFieldError("message");
                                                    }}
                                                    placeholder={
                                                        isId
                                                            ? "Tulis pesan Anda..."
                                                            : "Write your message..."
                                                    }
                                                    className="tnl-input"
                                                    required
                                                    data-testid="contact-message-input"
                                                    aria-invalid={!!errors.message}
                                                    aria-describedby={errors.message ? "contact-message-error" : undefined}
                                                />
                                                {errors.message ? (
                                                    <p id="contact-message-error" className="mt-1 text-xs font-medium text-[var(--tnl-danger)]" data-testid="contact-message-error">
                                                        {errors.message}
                                                    </p>
                                                ) : null}
                                            </div>

                                            {/* UU PDP Consent Checkbox */}
                                            <div className="rounded-[var(--tnl-radius-card)] border border-[var(--gsm-border-input)] bg-[var(--gsm-bg-surface)] dark:bg-[var(--gsm-bg-recessed)] p-4">
                                                <div className="flex items-start gap-3">
                                                    <input
                                                        id="contact-pdp-consent"
                                                        type="checkbox"
                                                        name="consent"
                                                        required
                                                        checked={consent === locale}
                                                        onChange={(e) => {
                                                            setConsent(e.target.checked ? locale : null);
                                                            clearFieldError("consent");
                                                        }}
                                                        className="mt-1 h-4 w-4 shrink-0 rounded border-[var(--gsm-border-hairline)] text-[var(--gsm-primary)] dark:text-[var(--gsm-accent)] focus:ring-[var(--gsm-primary)]"
                                                        data-testid="contact-pdp-consent-checkbox"
                                                        aria-invalid={!!errors.consent}
                                                        aria-describedby={errors.consent ? "contact-consent-error" : undefined}
                                                    />
                                                    <label htmlFor="contact-pdp-consent" className="min-w-0 flex-1 break-words text-xs leading-relaxed text-[var(--tnl-body)]">
                                                        {isId ? (
                                                             <>
                                                                Saya menyetujui pemrosesan data pribadi ini untuk keperluan korespondensi sesuai{" "}
                                                                <strong>UU PDP No. 27/2022</strong> dan{" "}
                                                                <Link to="/privacy" className="text-[var(--gsm-primary)] dark:text-[var(--gsm-accent)] underline font-semibold hover:opacity-80">
                                                                    Kebijakan Privasi
                                                                </Link>{" "}
                                                                Lab TNL ITS.
                                                            </>
                                                        ) : (
                                                            <>
                                                                I consent to the processing of my personal data for correspondence under{" "}
                                                                <strong>Indonesian PDP Law No. 27/2022</strong> and the Lab TNL ITS{" "}
                                                                <Link to="/privacy" className="text-[var(--gsm-primary)] dark:text-[var(--gsm-accent)] underline font-semibold hover:opacity-80">
                                                                    Privacy Policy
                                                                </Link>
                                                                .
                                                            </>
                                                        )}
                                                    </label>
                                                </div>
                                                {errors.consent ? (
                                                    <p id="contact-consent-error" className="mt-2 text-xs font-medium text-[var(--tnl-danger)] pl-7" data-testid="contact-consent-error">
                                                        {errors.consent}
                                                    </p>
                                                ) : null}
                                            </div>

                                            {/* Submit Button */}
                                            <button
                                                type="submit"
                                                disabled={sending}
                                                className="tnl-btn tnl-btn-primary w-full text-sm font-semibold"
                                                data-testid="contact-submit-button"
                                            >
                                                {sending ? (
                                                    <>
                                                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
                                                        <span>{isId ? "Mengirim..." : "Sending..."}</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <span>{isId ? "Kirim Pesan" : "Send Message"}</span>
                                                        <Send className="h-4 w-4" aria-hidden="true" />
                                                    </>
                                                )}
                                            </button>
                                        </m.form>
                                    )}
                                    </AnimatePresence>
                                </div>
                            </div>
                        </div>
                    </div>
    );
    const renderMap = (props: Record<string, unknown>) => {
        const mapLabel = pickProp(locale, props, "label");
        return (
                <section className="tnl-container tnl-section signal-scroll-fade" data-testid="contact-map-section">
                    <div className="tnl-card tnl-scroll-reveal overflow-hidden p-0">
                        {/* Map Header */}
                        <div className="tnl-card-header flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                                <span className="text-xs font-mono font-bold uppercase tracking-widest text-[var(--tnl-emerald-text)]">
                                    {isId ? "PETA LOKASI" : "LOCATION MAP"}
                                </span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--foreground)] mt-0.5">
                                    {isId ? "Ruang B-301" : "Room B-301"}
                                </h2>
                                <p className="text-xs text-[var(--tnl-body)] mt-0.5">
                                    {mapLabel || (isId ? "Gedung B Lt. 3, Teknik Elektro FTEIC ITS" : "3rd Floor, Building B, Electrical Engineering FTEIC ITS")}
                                </p>
                            </div>

                            {/* Direct Action Buttons */}
                            <div className="flex flex-wrap items-center gap-2.5">
                                <a
                                    href={mapLinks.openUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="tnl-btn tnl-btn-outline px-3.5 text-xs font-semibold"
                                    data-testid="map-open-google-maps"
                                >
                                    <span>Google Maps</span>
                                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                                </a>
                                <a
                                    href={mapLinks.directionsUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="tnl-btn tnl-btn-primary px-4 text-xs font-semibold"
                                    data-testid="map-get-directions"
                                >
                                    <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{isId ? "Petunjuk Arah" : "Directions"}</span>
                                </a>
                            </div>
                        </div>

                        {/* Interactive Google Maps Frame */}
                        <div className="p-3 sm:p-4 bg-[var(--tnl-surface)] dark:bg-[var(--gsm-bg-recessed)]">
                            <div className="relative w-full rounded-[var(--tnl-radius-card)] overflow-hidden border border-[var(--gsm-border-input)]">
                                <iframe
                                    src={mapLinks.embedUrl}
                                    title={isId ? "Lokasi Laboratorium Jaringan Telekomunikasi ITS - Gedung B Ruang B-301" : "ITS Telecommunication Network Laboratory Location - Building B, Room B-301"}
                                    className="w-full h-[380px] md:h-[460px] border-0 dark:brightness-90 dark:contrast-105 transition-all duration-300 block"
                                    loading="lazy"
                                    allowFullScreen
                                    referrerPolicy="no-referrer-when-downgrade"
                                    data-testid="google-maps-iframe"
                                />

                                {/* Floating Non-Blocking Info Badge */}
                                <div className="pointer-events-none absolute bottom-4 left-4 z-10 hidden sm:flex items-center gap-2.5 rounded-xl border border-white/15 bg-[var(--gsm-obsidian)]/92 text-white px-3.5 py-2 text-xs font-medium shadow-lg backdrop-blur-md">
                                    <span className="flex h-2 w-2 rounded-full bg-[var(--gsm-emerald)]" />
                                    <span>{isId ? "Ruang B-301 · Lantai 3 Gedung B, Teknik Elektro ITS" : "Room B-301 · 3rd Floor Building B, Electrical Engineering ITS"}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
        );
    };

    // Only a missing CMS record uses the default composition. An authored empty
    // page or a removed/hidden marker must never recreate a contact form.
    const authored: Block[] = blocks ?? [
        { id: "contact-intro", type: "inner_hero", props: {}, hidden: false },
        { id: "contact-directory", type: "contact_panel", props: {}, hidden: false },
        { id: "contact-compose", type: "contact_form", props: {}, hidden: false },
        { id: "contact-map", type: "map", props: {}, hidden: false },
    ];
    const seen = new Set<string>();
    const visible = visibleCmsBlocks(authored).filter(block => {
        if (!["contact_panel", "contact_form", "map"].includes(block.type)) return true;
        if (seen.has(block.type)) return false;
        seen.add(block.type);
        return true;
    });
    const rendered = [];
    for (let i = 0; i < visible.length; i++) {
        const block = visible[i];
        const props = block.props && typeof block.props === "object" && !Array.isArray(block.props) ? block.props : {};
        if (block.type === "inner_hero") rendered.push(<Fragment key={block.id}>{renderHero(props)}</Fragment>);
        else if (block.type === "map") rendered.push(<Fragment key={block.id}>{renderMap(props)}</Fragment>);
        else if (block.type === "contact_panel" || block.type === "contact_form") {
            const next = visible[i + 1];
            const paired = next && ["contact_panel", "contact_form"].includes(next.type) && next.type !== block.type;
            rendered.push(<section key={block.id} className="tnl-container py-4 lg:py-5">
                <div className={paired ? "editorial-contact-layout" : ""}>
                    {block.type === "contact_panel" ? directory : compose}
                    {paired ? next.type === "contact_panel" ? directory : compose : null}
                </div>
            </section>);
            if (paired) i++;
        } else rendered.push(<BlockRenderer key={block.id} blocks={[block]} />);
    }
    return <div data-testid="contact-page" className="editorial-content editorial-contact min-h-svh">{rendered}</div>;
}

export default function ContactPage() {
    const query = usePage("contact");
    const { locale, t } = useLocale();
    if (query.isLoading && !query.data) return <div className="tnl-container tnl-section"><Spinner label={t("loading")} /></div>;
    const unavailable = query.isError && !query.data && !(query.error instanceof ApiError && query.error.status === 404);
    return <>
        {query.isError ? <div className="tnl-container pt-4"><PublicRequestError locale={locale} onRetry={() => void query.refetch()} retrying={query.isFetching} stale={Boolean(query.data)} testId="contact-cms-error" /></div> : null}
        {!unavailable ? <ContactContent blocks={query.data?.blocks} /> : null}
    </>;
}
