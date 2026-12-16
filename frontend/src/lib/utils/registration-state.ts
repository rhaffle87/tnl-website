import type { LabEvent } from "@/lib/types/types";

function formatShortDate(value: string | null | undefined, locale: "en" | "id" = "en"): string {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString(locale === "id" ? "id-ID" : "en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        ...(/^\d{4}-\d{2}-\d{2}(?:T00:00:00(?:\.0+)?(?:Z|\+00:00))?$/i.test(value) ? { timeZone: "UTC" } : {}),
    });
}

export function getRegistrationState(
    event: Pick<
        LabEvent,
        | "registration_unavailable"
        | "registration_state"
        | "is_full"
        | "reg_status"
        | "closed_reason"
        | "waitlist_open"
        | "is_deadline_passed"
        | "registration_closed"
    >,
) {
    if (event.registration_unavailable) return { full: false, closed: true, waitlist: false };
    if (event.registration_state) {
        const full = event.registration_state === "full";
        const waitlist = full && event.waitlist_open === true;
        return { full, closed: event.registration_state !== "open" && !waitlist, waitlist };
    }
    const full = Boolean(event.is_full || event.reg_status === "full" || event.closed_reason === "full");
    const explicitlyClosed = Boolean(
        event.is_deadline_passed ||
        ["deadline", "closed", "past", "upcoming"].includes(event.closed_reason ?? "") ||
        ["closed", "past", "upcoming"].includes(event.reg_status ?? ""),
    );
    const waitlistAllowed = full && event.waitlist_open === true && !explicitlyClosed;
    const closed =
        explicitlyClosed || (Boolean(event.registration_closed) && !waitlistAllowed) || (full && event.waitlist_open === false);
    return { full, closed, waitlist: full && !closed };
}

export function getRegistrationCopy(event: LabEvent, locale: "en" | "id") {
    if (event.registration_unavailable) {
        return {
            label: locale === "id" ? "Pendaftaran Sementara Tidak Tersedia" : "Registration Temporarily Unavailable",
            note: locale === "id" ? "Silakan coba lagi beberapa saat lagi." : "Please try again shortly.",
        };
    }
    const { full, closed, waitlist } = getRegistrationState(event);
    const legacyClosure =
        !event.registration_state &&
        Boolean(
            event.is_deadline_passed ||
            ["closed", "past"].includes(event.reg_status ?? "") ||
            ["deadline", "closed", "past"].includes(event.closed_reason ?? ""),
        );
    const notYetOpen =
        event.registration_state === "not_yet_open" ||
        (!event.registration_state && !legacyClosure && (event.reg_status === "upcoming" || event.closed_reason === "upcoming"));
    if (notYetOpen) {
        const date = formatShortDate(event.reg_open_date, locale);
        return {
            label: locale === "id" ? "Pendaftaran Belum Dibuka" : "Registration Not Yet Open",
            note: date
                ? locale === "id"
                    ? `Pendaftaran dibuka pada ${date}.`
                    : `Registration opens on ${date}.`
                : locale === "id"
                  ? "Pendaftaran akan segera dibuka."
                  : "Registration opens soon.",
        };
    }
    if (waitlist) {
        return {
            label: locale === "id" ? "Daftar Tunggu" : "Join Waitlist",
            note: locale === "id" ? "Kuota penuh; pendaftaran daftar tunggu dibuka." : "The event is full, but the waitlist is open.",
        };
    }
    if (closed && full && !legacyClosure) {
        return {
            label: locale === "id" ? "Kuota Penuh" : "Capacity Full",
            note: locale === "id" ? "Kuota peserta telah terpenuhi." : "Capacity is full.",
        };
    }
    if (closed) {
        return {
            label: locale === "id" ? "Pendaftaran Ditutup" : "Registration Closed",
            note: locale === "id" ? "Pendaftaran untuk program ini telah ditutup." : "Registration for this programme has closed.",
        };
    }
    return { label: locale === "id" ? "Daftar sekarang" : "Register now", note: "" };
}
