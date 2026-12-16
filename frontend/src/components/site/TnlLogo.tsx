import { cn } from "@/lib/utils/utils";
import { useLocale } from "@/lib/i18n/i18n";

export interface TnlLogoProps {
    variant?: "auto" | "light" | "dark" | "white" | "badge";
    size?: "xs" | "sm" | "md" | "lg" | "xl";
    className?: string;
    imgClassName?: string;
    alt?: string;
    priority?: boolean;
    width?: number;
    height?: number;
}

const SIZE_MAP = {
    xs: "h-6 w-6",
    sm: "h-8 w-8",
    md: "h-10 w-10",
    lg: "h-12 w-12",
    xl: "h-16 w-16",
};

const SIZE_PX: Record<keyof typeof SIZE_MAP, number> = {
    xs: 24,
    sm: 32,
    md: 40,
    lg: 48,
    xl: 64,
};

export function TnlLogo({
    variant = "auto",
    size = "md",
    className,
    imgClassName,
    alt,
    priority = false,
    width,
    height,
}: TnlLogoProps) {
    const { locale } = useLocale();
    const resolvedAlt = alt ?? (locale === "id"
        ? "Logo Laboratorium Jaringan Telekomunikasi ITS"
        : "Telecommunication Network Laboratory ITS Logo");
    const pxWidth = width ?? SIZE_PX[size];
    const pxHeight = height ?? SIZE_PX[size];
    if (variant === "auto") {
        return (
            <span
                className={cn(
                    "inline-flex shrink-0 items-center justify-center",
                    SIZE_MAP[size],
                    className
                )}
            >
                {/* Dark logo on light background (Light mode) */}
                <img
                    src="/assets/brand/tnl-logo-dark.svg"
                    alt={resolvedAlt}
                    width={pxWidth}
                    height={pxHeight}
                    className={cn("block dark:hidden h-full w-full object-contain", imgClassName)}
                    fetchPriority={priority ? "high" : "auto"}
                    loading={priority ? "eager" : "lazy"}
                />
                {/* White logo on dark background (Dark mode) */}
                <img
                    src="/assets/brand/tnl-logo-white.svg"
                    alt={resolvedAlt}
                    width={pxWidth}
                    height={pxHeight}
                    className={cn("hidden dark:block h-full w-full object-contain", imgClassName)}
                    fetchPriority={priority ? "high" : "auto"}
                    loading={priority ? "eager" : "lazy"}
                />
            </span>
        );
    }

    const src =
        variant === "dark"
            ? "/assets/brand/tnl-logo-dark.svg"
            : variant === "badge"
              ? "/assets/brand/tnl-logo-badge.png"
              : "/assets/brand/tnl-logo-white.svg"; // "light" or "white"

    return (
        <span
            className={cn(
                "inline-flex shrink-0 items-center justify-center",
                SIZE_MAP[size],
                className
            )}
        >
            <img
                src={src}
                alt={resolvedAlt}
                width={pxWidth}
                height={pxHeight}
                className={cn("h-full w-full object-contain", imgClassName)}
                fetchPriority={priority ? "high" : "auto"}
                loading={priority ? "eager" : "lazy"}
            />
        </span>
    );
}

export default TnlLogo;
