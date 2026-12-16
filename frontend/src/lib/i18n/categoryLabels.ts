// Canonical news categories: stable keys for testids and bilingual display labels.
// CMS data remains authoritative: filtering always uses the raw category value.

import type { Locale } from "@/lib/i18n/i18n";

type Category = { key: string; en: string; id: string };

const CATEGORIES: Category[] = [
    { key: "research", en: "Research", id: "Riset" },
    { key: "community-service", en: "Community Service", id: "Pengabdian Masyarakat" },
    { key: "training", en: "Training", id: "Pelatihan" },
    { key: "announcement", en: "Announcement", id: "Pengumuman" },
    { key: "publication", en: "Publication", id: "Publikasi" },
    { key: "blog", en: "Blog", id: "Blog" },
    { key: "activity-report", en: "Activity Report", id: "Laporan Kegiatan" },
    { key: "achievement", en: "Achievement", id: "Prestasi" },
];

function normalize(value: string): string {
    return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function canonical(category: string): Category | undefined {
    const needle = normalize(category);
    return CATEGORIES.find((entry) => normalize(entry.en) === needle || normalize(entry.id) === needle);
}

/** Display the Indonesian label for canonical categories; unknown labels stay untouched. */
export function localizeCategory(category: string, locale: Locale): string {
    const entry = canonical(category);
    if (!entry) return category;
    return locale === "id" ? entry.id : entry.en;
}

const EVENT_TYPE_LABELS: Record<string, { en: string; id: string }> = {
    training: { en: "TRAINING", id: "PELATIHAN" },
    recruitment: { en: "RECRUITMENT", id: "REKRUTMEN" },
    workshop: { en: "WORKSHOP", id: "LOKAKARYA" },
    practicum: { en: "PRACTICUM", id: "PRAKTIKUM" },
    social: { en: "SOCIAL", id: "SOSIAL" },
    open_house: { en: "OPEN HOUSE", id: "OPEN HOUSE" },
    seminar: { en: "SEMINAR", id: "SEMINAR" },
};

export function localizeEventType(rawType: string | undefined | null, locale: Locale): string {
    const raw = (rawType || "").trim().toLowerCase();
    if (!raw) return "";
    const hit = EVENT_TYPE_LABELS[raw];
    if (hit) return locale === "id" ? hit.id : hit.en;
    return raw.replace(/_/g, " ").toUpperCase();
}

const PUBLICATION_TYPE_LABELS: Record<string, { en: string; id: string }> = {
    journal: { en: "Journal", id: "Jurnal" },
    conference: { en: "Conference", id: "Konferensi" },
    workshop: { en: "Workshop", id: "Lokakarya" },
    thesis: { en: "Thesis", id: "Skripsi / Tesis" },
    book: { en: "Book Chapter", id: "Bab Buku" },
    dataset: { en: "Dataset", id: "Set Data" },
    preprint: { en: "Preprint", id: "Pracetak" },
};

export function localizePublicationType(rawType: string | undefined | null, locale: Locale): string {
    const raw = (rawType || "").trim();
    if (!raw) return "";
    const hit = PUBLICATION_TYPE_LABELS[raw.toLowerCase()];
    return hit ? (locale === "id" ? hit.id : hit.en) : raw;
}

const DIVISION_LABELS: Record<string, { en: string; id: string }> = {
    bph: { en: "BPH", id: "BPH" },
    academic: { en: "Academic", id: "Akademik" },
    academics: { en: "Academics", id: "Akademik" },
    research: { en: "Research", id: "Penelitian" },
    social: { en: "Social", id: "Sosial" },
    internal: { en: "Internal", id: "Internal" },
    external: { en: "External", id: "Eksternal" },
    coordinator: { en: "Coordinator", id: "Koordinator" },
    event: { en: "Event", id: "Acara" },
    events: { en: "Events", id: "Acara" },
    media: { en: "Media", id: "Media" },
};

export function localizeDivision(rawDivision: string | undefined | null, locale: Locale): string {
    const raw = (rawDivision || "").trim();
    if (!raw) return "";
    const hit = DIVISION_LABELS[raw.toLowerCase()];
    return hit ? (locale === "id" ? hit.id : hit.en) : raw;
}

const DAY_LABELS: Record<string, { en: string; id: string }> = {
    senin: { en: "Monday", id: "Senin" },
    monday: { en: "Monday", id: "Senin" },
    selasa: { en: "Tuesday", id: "Selasa" },
    tuesday: { en: "Tuesday", id: "Selasa" },
    rabu: { en: "Wednesday", id: "Rabu" },
    wednesday: { en: "Wednesday", id: "Rabu" },
    kamis: { en: "Thursday", id: "Kamis" },
    thursday: { en: "Thursday", id: "Kamis" },
    jumat: { en: "Friday", id: "Jumat" },
    friday: { en: "Friday", id: "Jumat" },
    sabtu: { en: "Saturday", id: "Sabtu" },
    saturday: { en: "Saturday", id: "Sabtu" },
    minggu: { en: "Sunday", id: "Minggu" },
    sunday: { en: "Sunday", id: "Minggu" },
};

export function localizeDay(rawDay: string | undefined | null, locale: Locale): string {
    const raw = (rawDay || "").trim();
    if (!raw) return "";
    const hit = DAY_LABELS[raw.toLowerCase()];
    return hit ? (locale === "id" ? hit.id : hit.en) : raw;
}

/** Stable testid slug; known categories keep their canonical key in both locales. */
export function categoryKey(category: string): string {
    const entry = canonical(category);
    const raw = entry?.key ?? category;
    return raw
        .normalize("NFKD")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}
