import { m, useReducedMotion } from "motion/react";
import { SIGNAL_EASE } from "@/lib/motion/presets";

export function PublicRequestError({
  onRetry,
  retrying = false,
  locale,
  testId,
  stale = false,
}: {
  onRetry: () => void;
  retrying?: boolean;
  locale: "en" | "id";
  testId: string;
  stale?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <m.div
      role="alert"
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.24, ease: SIGNAL_EASE }}
      className="flex flex-col items-start gap-3 rounded-xl border border-[var(--tnl-border)] bg-[var(--tnl-surface)] p-5 sm:flex-row sm:items-center sm:justify-between"
      data-testid={testId}
    >
      <p className="text-sm text-[var(--tnl-body)]">
        {stale
          ? locale === "id"
            ? "Pembaruan gagal. Konten terakhir yang tersedia masih ditampilkan."
            : "The update failed. The last available content is still shown."
          : locale === "id"
            ? "Konten tidak dapat dimuat. Periksa koneksi Anda lalu coba lagi."
            : "Content could not be loaded. Check your connection and try again."}
      </p>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="tnl-btn tnl-btn-outline min-h-[44px] shrink-0"
        data-testid={`${testId}-retry`}
      >
        {retrying
          ? locale === "id" ? "Mencoba..." : "Retrying..."
          : locale === "id" ? "Coba lagi" : "Try again"}
      </button>
    </m.div>
  );
}
