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
