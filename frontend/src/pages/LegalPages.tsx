import { useState, useEffect, useMemo, useRef } from "react";
import "./utility-editorial.css";
import { Link, useSearchParams } from "react-router-dom";
import { ArchivedConsentPolicy } from "./ArchivedConsentPolicy";
import {
    ArrowUpRight,
    CheckCircle2,
    Clock,
    FileText,
    Mail,
    Printer,
    Scale,
    ShieldCheck,
    Sparkles,
} from "lucide-react";
import { useLocale } from "@/lib/i18n/i18n";
import { usePage } from "@/lib/api/hooks";
import { BlockRenderer } from "@/components/site/Blocks";
import { legalCmsContent } from "@/lib/content/legal-policy";

export const POLICY_VERSION = "2026.3";
export const EFFECTIVE_DATE = "19 Desember 2026";
export const EFFECTIVE_DATE_EN = "December 19, 2026";
const POLICY_CONTACT_EMAIL = "telconnetlab@gmail.com";

interface LegalSection {
    id: string;
    title_id: string;
    title_en: string;
}

/** Tracks the active legal section via IntersectionObserver + bottom-of-page fallback and hash sync. */
function useLegalSectionSpy(sections: LegalSection[]) {
    const [activeSection, setActiveSection] = useState<string>(() => {
        if (typeof window !== "undefined") {
            const hashId = window.location.hash.replace(/^#/, "");
            if (hashId && sections.some((s) => s.id === hashId)) return hashId;
        }
        return "sec-1";
    });
    const manualLockUntilRef = useRef<number>(0);

    const scrollToSection = (id: string) => {
        setActiveSection(id);
        manualLockUntilRef.current = Date.now() + 700;
        const el = document.getElementById(id);
        if (el) {
            const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
            try {
                el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
            } catch { /* ignore scrollIntoView error in minimal test DOMs */ }
            try {
                el.focus({ preventScroll: true });
            } catch { /* ignore focus error on synthetic elements */ }
        }
    };

    useEffect(() => {
        if (typeof window === "undefined" || sections.length === 0) return;

        const sectionEls = sections
            .map((sec) => document.getElementById(sec.id))
            .filter((el): el is HTMLElement => Boolean(el));

        let observer: IntersectionObserver | undefined;
        if (typeof IntersectionObserver !== "undefined" && sectionEls.length > 0) {
            const visibleIds = new Set<string>();
            observer = new IntersectionObserver(
                (entries) => {
                    if (Date.now() < manualLockUntilRef.current) return;
                    for (const entry of entries) {
                        if (entry.isIntersecting) visibleIds.add(entry.target.id);
                        else visibleIds.delete(entry.target.id);
                    }
                    const active = sections.find((sec) => visibleIds.has(sec.id));
                    if (active) setActiveSection(active.id);
                },
                { rootMargin: "-14% 0px -70% 0px", threshold: [0, 0.25] },
            );
            for (const el of sectionEls) observer.observe(el);
        }

        const handleScrollFallback = () => {
            if (Date.now() < manualLockUntilRef.current) return;
            const docEl = document.documentElement;
            if (window.innerHeight + window.scrollY >= docEl.scrollHeight - 16) {
                setActiveSection(sections[sections.length - 1].id);
                return;
            }
            if (observer) return;
            const scrollPos = window.scrollY + 200;
            for (let i = sections.length - 1; i >= 0; i--) {
                const el = document.getElementById(sections[i].id);
                if (el && el.offsetTop <= scrollPos) {
                    setActiveSection(sections[i].id);
                    break;
                }
            }
        };

        window.addEventListener("scroll", handleScrollFallback, { passive: true });
        return () => {
            observer?.disconnect();
            window.removeEventListener("scroll", handleScrollFallback);
        };
    }, [sections]);

    return { activeSection, scrollToSection };
}

function LegalTocNav({
    sections,
    activeSection,
    isId,
    ariaLabel,
    onSelect,
}: {
    sections: LegalSection[];
    activeSection: string;
    isId: boolean;
    ariaLabel: string;
    onSelect: (id: string) => void;
}) {
    const [open, setOpen] = useState(() =>
        typeof window === "undefined" || typeof window.matchMedia !== "function"
            ? true
            : window.matchMedia("(min-width: 1024px)").matches,
    );
    return (
        <details open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
            <summary className="legal-toc-summary text-xs font-mono font-bold uppercase tracking-widest text-[var(--tnl-tan-text)]">
                <span>{isId ? "DAFTAR ISI" : "TABLE OF CONTENTS"}</span>
                <span aria-hidden="true" className="lg:hidden">{open ? "−" : "+"}</span>
            </summary>
            <nav className="mt-2 space-y-1 text-xs" aria-label={ariaLabel}>
                {sections.map((sec) => (
                    <button
                        key={sec.id}
                        type="button"
                        onClick={() => onSelect(sec.id)}
                        className={`w-full text-left py-1.5 px-2.5 rounded-lg transition-colors flex items-center justify-between ${
                            activeSection === sec.id
                                ? "text-[var(--tnl-heading)] font-bold"
                                : "text-[var(--tnl-body)] hover:bg-[var(--gsm-bg-elevated)] hover:text-[var(--tnl-heading)]"
                        }`}
                        aria-current={activeSection === sec.id ? "location" : undefined}
                        data-testid={`toc-link-${sec.id}`}
                    >
                        <span className="truncate">{isId ? sec.title_id : sec.title_en}</span>
                    </button>
                ))}
            </nav>
        </details>
    );
}

export function PrivacyPage() {
    const [params] = useSearchParams();
    const revision = params.get("revision");
    return revision ? <ArchivedConsentPolicy revision={revision} /> : <CurrentPrivacyPage />;
}

function CurrentPrivacyPage() {
    const { locale } = useLocale();
    const { data: cmsPage } = usePage("privacy");
    const cmsContent = legalCmsContent(cmsPage, locale);
    const isId = locale === "id";
    const contactEmail = POLICY_CONTACT_EMAIL;

    const sections = useMemo<LegalSection[]>(() => [
        { id: "sec-1", title_id: "1. Identitas Pengendali Data", title_en: "1. Data Controller Identity" },
        { id: "sec-2", title_id: "2. Ruang Lingkup & Jenis Data", title_en: "2. Scope & Categories of Data" },
        { id: "sec-3", title_id: "3. Dasar Pemrosesan & Tujuan", title_en: "3. Legal Basis & Purposes" },
        { id: "sec-4", title_id: "4. Penyimpanan Browser & Cookie", title_en: "4. Browser Storage & Cookies" },
        { id: "sec-5", title_id: "5. Layanan Eksternal & Pengelolaan Data Internal", title_en: "5. External Services & Internal Data Management" },
        { id: "sec-6", title_id: "6. Keamanan & Perlindungan Teknis", title_en: "6. Security & Technical Safeguards" },
        { id: "sec-7", title_id: "7. Masa Retensi & Cadangan", title_en: "7. Retention Period & Backups" },
        { id: "sec-8", title_id: "8. Hak Subjek Data & SLA 3×24 Jam", title_en: "8. Data Subject Rights & SLA" },
        { id: "sec-9", title_id: "9. Kerahasiaan & Akses Internal", title_en: "9. Internal Confidentiality" },
        { id: "sec-10", title_id: "10. Transfer Data Lintas Batas", title_en: "10. Cross-Border Data Transfer" },
        { id: "sec-11", title_id: "11. Privasi Usia & Mahasiswa", title_en: "11. Age & Student Privacy" },
        { id: "sec-12", title_id: "12. Pembaruan & Kontak Pengaduan", title_en: "12. Policy Updates & Contact" },
    ], []);

    const { activeSection, scrollToSection } = useLegalSectionSpy(sections);

    return (
        <div data-testid="privacy-page" className="utility-editorial legal-editorial">
            {/* Hero Header */}
            <header className="utility-masthead print:border-b-2 print:py-6">
                <div className="tnl-container relative z-10">
                    <div className="max-w-4xl">
                        {/* Eyebrow & Badges */}
                        <div className="legal-metadata">
                            <span>
                                <ShieldCheck className="h-3.5 w-3.5 text-[var(--tnl-body)]" aria-hidden="true" />
                                <span>{isId ? `VERSI ${POLICY_VERSION}` : `VERSION ${POLICY_VERSION}`}</span>
                            </span>
                            <span>
                                <Clock className="h-3.5 w-3.5 text-[var(--tnl-body)]" aria-hidden="true" />
                                <span>{isId ? `BERLAKU: ${EFFECTIVE_DATE}` : `EFFECTIVE: ${EFFECTIVE_DATE_EN}`}</span>
                            </span>
                            <span>
                                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{isId ? "UU PDP NO. 27/2022" : "PDP LAW NO. 27/2022"}</span>
                            </span>
                        </div>

                        <h1 className="utility-title mt-6">
                            {cmsContent.title || (isId ? "Kebijakan Privasi" : "Privacy Policy")}
                        </h1>
                        <p className="legal-intro">
                            {cmsContent.description || (isId
                                ? "Keterbukaan lengkap tata kelola, pemrosesan, dan pelindungan data pribadi di Laboratorium Jaringan Telekomunikasi (TNL) Departemen Teknik Elektro FTEIC ITS sesuai amanat Undang-Undang No. 27 Tahun 2022 tentang Pelindungan Data Pribadi."
                                : "Comprehensive transparency on personal data governance, processing, and protection at the Telecommunication Network Laboratory (TNL), Department of Electrical Engineering FTEIC ITS in accordance with Indonesian Personal Data Protection Law No. 27/2022.")}
                        </p>

                        {/* Action buttons */}
                        <div className="legal-masthead-actions mt-8 flex flex-wrap items-center gap-3 print:hidden">
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="utility-button"
                                data-testid="print-privacy-button"
                            >
                                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{isId ? "Cetak / Simpan PDF" : "Print / Save PDF"}</span>
                            </button>
                            <Link
                                to="/terms"
                                className="utility-button"
                                data-testid="cross-link-terms"
                            >
                                <span>{isId ? "Lihat Ketentuan Penggunaan" : "View Terms of Use"}</span>
                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                        </div>
                    </div>
                </div>
            </header>

            {/* Main Content Layout */}
            <div className="tnl-container tnl-section">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                    {/* Sticky Left Sidebar (4 Columns) */}
                    <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-6 print:hidden" data-lenis-prevent>
                        {/* Table of Contents */}
                        <div className="legal-note p-5 sm:p-6" data-testid="privacy-toc">
                            <LegalTocNav
                                sections={sections}
                                activeSection={activeSection}
                                isId={isId}
                                ariaLabel={isId ? "Bagian kebijakan privasi" : "Privacy policy sections"}
                                onSelect={scrollToSection}
                            />
                        </div>

                        {/* Quick Highlights / TL;DR Card */}
                        <div className="legal-note p-5 sm:p-6 space-y-3" data-testid="privacy-highlights">
                            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">
                                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{isId ? "RINGKASAN CEPAT (TL;DR)" : "KEY HIGHLIGHTS"}</span>
                            </div>
                            <ul className="space-y-2.5 text-xs leading-relaxed text-[var(--tnl-body)]">
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 className="h-4 w-4 text-[var(--tnl-body)] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>{isId ? "Prinsip minimisasi data: hanya mengumpulkan data yang esensial untuk kegiatan tridarma dan administrasi lab." : "Data minimisation: we only collect what is strictly necessary for academic activities."}</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 className="h-4 w-4 text-[var(--tnl-body)] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>{isId ? "Nol pelacak iklan: tidak memasang pixel iklan, cookie pemasaran pihak ketiga, atau pelacak email." : "Zero ad trackers: no marketing pixels, third-party advertising cookies, or email open/click tracking."}</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 className="h-4 w-4 text-[var(--tnl-body)] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>{isId ? "Cadangan terkompresi dengan akses terbatas: target rotasi 14 hari, dengan minimal tiga arsip tetap disimpan untuk pemulihan." : "Access-restricted compressed backups: a 14-day rotation target retains at least three archives for recovery."}</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 className="h-4 w-4 text-[var(--tnl-body)] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>{isId ? "SLA Pemenuhan Hak 3×24 Jam: permohonan akses, perbaikan, atau penghapusan data diproses maks 3 hari kerja." : "3x24-hour SLA: requests for data access, rectification, or erasure processed within 3 workdays."}</span>
                                </li>
                            </ul>
                        </div>

                        {/* Privacy Help Card */}
                        <div className="legal-note p-5 sm:p-6 space-y-3" data-testid="privacy-help-card">
                            <span className="text-xs font-mono font-bold uppercase tracking-widest text-[var(--tnl-tan-text)]">
                                {isId ? "KONTAK DATA PRIVASI" : "DATA PRIVACY DESK"}
                            </span>
                            <p className="text-xs text-[var(--tnl-body)]">
                                {isId
                                    ? "Ajukan permohonan hak subjek data atau konsultasi privasi langsung ke kanal resmi:"
                                    : "Submit data subject requests or privacy inquiries directly to our official desk:"}
                            </p>
                            <a
                                href={`mailto:${contactEmail}?subject=${encodeURIComponent(isId ? "[Permintaan UU PDP] Hak Subjek Data" : "[UU PDP Request] Data Subject Rights")}`}
                                className="utility-button w-full text-xs"
                            >
                                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{contactEmail}</span>
                            </a>
                        </div>
                    </aside>

                    {/* Main Content Column (8 Columns) */}
                    <div className="legal-reading lg:col-span-8 space-y-12 leading-relaxed text-[var(--tnl-body)]">
                        {/* Section 1 */}
                        <section id="sec-1" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "PASAL 1" : "SECTION 1"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Identitas Pengendali Data Pribadi" : "Identity of the Data Controller"}
                                </h2>
                            </div>
                            <p>
                                {isId ? (
                                    <>
                                        Berdasarkan ketentuan Pasal 1 angka 4 Undang-Undang Republik Indonesia Nomor 27 Tahun 2022
                                        tentang Pelindungan Data Pribadi (UU PDP), pihak yang bertindak sebagai <strong>Pengendali Data Pribadi</strong> atas
                                        seluruh data pribadi yang dikumpulkan dan diproses melalui situs web resmi <code>https://labtnl.site</code> adalah:
                                    </>
                                ) : (
                                    <>
                                        Under Article 1 paragraph 4 of Law of the Republic of Indonesia No. 27/2022 on Personal Data Protection (PDP Law),
                                        the designated <strong>Data Controller</strong> for personal data collected and processed via <code>https://labtnl.site</code> is:
                                    </>
                                )}
                            </p>
                            <div className="legal-note p-5 space-y-2 text-sm">
                                <p className="font-bold text-[var(--tnl-heading)]">{isId ? "Laboratorium Jaringan Telekomunikasi (TNL)" : "Telecommunication Network Laboratory (TNL)"}</p>
                                <p>{isId ? "Departemen Teknik Elektro, Fakultas Teknologi Elektro dan Informatika Cerdas (FTEIC)" : "Department of Electrical Engineering, Faculty of Intelligent Electrical and Informatics Technology (FTEIC)"}</p>
                                <p>Institut Teknologi Sepuluh Nopember (ITS)</p>
                                <p>{isId ? "Gedung B, Ruang B-301, Kampus ITS Sukolilo, Surabaya 60111, Jawa Timur, Indonesia" : "Building B, Room B-301, ITS Sukolilo Campus, Surabaya 60111, East Java, Indonesia"}</p>
                                <p className="pt-2 text-xs font-mono text-[var(--tnl-tan-text)]">
                                    {isId ? "Kontak Resmi Tata Kelola Data: " : "Official Data Governance Contact: "}<strong>{contactEmail}</strong>
                                </p>
                            </div>
                        </section>

                        {/* Section 2 */}
                        <section id="sec-2" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "PASAL 2" : "SECTION 2"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Ruang Lingkup & Jenis Data Pribadi yang Dikumpulkan" : "Scope & Categories of Personal Data Collected"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Kami menerapkan prinsip pembatasan tujuan dan minimisasi data secara ketat. Kami hanya memproses data pribadi yang relevan dan dibutuhkan sesuai konteks interaksi:"
                                    : "We apply strict purpose limitation and data minimisation principles. We only collect data directly relevant to your interactions with the laboratory:"}
                            </p>

                            <div className="legal-table-wrap" tabIndex={0} role="region" aria-label={isId ? "Kategori data pribadi" : "Personal data categories"}>
                                <table className="w-full text-left text-xs border-collapse">
                                    <thead className="border-b border-[var(--tnl-border)]">
                                        <tr>
                                            <th className="py-3 px-4 font-bold text-[var(--tnl-heading)]">{isId ? "Konteks Interaksi" : "Interaction Context"}</th>
                                            <th className="py-3 px-4 font-bold text-[var(--tnl-heading)]">{isId ? "Kategori Data yang Dikumpulkan" : "Data Collected"}</th>
                                            <th className="py-3 px-4 font-bold text-[var(--tnl-heading)]">{isId ? "Tingkat Sensitivitas / Visibilitas" : "Sensitivity / Visibility"}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--tnl-border)]">
                                        <tr>
                                            <td className="py-3 px-4 font-semibold text-[var(--tnl-heading)]">{isId ? "Pendaftaran Kegiatan (Open House / Pelatihan)" : "Event Registration"}</td>
                                            <td className="py-3 px-4">{isId ? (<>Nama lengkap, NRP/NIM, angkatan/jurusan, motivasi/alasan ketertarikan, unggahan bukti persyaratan, status daftar tunggu (<em>waitlist</em>), stempel waktu persetujuan (<code>consent_timestamp</code>), serta arsip revisi kebijakan persetujuan (<code>{POLICY_VERSION}</code> &amp; hash <code>consent_policy_revision</code>).</>) : (<>Full name, NRP/student ID, cohort/department, statement of interest, prerequisite proof upload, waitlist state, consent timestamp (<code>consent_timestamp</code>), policy version (<code>{POLICY_VERSION}</code>), and snapshot hash (<code>consent_policy_revision</code>).</>)}</td>
                                            <td className="py-3 px-4 text-[var(--tnl-body)] font-medium">{isId ? "Internal Panitia Terbatas" : "Restricted Internal Desk"}</td>
                                        </tr>
                                        <tr>
                                            <td className="py-3 px-4 font-semibold text-[var(--tnl-heading)]">{isId ? "Cek Pengumuman Seleksi (/activity/events/:slug/announcement)" : "Selection Announcement Portal (/activity/events/:slug/announcement)"}</td>
                                            <td className="py-3 px-4">{isId ? (<>NRP/NIM dan nama lengkap yang dimasukkan saat pengecekan dicocokkan langsung di server terhadap daftar peserta lolos tanpa menyimpan riwayat kueri, dibatasi laju permintaan per IP (10 kali per 10 menit), dan hanya mengembalikan status kelulusan serta tautan grup WhatsApp privat bagi peserta lolos.</>) : (<>NRP/NIM and full name entered during lookup are matched server-side against the accepted list without storing query logs, rate-limited per IP (10 requests per 10 minutes), returning only selection outcome and the private WhatsApp group invite link for accepted candidates.</>)}</td>
                                            <td className="py-3 px-4 text-[var(--tnl-body)] font-medium">{isId ? "Pencocokan Seketika (Tanpa Log Kueri)" : "Transient Lookup (Unlogged)"}</td>
                                        </tr>
                                        <tr>
                                            <td className="py-3 px-4 font-semibold text-[var(--tnl-heading)]">{isId ? "Formulir Kontak (/contact)" : "Contact Form"}</td>
                                            <td className="py-3 px-4">{isId ? "Nama lengkap, alamat email pengirim, subjek permohonan, dan isi pesan korespondensi resmi." : "Full name, sender email address, inquiry subject, and official correspondence message."}</td>
                                            <td className="py-3 px-4 text-[var(--tnl-body)] font-medium">{isId ? "Internal Administrasi Lab" : "Admin Desk Only"}</td>
                                        </tr>
                                        <tr>
                                            <td className="py-3 px-4 font-semibold text-[var(--tnl-heading)]">{isId ? "Portal e-Sertifikat (/verify)" : "Certificate Verification"}</td>
                                            <td className="py-3 px-4">{isId ? (<>Nama penerima, judul acara/pelatihan/praktikum, tanggal terbit, dan kode unik sertifikat beserta unduhan PDF resmi. <strong>Nol kebocoran PII</strong>: tidak pernah menampilkan email pribadi, nomor telepon, atau NRP.</>) : (<>Recipient name, event/training/practicum title, issue date, and unique certificate code with official PDF download. <strong>Zero PII exposure</strong>: never displays personal email, phone number, or NRP.</>)}</td>
                                            <td className="py-3 px-4 text-[var(--tnl-body)] font-medium">{isId ? "Publik Minimal (Verifikasi)" : "Minimal Public Proof"}</td>
                                        </tr>
                                        <tr>
                                            <td className="py-3 px-4 font-semibold text-[var(--tnl-heading)]">{isId ? "Direktori Anggota (/member)" : "Member Directory"}</td>
                                            <td className="py-3 px-4">{isId ? "Nama, peran/divisi, angkatan, foto resmi, riwayat riset/publikasi, dan tautan profil publik (LinkedIn/Scholar) berdasarkan persetujuan civitas lab. Data kontak internal asisten (email pribadi, WhatsApp, NRP, tanggal lahir, alamat) dipisahkan ketat di CMS divisi berwenang dan bebas dari NIK di halaman publik." : "Name, role/division, cohort, official portrait, research/publication history, and public profile links (LinkedIn/Scholar) with member consent. Private assistant contact fields (personal email, WhatsApp, NRP, birth date, address) stay gated behind authorised CMS roles and never appear publicly."}</td>
                                            <td className="py-3 px-4 text-[var(--tnl-body)] font-medium">{isId ? "Publik Akademik" : "Academic Public"}</td>
                                        </tr>
                                        <tr>
                                            <td className="py-3 px-4 font-semibold text-[var(--tnl-heading)]">{isId ? "Keamanan Jaringan & Akses Server" : "Security & Network Logs"}</td>
                                            <td className="py-3 px-4">{isId ? "Alamat IP (pada lapisan firewall/rate-limiting), User-Agent, dan log permintaan HTTP untuk mitigasi serangan siber." : "IP address (at the firewall/rate-limiting layer), User-Agent, and HTTP request logs for cyberattack mitigation."}</td>
                                            <td className="py-3 px-4 text-[var(--tnl-body)] font-medium">{isId ? "Log Keamanan Teknis" : "Technical Firewall Logs"}</td>
                                        </tr>
                                        <tr>
                                            <td className="py-3 px-4 font-semibold text-[var(--tnl-heading)]">{isId ? "Akses Administrator CMS (/admin)" : "Admin CMS Access"}</td>
                                            <td className="py-3 px-4">{isId ? (<>Identitas masuk akun (email/username <code>admin</code>), hash kata sandi bcrypt, rahasia TOTP 2FA &amp; hash kode pemulihan opsional, token satu kali pakai pemulihan kata sandi/ganti email berdurasi 30 menit, kunci API admin ber-hash SHA-256, sesi cookie <code>tnl_session</code>, serta rantai integritas <code>audit_log</code>.</>) : (<>Registered staff account identifier (email/username <code>admin</code>), bcrypt password hash, optional TOTP 2FA secret &amp; hashed recovery codes, 30-minute single-use password-reset/email-change tokens, SHA-256 hashed admin API keys, <code>tnl_session</code> cookie, and hash-chained <code>audit_log</code> history.</>)}</td>
                                            <td className="py-3 px-4 text-[var(--tnl-body)] font-medium">{isId ? "Terkunci Ketat (RBAC & 2FA)" : "Strict Role-Based & 2FA"}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </section>

                        {/* Section 3 */}
                        <section id="sec-3" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "PASAL 3" : "SECTION 3"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Dasar Pemrosesan & Tujuan Penggunaan Data (Pasal 20 UU PDP)" : "Legal Basis & Processing Purposes"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Sesuai Pasal 20 UU PDP, pemrosesan data pribadi oleh Laboratorium Jaringan Telekomunikasi ITS berlandaskan pada:"
                                    : "In accordance with Article 20 of the Indonesian PDP Law, our data processing is grounded upon:"}
                            </p>
                            <ul className="list-disc pl-5 space-y-2">
                                <li>
                                    <strong>{isId ? "Persetujuan Eksplisit yang Sah (Consent):" : "Explicit Valid Consent:"}</strong>{" "}
                                    {isId
                                        ? "Persetujuan tertulis eksplisit yang Anda berikan melalui kotak centang persetujuan yang terikat ke revisi kebijakan aktif sebelum mengirimkan formulir pendaftaran Open House atau formulir kontak."
                                        : "Explicit consent provided via dedicated opt-in checkboxes bound to the active policy revision prior to submitting event registration or contact forms."}
                                </li>
                                <li>
                                    <strong>{isId ? "Pelaksanaan Kewajiban Akademik Tridarma:" : "Academic Mandate Execution:"}</strong>{" "}
                                    {isId
                                        ? "Penyelenggaraan praktikum kurikulum, seleksi peserta pelatihan teknologi telekomunikasi, pengecekan pengumuman seleksi, validasi e-sertifikat kegiatan, dan pelaporan pertanggungjawaban kegiatan akademik laboratorium."
                                        : "Administering curriculum practicums, telecommunication training programmes, selection result verification, certificate validation, and statutory laboratory reporting."}
                                </li>
                                <li>
                                    <strong>{isId ? "Kepentingan Sah Keamanan Siber (Legitimate Interest):" : "Legitimate Cybersecurity Interests:"}</strong>{" "}
                                    {isId
                                        ? "Pencegahan serangan siber DDoS, pembatasan laju cek pengumuman, proteksi formulir dari bot spam (honeypot & Turnstile), audit rantai hash internal CMS, serta keamanan akun pengelola situs."
                                        : "Preventing DDoS attacks, rate-limiting announcement lookups, defending forms against automated spam (honeypots & Turnstile), hash-chained internal CMS auditing, and staff account security."}
                                </li>
                            </ul>
                            <div className="legal-note legal-note-accent p-4 text-xs font-semibold text-[var(--tnl-heading)]">
                                {isId
                                    ? "Penegasan Resmi: Laboratorium TNL ITS TIDAK PERNAH menjual, menyewakan, memperjualbelikan, atau menyerahkan data pribadi Anda kepada pihak ketiga untuk kepentingan pemasaran komersial atau iklan."
                                    : "Official Guarantee: TNL Laboratory NEVER sells, rents, monetises, or discloses your personal data to any third party for commercial marketing or advertising purposes."}
                            </div>
                        </section>

                        {/* Section 4 */}
                        <section id="sec-4" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "PASAL 4" : "SECTION 4"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Penggunaan Penyimpanan Browser & Tanpa Pelacak Iklan" : "Browser Storage, Cookies & Zero Ad Trackers"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Situs ini dirancang dengan prinsip privasi sejak awal (Privacy by Design). Kami tidak menggunakan cookie pelacak iklan pihak ketiga. Seluruh penyimpanan browser yang digunakan berfungsi murni untuk preferensi esensial pengguna:"
                                    : "This website is built with Privacy by Design. We do not deploy third-party advertising cookies. All local browser storage is strictly utilitarian:"}
                            </p>

                            <div className="legal-table-wrap" tabIndex={0} role="region" aria-label={isId ? "Penyimpanan browser dan cookie" : "Browser storage and cookies"}>
                                <table className="w-full text-left text-xs border-collapse">
                                    <thead className="border-b border-[var(--tnl-border)]">
                                        <tr>
                                            <th className="py-3 px-4 font-bold text-[var(--tnl-heading)]">{isId ? "Kunci Penyimpanan" : "Storage Key"}</th>
                                            <th className="py-3 px-4 font-bold text-[var(--tnl-heading)]">{isId ? "Mekanisme" : "Mechanism"}</th>
                                            <th className="py-3 px-4 font-bold text-[var(--tnl-heading)]">{isId ? "Tujuan & Fungsi" : "Purpose & Function"}</th>
                                            <th className="py-3 px-4 font-bold text-[var(--tnl-heading)]">{isId ? "Masa Simpan" : "Duration"}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--tnl-border)]">
                                        <tr>
                                            <td className="py-3 px-4 font-mono font-semibold text-[var(--tnl-heading)]">tnl-locale</td>
                                            <td className="py-3 px-4 font-mono">localStorage</td>
                                            <td className="py-3 px-4">{isId ? "Menyimpan preferensi bahasa pilihan pengguna (Bahasa Indonesia / English)." : "Stores user language preference (ID / EN)."}</td>
                                            <td className="py-3 px-4">{isId ? "Permanen lokal" : "Persistent local"}</td>
                                        </tr>
                                        <tr>
                                            <td className="py-3 px-4 font-mono font-semibold text-[var(--tnl-heading)]">tnl-theme</td>
                                            <td className="py-3 px-4 font-mono">localStorage</td>
                                            <td className="py-3 px-4">{isId ? "Menyimpan status mode tampilan (Light Mode / Dark Mode)." : "Stores dark / light mode preference."}</td>
                                            <td className="py-3 px-4">{isId ? "Permanen lokal" : "Persistent local"}</td>
                                        </tr>
                                        <tr>
                                            <td className="py-3 px-4 font-mono font-semibold text-[var(--tnl-heading)]">tnl-theme-tokens</td>
                                            <td className="py-3 px-4 font-mono">localStorage</td>
                                            <td className="py-3 px-4">{isId ? "Menyimpan sementara token palet warna publik dari server untuk mencegah kedipan warna bawaan saat halaman dimuat." : "Caches public theme palette tokens from the server to prevent flash of default colours on load."}</td>
                                            <td className="py-3 px-4">{isId ? "Permanen lokal" : "Persistent local"}</td>
                                        </tr>
                                        <tr>
                                            <td className="py-3 px-4 font-mono font-semibold text-[var(--tnl-heading)]">tnl-announcement-{"{version}"}</td>
                                            <td className="py-3 px-4 font-mono">localStorage</td>
                                            <td className="py-3 px-4">{isId ? "Mengingat bahwa popup pengumuman berversi tertentu telah ditutup pengunjung agar tidak muncul ulang pada kunjungan berikutnya." : "Remembers that a versioned announcement popup was dismissed so it does not reappear on later visits."}</td>
                                            <td className="py-3 px-4">{isId ? "Permanen lokal" : "Persistent local"}</td>
                                        </tr>
                                        <tr>
                                            <td className="py-3 px-4 font-mono font-semibold text-[var(--tnl-heading)]">tnl-dismiss-reg-bar</td>
                                            <td className="py-3 px-4 font-mono">sessionStorage</td>
                                            <td className="py-3 px-4">{isId ? "Mengingat status penutupan bar pendaftaran mobile agar tidak mengganggu navigasi." : "Remembers temporary dismissal of mobile registration bar."}</td>
                                            <td className="py-3 px-4">{isId ? "Sesi browser" : "Session only"}</td>
                                        </tr>
                                        <tr>
                                            <td className="py-3 px-4 font-mono font-semibold text-[var(--tnl-heading)]">tnl-chunk-reload-at</td>
                                            <td className="py-3 px-4 font-mono">sessionStorage</td>
                                            <td className="py-3 px-4">{isId ? "Stempel waktu terakhir percobaan muat ulang otomatis ketika modul situs versi lama gagal dimuat; mencegah loop reload berulang." : "Timestamp of the last automatic reload when a stale site module failed to load; prevents repeated reload loops."}</td>
                                            <td className="py-3 px-4">{isId ? "Sesi browser" : "Session only"}</td>
                                        </tr>
                                        <tr>
                                            <td className="py-3 px-4 font-mono font-semibold text-[var(--tnl-heading)]">tnl_session</td>
                                            <td className="py-3 px-4 font-mono">Cookie HttpOnly</td>
                                            <td className="py-3 px-4">{isId ? "Hanya untuk sesi login administrator CMS di /admin (SameSite=Lax, Secure). Pengunjung publik tidak diberikan cookie ini." : "CMS admin session authentication only (SameSite=Lax, Secure). Never set for public visitors."}</td>
                                            <td className="py-3 px-4">{isId ? "14 Hari / Saat Logout" : "14 Days / On Logout"}</td>
                                        </tr>
                                        <tr>
                                            <td className="py-3 px-4 font-mono font-semibold text-[var(--tnl-heading)]">tnl_google_state, tnl_google_challenge</td>
                                            <td className="py-3 px-4 font-mono">Cookie HttpOnly</td>
                                            <td className="py-3 px-4">{isId ? "Cookie keamanan sementara (state & PKCE verifier) saat proses login Google OIDC administrator CMS di /admin. Tidak pernah dibuat untuk pengunjung publik." : "Short-lived security cookies (state & PKCE verifier) used solely during CMS admin Google OIDC sign-in. Never set for public visitors."}</td>
                                            <td className="py-3 px-4">{isId ? "5–10 Menit (Selama Login OIDC)" : "5–10 Minutes (OIDC Flow)"}</td>
                                        </tr>
                                        <tr>
                                            <td className="py-3 px-4 font-mono font-semibold text-[var(--tnl-heading)]">{isId ? "Kunci khusus admin:" : "Admin-only keys:"}</td>
                                            <td className="py-3 px-4 font-mono">localStorage / sessionStorage</td>
                                            <td className="py-3 px-4">
                                                <code>tnl-admin-nav-collapsed</code>, <code>tnl-draft:{`{resource}:{id}`}</code>, <code>tnl-page-recovery:{`{userId}:{pageId}`}</code>.{" "}
                                                {isId
                                                    ? "Hanya tercipta di peramban operator CMS yang sudah terautentikasi (status sidebar, draf editor autosave, dan pemulihan blok halaman sementara di sessionStorage). Tidak pernah disentuh oleh pengunjung publik."
                                                    : "Created only in the browser of an authenticated CMS operator (sidebar state, editor autosave draft, and temporary sessionStorage page block recovery). Never touched by public visitors."}
                                            </td>
                                            <td className="py-3 px-4">{isId ? "Lokal / sesi (admin)" : "Local / session (admin)"}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                            <p className="text-xs text-[var(--tnl-body)]">
                                {isId
                                    ? "Selain kunci di atas, peramban juga dapat membaca preferensi aksesibilitas sistem operasi (prefers-reduced-motion) serta menyimpan cache aset statis HTTP standar tanpa data pribadi ataupun pelacak."
                                    : "In addition, the browser reads your OS accessibility preference (prefers-reduced-motion) and caches static HTTP assets without storing personal data or tracking identifiers."}
                            </p>
                        </section>

                        {/* Section 5 */}
                        <section id="sec-5" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "PASAL 5" : "SECTION 5"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Layanan Eksternal & Pengelolaan Data Internal" : "External Services & Internal Data Management"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Untuk menjamin keandalan infrastruktur dan kelancaran operasional tridarma, situs ini menggunakan layanan eksternal secara terbatas serta pengelolaan data internal berikut:"
                                    : "To ensure infrastructure reliability and smooth academic operations, the website uses the following limited external services and internal data management:"}
                            </p>
                            <div className="space-y-3">
                                <div className="legal-note p-4 space-y-1">
                                    <div className="flex items-center justify-between">
                                        <h3 className="font-bold text-sm text-[var(--tnl-heading)]">1. Cloudflare, Inc. (Edge CDN, WAF, Tunnel &amp; Turnstile)</h3>
                                        <span className="text-xs font-mono text-[var(--tnl-tan-text)]">{isId ? "Infrastruktur Tepi" : "Edge Infrastructure"}</span>
                                    </div>
                                    <p className="text-xs leading-relaxed">
                                        {isId
                                            ? "Berfungsi sebagai Content Delivery Network (CDN), perutean terenkripsi Cloudflare Tunnel menuju server kampus, proteksi keamanan tepi (WAF & DDoS Mitigation), enkripsi HTTPS TLS 1.3, verifikasi anti-bot Cloudflare Turnstile pada formulir publik (challenges.cloudflare.com), dan telemetri kinerja tanpa cookie (Cloudflare Web Analytics)."
                                            : "Provides edge Content Delivery Network (CDN), encrypted Cloudflare Tunnel routing to our campus server, WAF and DDoS mitigation, TLS 1.3 encryption, Cloudflare Turnstile anti-bot verification on public forms (challenges.cloudflare.com), and privacy-first cookieless performance telemetry."}
                                    </p>
                                </div>

                                <div className="legal-note p-4 space-y-1">
                                    <div className="flex items-center justify-between">
                                        <h3 className="font-bold text-sm text-[var(--tnl-heading)]">{isId ? "2. Basis Data Pendaftaran, Antrean Email (Outbox) & CMS Internal" : "2. Registration Database, Mail Outbox & Internal CMS"}</h3>
                                        <span className="text-xs font-mono text-[var(--tnl-tan-text)]">{isId ? "Pengelolaan Internal" : "Internal Management"}</span>
                                    </div>
                                    <p className="text-xs leading-relaxed">
                                        {isId
                                            ? "Data pendaftaran disimpan di basis data MongoDB dan dikelola oleh panitia berwenang melalui CMS internal Lab TNL. Untuk keperluan operasional kegiatan, panitia dapat mengunduh ekspor CSV/XLSX secara manual. Notifikasi email transaksional diproses melalui antrean outbox internal terenkripsi (Fernet) dengan penyensoran otomatis tautan/token sensitif dan dibersihkan otomatis setelah masa simpan 30 hari."
                                            : "Registration records are stored in the MongoDB database and managed by authorized staff through the CMS maintained by Lab TNL. Staff can download manual CSV/XLSX exports for event operations. Transactional email notifications pass through a Fernet-encrypted internal outbox queue that automatically redacts sensitive links/tokens and purges records after a 30-day retention window."}
                                    </p>
                                </div>

                                <div className="legal-note p-4 space-y-1">
                                    <div className="flex items-center justify-between">
                                        <h3 className="font-bold text-sm text-[var(--tnl-heading)]">{isId ? "3. Pengiriman Email Transaksional & Kegiatan — Resend & Brevo" : "3. Transactional & Event Email Delivery — Resend & Brevo"}</h3>
                                        <span className="text-xs font-mono text-[var(--tnl-tan-text)]">{isId ? "Relai Email Tandem" : "Tandem Mail Delivery"}</span>
                                    </div>
                                    <p className="text-xs leading-relaxed">
                                        {isId
                                            ? "Situs menggunakan dua penyedia email terpisah secara tandem: Resend (domain labtnl.site, region Tokyo ap-northeast-1) untuk autentikasi akun pengelola (undangan staf, reset kata sandi 30 menit, konfirmasi perubahan email) serta konfirmasi transaksional dengan pelacakan klik dan pembukaan email dinonaktifkan; sedangkan Brevo (domain mail.labtnl.site) menangani notifikasi acara/daftar tunggu massal dan bertindak sebagai cadangan otomatis lintas penyedia bersama relai SMTP terkonfigurasi."
                                            : "The platform uses two email providers in tandem: Resend (labtnl.site, Tokyo ap-northeast-1 region) delivers staff authentication (invitations, 30-minute password resets, email-change confirmations) and transactional updates with click and open tracking disabled; Brevo (mail.labtnl.site) delivers event and bulk notifications and provides automatic cross-provider failover alongside configured SMTP relays."}
                                    </p>
                                </div>

                                <div className="legal-note p-4 space-y-1">
                                    <div className="flex items-center justify-between">
                                        <h3 className="font-bold text-sm text-[var(--tnl-heading)]">4. Google Maps Embed &amp; Google OIDC (Google LLC)</h3>
                                        <span className="text-xs font-mono text-[var(--tnl-tan-text)]">{isId ? "Pemetaan & Autentikasi Admin" : "Mapping & Admin Auth"}</span>
                                    </div>
                                    <p className="text-xs leading-relaxed">
                                        {isId
                                            ? "Menampilkan peta interaktif lokasi Ruang B-301 pada halaman /contact serta menyediakan login OIDC berproteksi PKCE opsional khusus operator CMS berdomain @its.ac.id / @student.its.ac.id yang terdaftar di /admin. Interaksi dengan layanan Google tunduk pada Kebijakan Privasi Google."
                                            : "Renders the interactive map pointing to Room B-301 on /contact and provides optional PKCE-protected OIDC sign-in restricted to authorized @its.ac.id / @student.its.ac.id CMS operators at /admin. Interaction with Google services is governed by Google's Privacy Policy."}
                                    </p>
                                </div>

                                <div className="legal-note p-4 space-y-1">
                                    <div className="flex items-center justify-between">
                                        <h3 className="font-bold text-sm text-[var(--tnl-heading)]">{isId ? "5. Klaster Server Mandiri & Telemetri Web Vitals (/api/public/performance)" : "5. On-Premises Laboratory Cluster & Web Vitals Telemetry (/api/public/performance)"}</h3>
                                        <span className="text-xs font-mono text-[var(--tnl-tan-text)]">{isId ? "Server Internal" : "Internal On-Premises"}</span>
                                    </div>
                                    <p className="text-xs leading-relaxed">
                                        {isId
                                            ? "Seluruh basis data utama MongoDB (CT 116) dan backend aplikasi (CT 103) di-hosting pada klaster server mandiri dalam jaringan privat terlindungi di Departemen Teknik Elektro ITS. Jika diaktifkan pengelola melalui CMS, pengukuran performa Core Web Vitals pihak pertama (LCP, INP, CLS, FCP, TTFB) pada /api/public/performance dikumpulkan secara agregat harian tanpa cookie dan tanpa PII dengan masa simpan otomatis 31 hari."
                                            : "Primary MongoDB database (CT 116) and backend application (CT 103) reside on our isolated on-premises cluster at the Electrical Engineering Dept. When enabled by administrators, first-party Core Web Vitals telemetry (LCP, INP, CLS, FCP, TTFB) at /api/public/performance records daily cookieless aggregates without PII and expires automatically after 31 days."}
                                    </p>
                                </div>
                            </div>
                        </section>

                        {/* Section 6 */}
                        <section id="sec-6" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "PASAL 6" : "SECTION 6"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Keamanan Informasi & Perlindungan Teknis" : "Information Security & Technical Safeguards"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Laboratorium menerapkan langkah-langkah keamanan teknis dan organisasi berlapis untuk mencegah akses tidak sah, kebocoran, atau perusakan data pribadi:"
                                    : "We implement multi-layered technical and organizational safeguards to prevent unauthorized access, disclosure, or alteration of personal data:"}
                            </p>
                            <ul className="list-disc pl-5 space-y-2">
                                <li>
                                    {isId ? (<><strong>HTTPS &amp; Header Keamanan:</strong> Akses publik menggunakan HTTPS dengan HSTS <code>max-age=31536000</code>, Content-Security-Policy, X-Content-Type-Options: nosniff, dan Referrer-Policy.</>) : (<><strong>HTTPS &amp; Security Headers:</strong> Public access uses HTTPS with HSTS <code>max-age=31536000</code>, Content-Security-Policy, X-Content-Type-Options: nosniff, and Referrer-Policy.</>)}
                                </li>
                                <li>
                                    {isId ? (<><strong>Autentikasi Staf, 2FA &amp; Pemulihan Mandiri:</strong> Kata sandi di-hash dengan bcrypt, akun baru dengan sandi awal wajib diganti saat login pertama (<code>must_change_password</code>), mendukung TOTP 2FA beserta kode pemulihan ter-hash SHA-256, tautan pemulihan kata sandi dan verifikasi ganti email sekali pakai berbatas waktu 30 menit, serta pencabutan sesi aktif otomatis setiap kali kredensial berubah.</>) : (<><strong>Staff Auth Hardening, 2FA &amp; Self-Service Recovery:</strong> Passwords use bcrypt hashing, new default passwords enforce immediate rotation (<code>must_change_password</code>), optional TOTP 2FA with SHA-256 hashed recovery codes is supported, password-reset and email-change links are single-use with a 30-minute TTL, and active sessions are invalidated immediately on credential updates.</>)}
                                </li>
                                <li>
                                    {isId ? (<><strong>Validasi &amp; Sanitasi Berkas:</strong> Seluruh berkas unggahan bukti persyaratan diverifikasi tipe MIME aslinya melalui inspeksi <em>magic bytes</em>, sanitasi nama berkas acak, dan pembatasan ekstensi ketat.</>) : (<><strong>File Validation &amp; Sanitization:</strong> All uploaded requirement proof files are verified for their true MIME type via <em>magic bytes</em> inspection, randomized filenames, and strict extension allowlists.</>)}
                                </li>
                                <li>
                                    {isId ? (<><strong>Pembatasan Field Publik:</strong> Endpoint seperti <code>/api/public/members</code>, <code>/api/verify/{"{code}"}</code>, <code>/api/public/events/{"{slug}"}/announcement/check</code>, dan <code>/api/public/stats</code> membatasi field yang ditampilkan. Profil yang dipublikasikan dan verifikasi sertifikat dapat menampilkan nama sesuai fungsi layanan; data pendaftaran dan kontak privat dibatasi aksesnya.</>) : (<><strong>Public Field Minimisation:</strong> Endpoints such as <code>/api/public/members</code>, <code>/api/verify/{"{code}"}</code>, <code>/api/public/events/{"{slug}"}/announcement/check</code>, and <code>/api/public/stats</code> limit displayed fields. Published profiles and certificate verification may show names as part of their service; registration records and private contact information require access controls.</>)}
                                </li>
                                <li>
                                    {isId ? (<><strong>Kontrol Akses Divisi (RBAC) &amp; Audit Log Berantai Hash:</strong> Hak akses CMS dipisahkan per peran (<code>super_admin</code>, <code>editor</code>, <code>contributor</code>, <code>registrar</code>, <code>viewer</code>) dan lingkup divisi (<em>BPH</em>, <em>Academic</em>, <em>Research</em>, <em>Social</em>, <em>Internal</em>, <em>External</em>). Setiap tindakan administratif dicatat ke koleksi <code>audit_log</code> dengan rantai integritas SHA-256 yang dapat diverifikasi.</>) : (<><strong>Divisional RBAC &amp; Hash-Chained Audit Log:</strong> CMS access is scoped by role (<code>super_admin</code>, <code>editor</code>, <code>contributor</code>, <code>registrar</code>, <code>viewer</code>) and division (<em>BPH</em>, <em>Academic</em>, <em>Research</em>, <em>Social</em>, <em>Internal</em>, <em>External</em>). Every administrative action is persistently recorded in <code>audit_log</code> with a verifiable SHA-256 hash chain.</>)}
                                </li>
                            </ul>
                        </section>

                        {/* Section 7 */}
                        <section id="sec-7" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "PASAL 7" : "SECTION 7"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Masa Retensi Data & Siklus Cadangan (Backup)" : "Data Retention Period & Backup Cycles"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Data pribadi disimpan hanya selama jangka waktu yang diperlukan untuk memenuhi tujuan awal pengumpulannya:"
                                    : "Personal data is retained only as long as necessary to fulfill the intended academic or service purposes:"}
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                                <div className="legal-note p-4 space-y-1">
                                    <h3 className="font-bold text-[var(--tnl-heading)]">{isId ? "Pendaftaran Kegiatan (Retensi Default 90 Hari)" : "Event Registrations (90-Day Default)"}</h3>
                                    <p>{isId ? "Disimpan selama siklus seleksi & pelaporan akademik berlangsung (default 90 hari sejak pendaftaran, dapat dikonfigurasi pengelola), lalu data PII (email, NRP, catatan, berkas unggahan) dihapus atau dianonimkan otomatis tanpa mengubah hitungan kapasitas peserta hadir." : "Retained for the event cycle and academic reporting (90 days by default, configurable by admins), after which registration PII (email, NRP, notes, uploaded files) is automatically purged or anonymised while keeping attendance capacity accurate."}</p>
                                </div>
                                <div className="legal-note p-4 space-y-1">
                                    <h3 className="font-bold text-[var(--tnl-heading)]">{isId ? "Pesan Formulir Kontak, Outbox & Token Keamanan" : "Contact Inquiries, Mail Outbox & Auth Tokens"}</h3>
                                    <p>{isId ? "Pesan kontak disimpan selama tindak lanjut (default 90 hari, maksimal 1 tahun); payload antrean email outbox dihapus otomatis setelah 30 hari; tautan pemulihan sandi & konfirmasi email kedaluwarsa dalam 30 menit, undangan staf 7 hari, dan agregat Web Vitals 31 hari." : "Contact inquiries are kept during follow-up (90 days by default, max 1 year); outbox payloads are purged after 30 days; password-reset and email-change tokens expire in 30 minutes, staff invitations in 7 days, and Web Vitals aggregates in 31 days."}</p>
                                </div>
                                <div className="legal-note p-4 space-y-1">
                                    <h3 className="font-bold text-[var(--tnl-heading)]">{isId ? "Keabsahan e-Sertifikat (/verify)" : "e-Certificate Authenticity (/verify)"}</h3>
                                    <p>{isId ? "Catatan verifikasi minimal (nama penerima, judul acara, tanggal, dan kode unik — tanpa email, NRP, maupun berkas unggahan) disimpan terpisah agar sertifikat tetap dapat divalidasi secara berkelanjutan meskipun data pendaftar telah dianonimkan setelah 90 hari, kecuali dicabut atas permohonan penghapusan penuh UU PDP." : "A minimal verification ledger (recipient name, event title, date, and unique code — without email, NRP, or uploads) is stored separately so certificates remain verifiable after 90-day registrant anonymisation unless explicitly revoked on a full UU PDP deletion request."}</p>
                                </div>
                                <div className="legal-note p-4 space-y-1">
                                    <h3 className="font-bold text-[var(--tnl-heading)]">{isId ? "Rotasi Cadangan Server (14 Hari)" : "Server Backups (14-Day Safe Rotation)"}</h3>
                                    <p>{isId ? "Arsip cadangan terkompresi dijadwalkan setiap hari dan dibatasi aksesnya. Rotasi menargetkan arsip berusia lebih dari 14 hari, dengan minimal tiga arsip dipertahankan. Jika backup gagal, arsip lama dapat disimpan lebih lama untuk pemulihan. Kompresi tidak berarti enkripsi; pemulihan dan penghapusan salinan cadangan memerlukan prosedur administrator." : "Compressed archives are scheduled daily with restricted access. Rotation targets archives older than 14 days while retaining at least three archives. Backup failures may require older copies to remain available for recovery. Compression is not encryption; restoring and removing backup copies requires administrator procedures."}</p>
                                </div>
                            </div>
                        </section>

                        {/* Section 8 */}
                        <section id="sec-8" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "PASAL 8" : "SECTION 8"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Hak Subjek Data Pribadi & SLA Pemenuhan 3×24 Jam" : "Data Subject Rights & 3x24-Hour SLA"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Sesuai Pasal 5 sampai dengan Pasal 13 UU No. 27 Tahun 2022, Anda sebagai Subjek Data Pribadi memiliki hak-hak yang dijamin oleh hukum:"
                                    : "Under Articles 5 through 13 of Law No. 27/2022, you hold explicit statutory rights as a Data Subject:"}
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                <div className="legal-note p-3.5 space-y-1">
                                    <strong className="text-[var(--tnl-heading)]">{isId ? "1. Hak atas Kejelasan Informasi:" : "1. Right to Information:"}</strong>
                                    <p>{isId ? "Mendapatkan kejelasan mengenai identitas pengendali, dasar hukum, dan tujuan pemrosesan data." : "Clarity on controller identity, legal basis, and processing purposes."}</p>
                                </div>
                                <div className="legal-note p-3.5 space-y-1">
                                    <strong className="text-[var(--tnl-heading)]">{isId ? "2. Hak Memperbaiki & Melengkapi:" : "2. Right to Rectification:"}</strong>
                                    <p>{isId ? "Memperbarui atau melengkapi data pribadi yang tidak akurat atau tidak lengkap." : "Correct or complete outdated or inaccurate personal records."}</p>
                                </div>
                                <div className="legal-note p-3.5 space-y-1">
                                    <strong className="text-[var(--tnl-heading)]">{isId ? "3. Hak Akses & Salinan Data:" : "3. Right of Access & Portability:"}</strong>
                                    <p>{isId ? "Memperoleh akses dan salinan data pribadi yang diproses laboratorium secara terstruktur." : "Obtain access and copies of your processed personal data."}</p>
                                </div>
                                <div className="legal-note p-3.5 space-y-1">
                                    <strong className="text-[var(--tnl-heading)]">{isId ? "4. Hak Menghapus / Menganonimkan:" : "4. Right to Erasure / Anonymisation:"}</strong>
                                    <p>{isId ? "Meminta penghapusan atau pemusnahan data pribadi apabila tujuan pemrosesan telah selesai." : "Request deletion or anonymisation once the purpose has concluded."}</p>
                                </div>
                                <div className="legal-note p-3.5 space-y-1">
                                    <strong className="text-[var(--tnl-heading)]">{isId ? "5. Hak Menarik Kembali Persetujuan:" : "5. Right to Withdraw Consent:"}</strong>
                                    <p>{isId ? "Mencabut persetujuan pemrosesan yang telah diberikan sebelumnya kapan saja." : "Withdraw previously granted consent at any time without penalty."}</p>
                                </div>
                                <div className="legal-note p-3.5 space-y-1">
                                    <strong className="text-[var(--tnl-heading)]">{isId ? "6. Hak Mengajukan Keberatan:" : "6. Right to Object:"}</strong>
                                    <p>{isId ? "Menolak pemrosesan data yang didasarkan pada kepentingan yang sah." : "Object to processing based upon legitimate interest grounds."}</p>
                                </div>
                            </div>

                            <div className="legal-note legal-note-accent p-5 space-y-3">
                                <h3 className="font-bold text-sm text-[var(--tnl-heading)] flex items-center gap-2">
                                    <Clock className="h-4 w-4 text-[var(--tnl-heading)]" aria-hidden="true" />
                                    <span>{isId ? "Prosedur Pengajuan & Komitmen SLA 3×24 Jam Kerja" : "Request Procedure & 3x24-Hour SLA"}</span>
                                </h3>
                                <p className="text-xs leading-relaxed">
                                    {isId ? (
                                        <>
                                            Untuk menggunakan hak Anda, kirimkan surat elektronik ke <strong>{contactEmail}</strong> dengan subjek{" "}
                                            <code>[Permintaan UU PDP] &lt;Nama Pemohon&gt; - &lt;Jenis Hak&gt;</code> beserta lampiran identitas sah (KTM ITS / KTP)
                                            untuk verifikasi kepemilikan data. Tim privasi laboratorium akan memverifikasi dan memproses pemenuhan hak Anda dalam waktu paling lambat{" "}
                                            <strong>3×24 jam kerja (3 hari kerja)</strong> sejak permohonan tervalidasi.
                                        </>
                                    ) : (
                                        <>
                                            To exercise your rights, email <strong>{contactEmail}</strong> with the subject{" "}
                                            <code>[UU PDP Request] &lt;Your Name&gt; - &lt;Right Type&gt;</code> accompanied by valid academic/national ID.
                                            Our data desk will verify and execute your request within a maximum of <strong>3x24 working hours (3 workdays)</strong>.
                                        </>
                                    )}
                                </p>
                            </div>
                        </section>

                        {/* Section 9 */}
                        <section id="sec-9" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "PASAL 9" : "SECTION 9"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Kerahasiaan & Pembatasan Akses Internal" : "Internal Confidentiality & Access Restrictions"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Akses terhadap data pribadi pendaftar, korespondensi, dan basis data internal asisten dibatasi secara ketat hanya kepada Dosen Pembina Laboratorium dan Asisten Laboratorium resmi melalui kontrol akses berbasis peran (RBAC) dan divisi tugas masing-masing (BPH, Academic, Research, Social, Internal, External). Setiap pengelola terikat komitmen kerahasiaan dan kode etik civitas akademika ITS."
                                    : "Access to participant records, correspondence, and internal assistant data is restricted strictly to faculty advisors and officially designated student assistants under role- and division-scoped RBAC (BPH, Academic, Research, Social, Internal, External). Every operator is bound by ITS academic confidentiality standards."}
                            </p>
                        </section>

                        {/* Section 10 */}
                        <section id="sec-10" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "PASAL 10" : "SECTION 10"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Transfer Data Pribadi Lintas Batas" : "Cross-Border Data Transfers"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Basis data utama tersimpan secara lokal di dalam wilayah Republik Indonesia (Kampus ITS Surabaya). Apabila lalu lintas melewati jaringan tepi Cloudflare CDN atau relai pengiriman email transaksional melalui Resend (region Tokyo, ap-northeast-1) dan Brevo (Uni Eropa), data yang diproses dibatasi pada alamat penerima dan muatan pesan notifikasi di bawah enkripsi TLS serta perlindungan hukum setara sesuai Pasal 56 UU PDP."
                                    : "Primary databases reside on-premises within the Republic of Indonesia. Where edge routing traverses Cloudflare CDN or transactional/event emails are relayed via Resend (Tokyo, ap-northeast-1) and Brevo (European Union), transfers are strictly limited to recipient addresses and notification payloads protected by TLS encryption and safeguards aligned with Article 56 of the Indonesian PDP Law."}
                            </p>
                        </section>

                        {/* Section 11 */}
                        <section id="sec-11" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "PASAL 11" : "SECTION 11"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Pelindungan Data Anak / Mahasiswa di Bawah Umur" : "Child & Student Privacy Protection"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Layanan dan kegiatan Laboratorium TNL ITS ditujukan untuk mahasiswa perguruan tinggi dan calon mahasiswa (usia minimal 17 tahun). Kami tidak secara sengaja mengumpulkan data pribadi dari individu di bawah umur tanpa persetujuan institusi sekolah atau orang tua/wali yang sah."
                                    : "Our services and programmes are tailored for university students and prospective higher-education applicants (aged 17+). We do not knowingly harvest personal data from children without valid parental or institutional consent."}
                            </p>
                        </section>

                        {/* Section 12 */}
                        <section id="sec-12" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "PASAL 12" : "SECTION 12"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Pembaruan Kebijakan & Saluran Pengaduan Resmi" : "Policy Revisions & Official Grievance Channel"}
                                </h2>
                            </div>
                            <p>
                                {isId ? (
                                    <>
                                        Kami dapat meninjau dan memperbarui Kebijakan Privasi ini dari waktu ke waktu guna mencerminkan pembaruan sistem teknis atau regulasi perundang-undangan.
                                        Setiap pembaruan akan ditandai dengan perubahan nomor versi (saat ini <code>v{POLICY_VERSION}</code>) dan tanggal berlaku efektif di bagian atas dokumen ini. Arsip revisi terdahulu yang terikat pada persetujuan peserta tetap dapat ditinjau melalui tautan <code>/privacy?revision=&lt;hash&gt;</code>.
                                    </>
                                ) : (
                                    <>
                                        We may periodically update this Privacy Policy to reflect ongoing technical improvements or regulatory evolutions.
                                        Revisions will be designated by an incremented version number (currently <code>v{POLICY_VERSION}</code>) and effective date at the top of this document. Past policy snapshots bound to registration consents remain viewable at <code>/privacy?revision=&lt;hash&gt;</code>.
                                    </>
                                )}
                            </p>
                            <div className="legal-note p-5 space-y-2 text-xs">
                                <p className="font-bold text-[var(--tnl-heading)]">{isId ? "Pengaduan & Lembaga Terkait:" : "Official Grievance Desk:"}</p>
                                <p>
                                    {isId
                                        ? "Laboratorium Jaringan Telekomunikasi ITS · Ruang B-301 Gedung B Departemen Teknik Elektro FTEIC ITS, Surabaya 60111. Surel: "
                                        : "Telecommunication Network Laboratory ITS · Room B-301, Building B, Department of Electrical Engineering FTEIC ITS, Surabaya 60111. Email: "}
                                    <strong>{contactEmail}</strong>
                                </p>
                            </div>
                        </section>
                    </div>
                </div>
            </div>
            {cmsContent.blocks.length ? <BlockRenderer blocks={cmsContent.blocks} /> : null}
        </div>
    );
}

export function TermsPage() {
    const { locale } = useLocale();
    const { data: cmsPage } = usePage("terms");
    const cmsContent = legalCmsContent(cmsPage, locale);
    const isId = locale === "id";
    const contactEmail = POLICY_CONTACT_EMAIL;

    const sections = useMemo<LegalSection[]>(() => [
        { id: "sec-1", title_id: "1. Penerimaan Ketentuan", title_en: "1. Acceptance of Terms" },
        { id: "sec-2", title_id: "2. Ruang Lingkup Layanan", title_en: "2. Scope of Services" },
        { id: "sec-3", title_id: "3. Batasan Perilaku & UU ITE", title_en: "3. Acceptable Use & Cyber Law" },
        { id: "sec-4", title_id: "4. Pendaftaran Kegiatan & Seleksi", title_en: "4. Registration & Selection" },
        { id: "sec-5", title_id: "5. Keabsahan e-Sertifikat (/verify)", title_en: "5. e-Certificate Authenticity" },
        { id: "sec-6", title_id: "6. Hak Cipta & Lisensi Modul", title_en: "6. Intellectual Property & Practicum" },
        { id: "sec-7", title_id: "7. Layanan & Tautan Pihak Ketiga", title_en: "7. Third-Party Services & Links" },
        { id: "sec-8", title_id: "8. Penafian Jaminan & Batasan", title_en: "8. Warranty Disclaimer & Liability" },
        { id: "sec-9", title_id: "9. Hukum yang Berlaku & Sengketa", title_en: "9. Governing Law & Jurisdiction" },
        { id: "sec-10", title_id: "10. Kontak Hukum & Administrasi", title_en: "10. Legal & Administrative Desk" },
    ], []);

    const { activeSection, scrollToSection } = useLegalSectionSpy(sections);

    return (
        <div data-testid="terms-page" className="utility-editorial legal-editorial">
            {/* Hero Header */}
            <header className="utility-masthead print:border-b-2 print:py-6">
                <div className="tnl-container relative z-10">
                    <div className="max-w-4xl">
                        {/* Eyebrow & Badges */}
                        <div className="legal-metadata">
                            <span>
                                <FileText className="h-3.5 w-3.5 text-[var(--tnl-body)]" aria-hidden="true" />
                                <span>{isId ? `VERSI ${POLICY_VERSION}` : `VERSION ${POLICY_VERSION}`}</span>
                            </span>
                            <span>
                                <Clock className="h-3.5 w-3.5 text-[var(--tnl-body)]" aria-hidden="true" />
                                <span>{isId ? `BERLAKU: ${EFFECTIVE_DATE}` : `EFFECTIVE: ${EFFECTIVE_DATE_EN}`}</span>
                            </span>
                            <span>
                                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{isId ? "HUKUM RI & STANDAR ITS" : "INDONESIAN LAW & ITS STANDARDS"}</span>
                            </span>
                        </div>

                        <h1 className="utility-title mt-6">
                            {cmsContent.title || (isId ? "Ketentuan Penggunaan" : "Terms of Use")}
                        </h1>
                        <p className="legal-intro">
                            {cmsContent.description || (isId
                                ? "Ketentuan hukum yang mengikat penggunaan situs resmi, materi modul praktikum, pendaftaran kegiatan, dan portal verifikasi sertifikat Laboratorium Jaringan Telekomunikasi (TNL) Departemen Teknik Elektro FTEIC ITS Surabaya."
                                : "The legal terms governing your access to the official website, practicum modules, event registrations, and certificate verification portals of the Telecommunication Network Laboratory (TNL) at FTEIC ITS Surabaya.")}
                        </p>

                        {/* Action buttons */}
                        <div className="legal-masthead-actions mt-8 flex flex-wrap items-center gap-3 print:hidden">
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="utility-button"
                                data-testid="print-terms-button"
                            >
                                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{isId ? "Cetak / Simpan PDF" : "Print / Save PDF"}</span>
                            </button>
                            <Link
                                to="/privacy"
                                className="utility-button"
                                data-testid="cross-link-privacy"
                            >
                                <span>{isId ? "Lihat Kebijakan Privasi" : "View Privacy Policy"}</span>
                                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                        </div>
                    </div>
                </div>
            </header>

            {/* Main Content Layout */}
            <div className="tnl-container tnl-section">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                    {/* Sticky Left Sidebar (4 Columns) */}
                    <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-6 print:hidden" data-lenis-prevent>
                        {/* Table of Contents */}
                        <div className="legal-note p-5 sm:p-6" data-testid="terms-toc">
                            <LegalTocNav
                                sections={sections}
                                activeSection={activeSection}
                                isId={isId}
                                ariaLabel={isId ? "Bagian ketentuan penggunaan" : "Terms of use sections"}
                                onSelect={scrollToSection}
                            />
                        </div>

                        {/* Quick Highlights / TL;DR Card */}
                        <div className="legal-note p-5 sm:p-6 space-y-3" data-testid="terms-highlights">
                            <div className="flex items-center gap-2 text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">
                                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{isId ? "POIN UTAMA KETENTUAN" : "KEY HIGHLIGHTS"}</span>
                            </div>
                            <ul className="space-y-2.5 text-xs leading-relaxed text-[var(--tnl-body)]">
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 className="h-4 w-4 text-[var(--tnl-body)] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>{isId ? "Tujuan murni akademik: materi dan layanan disediakan untuk menunjang tridarma perguruan tinggi di ITS." : "Purely academic purpose: resources support higher education tridarma mandates."}</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 className="h-4 w-4 text-[var(--tnl-body)] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>{isId ? "Integritas e-Sertifikat (/verify): sertifikat resmi hanya sah jika lolos validasi kode unik di portal verifikasi lab." : "e-Certificate integrity (/verify): authentic credentials validate exclusively via our verification portal."}</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 className="h-4 w-4 text-[var(--tnl-body)] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>{isId ? "Lisensi non-komersial: modul praktikum boleh diunduh untuk belajar, dilarang diperjualbelikan tanpa izin." : "Non-commercial licence: practicum modules may be downloaded for study, commercial resale strictly prohibited."}</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 className="h-4 w-4 text-[var(--tnl-body)] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>{isId ? "Kepatuhan UU ITE: dilarang melakukan scraping berlebih, serangan siber, atau manipulasi data pendaftaran." : "Cyber law compliance: automated scraping, vulnerability scanning, or data falsification prohibited under UU ITE."}</span>
                                </li>
                            </ul>
                        </div>

                        {/* Legal Help Card */}
                        <div className="legal-note p-5 sm:p-6 space-y-3" data-testid="terms-help-card">
                            <span className="text-xs font-mono font-bold uppercase tracking-widest text-[var(--tnl-tan-text)]">
                                {isId ? "KONTAK ADMINISTRASI LAB" : "ADMINISTRATIVE DESK"}
                            </span>
                            <p className="text-xs text-[var(--tnl-body)]">
                                {isId
                                    ? "Pertanyaan mengenai perizinan modul praktikum atau konfirmasi kegiatan akademik:"
                                    : "Inquiries regarding practicum licensing or academic confirmations:"}
                            </p>
                            <Link
                                to="/contact"
                                className="utility-button w-full text-xs"
                            >
                                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{isId ? "Hubungi Ruang B-301" : "Contact Room B-301"}</span>
                            </Link>
                        </div>
                    </aside>

                    {/* Main Content Column (8 Columns) */}
                    <div className="legal-reading lg:col-span-8 space-y-12 leading-relaxed text-[var(--tnl-body)]">
                        {/* Section 1 */}
                        <section id="sec-1" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "BAGIAN 1" : "PART 1"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Penerimaan Ketentuan & Penyelenggara Layanan" : "Acceptance of Terms & Site Provider"}
                                </h2>
                            </div>
                            <p>
                                {isId ? (
                                    <>
                                        Selamat datang di situs resmi <strong>Laboratorium Jaringan Telekomunikasi (TNL)</strong>, Departemen Teknik Elektro,
                                        Fakultas Teknologi Elektro dan Informatika Cerdas (FTEIC), Institut Teknologi Sepuluh Nopember (ITS) Surabaya (<code>https://labtnl.site</code>).
                                        Dengan mengakses, menelusuri, mendaftar kegiatan, atau mengunduh materi dari situs ini, Anda menyatakan telah membaca, memahami,
                                        dan menyetujui untuk terikat secara hukum oleh <strong>Ketentuan Penggunaan</strong> ini serta{" "}
                                        <Link to="/privacy" className="text-[var(--tnl-link)] underline underline-offset-4 hover:text-[var(--tnl-heading)]">Kebijakan Privasi</Link> kami.
                                        Apabila Anda tidak menyetujui ketentuan ini, Anda disarankan untuk tidak melanjutkan penggunaan situs ini.
                                    </>
                                ) : (
                                    <>
                                        Welcome to the official website of the <strong>Telecommunication Network Laboratory (TNL)</strong>, Department of Electrical Engineering,
                                        Faculty of Intelligent Electrical and Informatics Technology (FTEIC), Institut Teknologi Sepuluh Nopember (ITS), Surabaya (<code>https://labtnl.site</code>).
                                        By accessing, browsing, registering for events, or downloading materials from this site, you acknowledge that you have read, understood,
                                        and agree to be bound by these <strong>Terms of Use</strong> and our{" "}
                                        <Link to="/privacy" className="text-[var(--tnl-link)] underline underline-offset-4 hover:text-[var(--tnl-heading)]">Privacy Policy</Link>.
                                        If you do not agree to these terms, please refrain from continuing to use this site.
                                    </>
                                )}
                            </p>
                        </section>

                        {/* Section 2 */}
                        <section id="sec-2" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "BAGIAN 2" : "PART 2"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Ruang Lingkup Layanan Situs" : "Scope of Website Services"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Situs web ini diselenggarakan sebagai portal informasi dan layanan akademik laboratorium, mencakup:"
                                    : "This website operates as an academic laboratory portal providing:"}
                            </p>
                            <ul className="list-disc pl-5 space-y-2">
                                <li>{isId ? "Profil resmi laboratorium, fasilitas & perangkat Ruang B-301, proyek riset/R&D, serta direktori keanggotaan dosen pembina dan asisten laboratorium (/member & /activity)." : "Official laboratory profile, Room B-301 equipment & R&D facilities, and academic faculty and assistant directory (/member & /activity)."}</li>
                                <li>{isId ? "Katalog publikasi ilmiah, berita riset telekomunikasi, rekam jejak kegiatan asisten, serta program pengabdian masyarakat (/publications & /news)." : "Scholarly publication catalogue, telecommunication research updates, assistant activities, and community programmes (/publications & /news)."}</li>
                                <li>{isId ? "Informasi silabus modul praktikum, jadwal shift praktikum, dan materi panduan jaringan kurikulum Departemen Teknik Elektro ITS." : "Practicum syllabus information, laboratory shift schedules, and telecommunication curriculum guides."}</li>
                                <li>{isId ? "Portal pendaftaran kegiatan beserta pengelolaan daftar tunggu dan notifikasi email transaksional melalui CMS internal, portal pengecekan hasil seleksi (/activity/events/:slug/announcement), serta arsip revisi kebijakan persetujuan (/privacy?revision=<hash>)." : "Event registration portals with waitlist management and transactional email notifications via the internal CMS, selection announcement lookup (/activity/events/:slug/announcement), and archived consent policy viewing (/privacy?revision=<hash>)."}</li>
                                <li>{isId ? "Sistem validasi keabsahan e-sertifikat kegiatan akademik beserta pengunduhan PDF resmi (/verify)." : "Official electronic certificate authenticity verification and PDF download portal (/verify)."}</li>
                                <li>{isId ? "Saluran komunikasi dan formulir korespondensi langsung ke meja administrasi Ruang B-301 (/contact)." : "Direct communication desk and contact form to Room B-301 (/contact)."}</li>
                            </ul>
                        </section>

                        {/* Section 3 */}
                        <section id="sec-3" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "BAGIAN 3" : "PART 3"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Penggunaan yang Diizinkan & Batasan Perilaku (UU ITE)" : "Acceptable Use Policy & Cyber Law Compliance"}
                                </h2>
                            </div>
                            <p>
                                {isId ? (
                                    <>
                                        Anda wajib menggunakan situs ini secara bertanggung jawab, beretika akademik, dan mematuhi{" "}
                                        <strong>UU No. 11 Tahun 2008 jo. UU No. 1 Tahun 2024 tentang Informasi dan Transaksi Elektronik (UU ITE)</strong>.
                                        Tindakan-tindakan berikut dilarang keras secara hukum:
                                    </>
                                ) : (
                                    <>
                                        You agree to access this website in a responsible, academically ethical manner compliant with Indonesian Cyber Law (UU ITE).
                                        The following acts are strictly prohibited:
                                    </>
                                )}
                            </p>
                            <div className="space-y-2 text-xs">
                                <div className="legal-note legal-note-danger p-3.5">
                                    <strong>{isId ? "1. Peretasan & Pemindaian Ilegal:" : "1. Unauthorized Penetration & Scanning:"}</strong>{" "}
                                    {isId ? "Dilarang melakukan pemindaian kerentanan (vulnerability scanning), penetrasi tanpa izin tertulis, akses tanpa hak ke rute /admin atau API internal, maupun eksploitasi terhadap infrastruktur server klaster lab." : "Running automated vulnerability scans, unauthorized access attempts against /admin or internal APIs, or penetration attempts against the laboratory server cluster."}
                                </div>
                                <div className="legal-note legal-note-danger p-3.5">
                                    <strong>{isId ? "2. Serangan Penolakan Layanan (DoS/DDoS), Spam & Enumerasi Seleksi:" : "2. Denial-of-Service, Spam Bots & Lookup Enumeration:"}</strong>{" "}
                                    {isId ? "Dilarang membanjiri request server, mengirimkan spam otomatis melalui formulir kontak/pendaftaran, melakukan enumerasi NRP mahasiswa lain pada portal pengumuman seleksi, atau mengakali mekanisme rate-limiting." : "Flooding server requests, deploying spam bots through forms, brute-forcing or enumerating other students' NRPs on selection lookup portals, or circumventing rate limits."}
                                </div>
                                <div className="legal-note legal-note-danger p-3.5">
                                    <strong>{isId ? "3. Pengunggahan Berkas Berbahaya:" : "3. Malicious File Uploads:"}</strong>{" "}
                                    {isId ? "Dilarang mengunggah berkas yang mengandung skrip berbahaya, virus, trojan, atau berkas yang sengaja disamarkan (manipulasi MIME/ekstensi)." : "Uploading malicious payloads, embedded shell scripts, or falsified MIME binaries."}
                                </div>
                                <div className="legal-note legal-note-danger p-3.5">
                                    <strong>{isId ? "4. Pemalsuan Identitas & Data Akademik:" : "4. Identity Theft & Academic Falsification:"}</strong>{" "}
                                    {isId ? "Dilarang mendaftar menggunakan identitas (Nama/NRP) milik mahasiswa lain atau memalsukan bukti persyaratan." : "Registering with another student's credentials (Name/NRP) or submitting forged prerequisite documents."}
                                </div>
                            </div>
                        </section>

                        {/* Section 4 */}
                        <section id="sec-4" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "BAGIAN 4" : "PART 4"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Pendaftaran Kegiatan, Praktikum, & Seleksi" : "Event Registration, Practicums & Selection"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Dalam pendaftaran kegiatan (seperti Open House, Pelatihan Jaringan, atau rekrutmen asisten), peserta wajib menyetujui revisi kebijakan yang aktif saat mendaftar serta bertanggung jawab penuh atas keabsahan data yang dimasukkan. Pendaftar yang melewati kuota dapat ditempatkan dalam daftar tunggu (waitlist). Pengecekan hasil seleksi dilakukan menggunakan kecocokan NRP/NIM dan nama lengkap, dan tautan grup WhatsApp privat bagi peserta yang lolos tidak boleh disebarluaskan ke pihak di luar peserta terpilih. Panitia laboratorium berhak penuh mendiskualifikasi atau menolak pendaftaran apabila ditemukan ketidaksesuaian data, manipulasi berkas bukti, atau pelanggaran etika akademik."
                                    : "When enrolling in events or recruitment, participants must bind acceptance to the active consent policy revision and bear full responsibility for accurate submissions. Overflow entries may be placed on a waitlist. Selection results require NRP/NIM and full name verification, and private WhatsApp group links disclosed to accepted candidates must not be redistributed externally. The laboratory reserves full authority to reject or disqualify registrations involving falsified records or manipulated requirement files."}
                            </p>
                        </section>

                        {/* Section 5 */}
                        <section id="sec-5" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "BAGIAN 5" : "PART 5"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Keabsahan Portal Verifikasi e-Sertifikat (/verify)" : "e-Certificate Authenticity & Verification Portal (/verify)"}
                                </h2>
                            </div>
                            <p>
                                {isId ? (
                                    <>
                                        Sertifikat resmi yang diterbitkan oleh Laboratorium Jaringan Telekomunikasi ITS dilengkapi dengan kode identifikasi unik dan QR Code
                                        yang tertaut langsung ke portal validasi resmi <code>https://labtnl.site/verify/&lt;KODE&gt;</code> (termasuk fasilitas unduhan salinan PDF resmi). Sertifikat hanya dinyatakan sah
                                        apabila parameter nama, judul kegiatan, dan tanggal terbit pada dokumen fisik/PDF cocok persis dengan rekaman data verifikasi aktif di portal ini. Sertifikat dapat dicabut apabila terbukti ada pelanggaran integritas akademik atau atas permohonan penghapusan penuh subjek data berdasarkan UU PDP.
                                        Tindakan memalsukan e-sertifikat atau mengubah isi dokumen merupakan tindak pidana pemalsuan dokumen yang dapat diproses secara hukum.
                                    </>
                                ) : (
                                    <>
                                        Official credentials issued by the TNL Laboratory carry a unique verification code and QR code linking directly to <code>https://labtnl.site/verify/&lt;CODE&gt;</code> (including official PDF download).
                                        A certificate is valid if and only if the recipient name, event title, and issuance date match our active database validation record. Certificates may be revoked in cases of academic misconduct or upon a full UU PDP deletion request.
                                        Forging an e-certificate or altering document contents constitutes document forgery subject to legal sanctions.
                                    </>
                                )}
                            </p>
                        </section>

                        {/* Section 6 */}
                        <section id="sec-6" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "BAGIAN 6" : "PART 6"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Hak Kekayaan Intelektual & Lisensi Materi Praktikum" : "Intellectual Property & Practicum Materials Licence"}
                                </h2>
                            </div>
                            <p>
                                {isId ? (
                                    <>
                                        Seluruh hak cipta, merek dagang, lambang/logo TNL, desain antarmuka, pedoman standar grafis (GSM), foto resmi laboratorium &amp; anggota, serta modul materi praktikum
                                        merupakan kekayaan intelektual milik <strong>Laboratorium Jaringan Telekomunikasi Departemen Teknik Elektro ITS</strong> dan/atau para penulis terkait.
                                    </>
                                ) : (
                                    <>
                                        All copyrights, logos, brand emblems, Graphic Standard Manual (GSM) layouts, official laboratory and member photography, and practicum instructional modules are intellectual property of{" "}
                                        <strong>Telecommunication Network Laboratory, Department of Electrical Engineering ITS</strong> and its contributing authors.
                                    </>
                                )}
                            </p>
                            <div className="legal-note p-4 space-y-2 text-xs">
                                <strong className="text-[var(--tnl-heading)]">{isId ? "Ketentuan Lisensi Pengunduhan Modul Praktikum:" : "Practicum Download Licence Terms:"}</strong>
                                <ul className="list-disc pl-5 space-y-1.5">
                                    <li>{isId ? "Modul praktikum (.pdf), simulasi Packet Tracer (.pkt), dan file konfigurasi disediakan gratis untuk tujuan pembelajaran, praktikum kurikulum, dan riset mandiri non-komersial." : "Practicum modules (.pdf), network simulations (.pkt), and config files are provided free exclusively for educational, curriculum, and non-commercial academic research."}</li>
                                    <li>{isId ? "Wajib mencantumkan atribusi sumber kepada Laboratorium Jaringan Telekomunikasi Teknik Elektro ITS pada setiap kutipan atau karya turunan akademik." : "Mandatory attribution to Telecommunication Network Laboratory ITS must accompany scholarly citations or derivative student works."}</li>
                                    <li>{isId ? "DILARANG memperjualbelikan, mendistribusikan ulang berbayar, atau memuat ulang file modul pada platform komersial tanpa izin tertulis dari Kepala Laboratorium." : "Commercial resale, monetised redistribution, or hosting modules on commercial study platforms without written approval is strictly prohibited."}</li>
                                </ul>
                            </div>
                        </section>

                        {/* Section 7 */}
                        <section id="sec-7" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "BAGIAN 7" : "PART 7"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Layanan & Tautan Pihak Ketiga" : "Third-Party Services & External Links"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Situs ini memuat tautan menuju layanan eksternal (seperti Instagram @tnlab_its, profil LinkedIn anggota, penerbit jurnal IEEE/Scopus, dan peta Google Maps). Tautan tersebut disediakan untuk kenyamanan referensi akademik semata. Laboratorium tidak bertanggung jawab atas kebijakan privasi, syarat operasional, atau konten yang dikelola oleh pihak ketiga tersebut."
                                    : "This site contains links to third-party services (such as Instagram @tnlab_its, member LinkedIn profiles, IEEE journal DOIs, and Google Maps). These links are provided solely for academic convenience; the laboratory exercises no operational control over external websites."}
                            </p>
                        </section>

                        {/* Section 8 */}
                        <section id="sec-8" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "BAGIAN 8" : "PART 8"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Penafian Jaminan & Batasan Tanggung Jawab" : "Disclaimer of Warranties & Limitation of Liability"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Seluruh materi dan layanan pada situs ini disediakan atas dasar 'sebagaimana adanya' ('as is') dan 'sebagaimana tersedia' ('as available'). Meskipun kami berupaya memastikan akurasi jadwal dan informasi teknis, laboratorium tidak menjamin bahwa situs akan bebas dari galat teknis atau jeda pemeliharaan berkala. Untuk urusan akademik krusial (seperti jadwal shift ujian praktikum), mahasiswa diwajibkan melakukan konfirmasi silang ke papan pengumuman resmi Ruang B-301."
                                    : "All content and services are provided on an 'as is' and 'as available' basis. While we strive for accuracy, the laboratory makes no warranties that operations will be completely error-free or uninterrupted. For critical practicum schedules, students must cross-reference announcements at Room B-301."}
                            </p>
                        </section>

                        {/* Section 9 */}
                        <section id="sec-9" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "BAGIAN 9" : "PART 9"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Hukum yang Berlaku & Penyelesaian Sengketa" : "Governing Law & Dispute Resolution"}
                                </h2>
                            </div>
                            <p>
                                {isId
                                    ? "Ketentuan Penggunaan ini diatur dan ditafsirkan berdasarkan Hukum Negara Republik Indonesia (termasuk UU ITE, UU Hak Cipta, dan UU PDP). Segala perselisihan yang timbul sehubungan dengan penggunaan situs ini diutamakan untuk diselesaikan melalui musyawarah mufakat secara kekeluargaan di lingkungan civitas akademika Institut Teknologi Sepuluh Nopember, Surabaya."
                                    : "These Terms of Use are governed by the Laws of the Republic of Indonesia (including the ITE Law, Copyright Law, and PDP Law). Any dispute arising out of or in connection with this website shall be settled amicably through academic mediation within Institut Teknologi Sepuluh Nopember, Surabaya."}
                            </p>
                        </section>

                        {/* Section 10 */}
                        <section id="sec-10" tabIndex={-1} className="scroll-mt-28 space-y-4">
                            <div className="legal-section-heading">
                                <span className="text-xs font-mono font-bold text-[var(--tnl-tan-text)] uppercase">{isId ? "BAGIAN 10" : "PART 10"}</span>
                                <h2 className="tnl-h3 font-bold tracking-tight text-[var(--tnl-heading)]">
                                    {isId ? "Kontak Hukum & Administrasi Laboratorium" : "Legal & Administrative Inquiries"}
                                </h2>
                            </div>
                            <p>
                                {isId ? (
                                    <>
                                        Apabila Anda memiliki pertanyaan, klarifikasi hak cipta modul, atau kebutuhan perizinan resmi terkait Ketentuan Penggunaan ini, silakan hubungi:
                                    </>
                                ) : (
                                    <>
                                        For inquiries, copyright permissions, or administrative clarifications regarding these Terms of Use, please reach out to:
                                    </>
                                )}
                            </p>
                            <div className="legal-note p-5 space-y-2 text-xs">
                                <p className="font-bold text-[var(--tnl-heading)]">
                                    {isId ? "Laboratorium Jaringan Telekomunikasi (Ruang B-301)" : "Telecommunication Network Laboratory (Room B-301)"}
                                </p>
                                <p>
                                    {isId
                                        ? "Departemen Teknik Elektro, FTEIC - Institut Teknologi Sepuluh Nopember (ITS)"
                                        : "Department of Electrical Engineering, FTEIC — Institut Teknologi Sepuluh Nopember (ITS)"}
                                </p>
                                <p>
                                    {isId
                                        ? "Kampus ITS Sukolilo, Surabaya 60111, Jawa Timur, Indonesia"
                                        : "ITS Sukolilo Campus, Surabaya 60111, East Java, Indonesia"}
                                </p>
                                <p className="pt-2 text-xs font-mono text-[var(--tnl-tan-text)]">
                                    {isId ? "Email Resmi: " : "Official Email: "}
                                    <strong>{contactEmail}</strong>
                                    {" · "}
                                    {isId ? "Formulir Daring: " : "Online Form: "}
                                    <Link to="/contact" className="text-[var(--tnl-link)] underline underline-offset-4 hover:text-[var(--tnl-heading)]">labtnl.site/contact</Link>
                                </p>
                            </div>
                        </section>
                    </div>
                </div>
            </div>
            {cmsContent.blocks.length ? <BlockRenderer blocks={cmsContent.blocks} /> : null}
        </div>
    );
}

export default PrivacyPage;
