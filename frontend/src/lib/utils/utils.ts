import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function apiHref(path: string, basePath = import.meta.env.BASE_URL): string {
  const base = (basePath || "/").replace(/\/+$/, "");
  return `${base}/api${path.startsWith("/") ? path : `/${path}`}`;
}
