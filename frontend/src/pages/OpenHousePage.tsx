import "./utility-editorial.css";
import { Link } from "react-router-dom";
import { MapPin, Users, Instagram, CheckCircle2, ArrowRight, Calendar, XCircle } from "lucide-react";
import { useEvent, useSubmitRegistration } from "@/lib/api/hooks";
import { useLocale, pick } from "@/lib/i18n/i18n";
import { FadeCarousel } from "@/components/site/MediaCarousel";
import { TnlLogo } from "@/components/site/TnlLogo";
import { RegistrationForm, getRegistrationState } from "@/components/site/RegistrationForm";
import { Spinner } from "@/components/site/Primitives";
import { instagramUrl } from "@/lib/utils/instagram";

const OPEN_HOUSE_SLUG = "open-house-tnl";
const FALLBACK_GALLERY = [
    "/api/media-files/illustrative/hero-network-rack.jpg",
    "/api/media-files/illustrative/fiber-patch-panel.jpg",
    "/api/media-files/illustrative/switch-ports.jpg",
    "/api/media-files/illustrative/sdr-spectrum-lab.jpg",
];
const IG_HANDLE = "tnlab_its";

export default function OpenHousePage() {
    const { locale } = useLocale();
    const { data: event, isLoading } = useEvent(OPEN_HOUSE_SLUG);
    const submitRegistration = useSubmitRegistration(event?.id ?? OPEN_HOUSE_SLUG);

    const { full, closed: isClosed, waitlist } = event ? getRegistrationState(event) : { full: false, closed: false, waitlist: false };
    const capacity = event?.capacity;
    const spotsLeft = typeof event?.seats_left === "number"
        ? event.seats_left
        : capacity != null && event?.registered_count != null
            ? Math.max(0, capacity - event.registered_count)
            : null;

    const title = event ? pick(locale, event.title, event.title_id) : "Open House Laboratorium TNL";
    const description = event
        ? pick(locale, event.description, event.description_id)
        : locale === "id"
            ? "Kunjungi dan kenali lebih dekat fasilitas riset, testbed 5G & serat optik, serta temui langsung dosen dan asisten Laboratorium Jaringan Telekomunikasi."
            : "Visit the research facilities, 5G and fiber testbeds, and meet the lecturers and assistants of the Telecommunication Network Laboratory.";

    const location = event ? pick(locale, event.location ?? "", event.location_id) : "";
    const dateLabel = event?.start_date
        ? new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-GB", { dateStyle: "full" }).format(new Date(event.start_date))
        : "";

    const galleryImages = event?.gallery_images?.length ? event.gallery_images : FALLBACK_GALLERY;
    const chip = "inline-flex items-center gap-2 rounded-lg bg-[var(--tnl-surface)] px-3 py-1.5 border border-[var(--tnl-border)] text-xs";

    return (
        <div className="utility-editorial open-house-editorial">
            <section className="utility-masthead">
                <div className="tnl-container relative z-10">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
                        <div className="lg:col-span-7 space-y-6">
                            <div className="flex flex-wrap items-center gap-3">
                                <TnlLogo variant="auto" className="h-9 w-9" />
                                <div className="utility-kicker">
                                    <span>OPEN HOUSE / TNL - ITS</span>
                                </div>
                            </div>

                            <h1 className="utility-title">{title}</h1>

                            <p className="text-base sm:text-lg text-[var(--tnl-body)] leading-relaxed max-w-2xl">{description}</p>

                            <div className="open-house-facts flex flex-wrap items-center gap-2.5">
                                {location ? (
                                    <span className={chip}>
                                        <MapPin className="h-4 w-4 text-[var(--tnl-body)]" />
                                        <span>{location}</span>
                                    </span>
                                ) : null}
                                {dateLabel ? (
                                    <span className={chip}>
                                        <Calendar className="h-4 w-4 text-[var(--tnl-body)]" />
                                        <span>{dateLabel}</span>
                                    </span>
                                ) : null}
                                <span className={chip}>
                                    <Users className="h-4 w-4 text-[var(--tnl-body)]" />
                                    <span>{locale === "id" ? "Terbuka Mahasiswa Baru & Aktif" : "Open to new & current students"}</span>
                                </span>
                                {event ? (
                                    isClosed ? (
                                        <span className="inline-flex items-center gap-2 rounded-lg bg-[var(--tnl-danger)]/10 text-[var(--tnl-danger)] px-3 py-1.5 border border-[var(--tnl-danger-border)] font-semibold text-xs" data-testid="open-house-status-closed">
                                            <XCircle className="h-4 w-4" />
                                            <span>
                                                {full
                                                    ? (locale === "id" ? "KUOTA PENUH" : "QUOTA FULL")
                                                    : (locale === "id" ? "PENDAFTARAN DITUTUP" : "REGISTRATION CLOSED")}
                                            </span>
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-2 rounded-lg bg-[var(--gsm-bg-elevated)] text-[var(--tnl-emerald-text)] px-3 py-1.5 border border-[var(--tnl-emerald-text)]/40 font-semibold text-xs tabular-nums" data-testid="open-house-status-open">
                                            <CheckCircle2 className="h-4 w-4" />
                                            <span>
                                                {waitlist
                                                    ? (locale === "id" ? "Kuota penuh - Daftar Tunggu Dibuka" : "Quota full - Waitlist open")
                                                    : spotsLeft != null
                                                        ? (locale === "id" ? `Pendaftaran Terbuka - Sisa ${spotsLeft} Kursi` : `Registration Open - ${spotsLeft} Spots Left`)
                                                        : (locale === "id" ? "Pendaftaran Terbuka" : "Registration Open")}
                                            </span>
                                        </span>
                                    )
                                ) : null}
                            </div>

                            {capacity != null ? (
                                <p className="text-xs text-[var(--tnl-body)] italic">
                                    {locale === "id"
                                        ? `Ditutup otomatis saat kuota ${capacity} peserta terpenuhi.`
                                        : `Automatically closes once all ${capacity} spots are filled.`}
                                </p>
                            ) : null}

                            <div className="pt-2">
                                {isClosed ? (
                                    <button type="button" disabled className="utility-button opacity-75" data-testid="open-house-closed-cta">
                                        <span>{locale === "id" ? "Pendaftaran Telah Ditutup" : "Registration Closed"}</span>
                                    </button>
                                ) : (
                                    <a href="#form-section" className="utility-button utility-button-primary">
                                        <span>{waitlist
                                            ? (locale === "id" ? "Daftar ke Daftar Tunggu" : "Join the Waitlist")
                                            : (locale === "id" ? "Isi Formulir Pendaftaran" : "Fill in the Registration Form")}</span>
                                        <ArrowRight className="h-4 w-4" />
                                    </a>
                                )}
                            </div>
                        </div>

                        <div className="lg:col-span-5">
                            <div className="open-house-figure">
                                <FadeCarousel images={galleryImages} aspectRatio="aspect-[4/3]" className="open-house-media" />
                                <div className="mt-2 text-center text-xs text-[var(--tnl-body)] font-medium">
                                    {locale === "id" ? "Suasana Fasilitas & Testbed Laboratorium" : "Laboratory Facilities & Testbeds"}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <section id="form-section" aria-label={locale === "id" ? "Formulir Pendaftaran Peserta" : "Participant Registration Form"} className="utility-section">
                <div className="tnl-container open-house-registration">
                    {event ? (
                        <div className="open-house-form tnl-card p-0">
                            <h2 className="sr-only">{locale === "id" ? "Formulir Pendaftaran Peserta" : "Participant Registration Form"}</h2>
                            <RegistrationForm event={event} testIdPrefix="open-house-wa-group" submitRegistration={submitRegistration} />
                            {isClosed ? (
                                <div className="flex flex-wrap items-center justify-center gap-3 px-7 pb-8">
                                    <a
                                        href={instagramUrl(IG_HANDLE)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="utility-button utility-button-primary"
                                    >
                                        <Instagram className="h-4 w-4 mr-1.5" />
                                        <span>{locale === "id" ? `Ikuti Instagram @${IG_HANDLE}` : `Follow @${IG_HANDLE} on Instagram`}</span>
                                    </a>
                                    <Link to="/contact" className="utility-button">
                                        <span>{locale === "id" ? "Hubungi Panitia Lab" : "Contact Lab Team"}</span>
                                    </Link>
                                    <Link to="/activity" className="utility-button">
                                        <span>{locale === "id" ? "Jelajahi Kegiatan Lain" : "Explore Other Activities"}</span>
                                    </Link>
                                </div>
                            ) : null}
                        </div>
                    ) : isLoading ? (
                        <Spinner />
                    ) : (
                        <p role="status" className="py-8 text-center text-sm text-[var(--tnl-body)]">
                            {locale === "id" ? "Formulir pendaftaran belum tersedia." : "The registration form is not available yet."}
                        </p>
                    )}
                </div>
            </section>
        </div>
    );
}
