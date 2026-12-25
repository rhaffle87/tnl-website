import { useRef, useState } from "react";
import { Check, ChevronRight } from "lucide-react";

const THUMB_SIZE = 40;
const PADDING = 3;
const CONFIRM_THRESHOLD = 0.88;

export function SlideToConfirm({
    label,
    confirmedLabel,
    disabled = false,
    onConfirm,
    testId = "slide-to-confirm",
}: {
    label: string;
    confirmedLabel: string;
    disabled?: boolean;
    onConfirm: () => void;
    testId?: string;
}) {
    const railRef = useRef<HTMLDivElement>(null);
    const draggingRef = useRef(false);
    const startXRef = useRef(0);
    const maxTravelRef = useRef(1);
    const [progress, setProgress] = useState(0);
    const [maxTravel, setMaxTravel] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const [confirmed, setConfirmed] = useState(false);

    const measureMaxTravel = () => {
        const width = railRef.current?.getBoundingClientRect().width ?? 240;
        const measured = Math.max(1, width - THUMB_SIZE - PADDING * 2);
        maxTravelRef.current = measured;
        setMaxTravel(measured);
        return measured;
    };

    const complete = () => {
        setConfirmed(true);
        setProgress(1);
        setIsDragging(false);
        onConfirm();
    };

    return (
        <div
            ref={railRef}
            className="tnl-slide-confirm"
            data-confirmed={confirmed ? "true" : "false"}
            data-testid={testId}
        >
            <div
                className="tnl-slide-confirm-fill"
                style={{ width: `${Math.round(progress * 100)}%` }}
                aria-hidden="true"
            />
            <span className="tnl-slide-confirm-label" aria-hidden="true">
                {confirmed ? confirmedLabel : label}
            </span>
            <button
                type="button"
                role="slider"
                aria-label={label}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}
                disabled={disabled || confirmed}
                className="tnl-slide-confirm-thumb"
                style={{
                    transform: `translateX(${progress * maxTravel}px)`,
                    transition: isDragging ? "none" : "transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)",
                }}
                onPointerDown={(e) => {
                    if (disabled || confirmed) return;
                    draggingRef.current = true;
                    setIsDragging(true);
                    startXRef.current = e.clientX - progress * measureMaxTravel();
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                }}
                onPointerMove={(e) => {
                    if (!draggingRef.current || disabled || confirmed) return;
                    const next = Math.min(1, Math.max(0, (e.clientX - startXRef.current) / maxTravelRef.current));
                    setProgress(next);
                }}
                onPointerUp={() => {
                    if (!draggingRef.current) return;
                    draggingRef.current = false;
                    setIsDragging(false);
                    if (progress >= CONFIRM_THRESHOLD) complete();
                    else setProgress(0);
                }}
                onPointerCancel={() => {
                    draggingRef.current = false;
                    setIsDragging(false);
                    if (!confirmed) setProgress(0);
                }}
                onKeyDown={(e) => {
                    if (disabled || confirmed) return;
                    if (e.key === "ArrowRight") {
                        e.preventDefault();
                        measureMaxTravel();
                        const next = Math.min(1, progress + 0.25);
                        if (next >= CONFIRM_THRESHOLD) complete();
                        else setProgress(next);
                    } else if (e.key === "End" || e.key === "Enter") {
                        e.preventDefault();
                        measureMaxTravel();
                        complete();
                    } else if (e.key === "ArrowLeft" || e.key === "Home") {
                        e.preventDefault();
                        setProgress(0);
                    }
                }}
                data-testid={`${testId}-thumb`}
            >
                {confirmed ? <Check className="h-4 w-4" aria-hidden="true" /> : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
            </button>
        </div>
    );
}
