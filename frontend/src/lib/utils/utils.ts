import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function apiHref(path: string, basePath = import.meta.env.BASE_URL): string {
  const base = (basePath || "/").replace(/\/+$/, "");
  return `${base}/api${path.startsWith("/") ? path : `/${path}`}`;
}

export function formatErrorDetail(body: unknown, fallback: string): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (detail && typeof detail === "object" && typeof (detail as { message?: unknown }).message === "string") {
    return (detail as { message: string }).message;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { loc?: unknown[]; msg?: unknown } | undefined;
    if (first && typeof first.msg === "string") {
      const loc = Array.isArray(first.loc) && first.loc.length > 0 ? String(first.loc[first.loc.length - 1]) : "Field";
      return `${loc}: ${first.msg}`;
    }
  }
  return fallback;
}

export function formatDate(value: string | null | undefined, locale: "en" | "id" = "en"): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(locale === "id" ? "id-ID" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    // Keep date-only and midnight-UTC CMS values on their calendar day in every viewer timezone.
    ...(/^\d{4}-\d{2}-\d{2}(?:T00:00:00(?:\.0+)?(?:Z|\+00:00))?$/i.test(value) ? { timeZone: "UTC" } : {}),
  });
}
