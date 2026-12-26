import { Fragment, useRef, useState, type HTMLAttributeAnchorTarget } from "react";
import { Menu } from "@base-ui/react/menu";
import { ChevronDown, MoreHorizontal, Plus, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAdminT } from "@/lib/i18n/admin-i18n";
import { SlideToConfirm } from "@/components/admin/SlideToConfirm";

export const ADMIN_ACTION_BUTTON_CLASS = "tnl-btn tnl-btn-outline h-11 min-h-11 px-3 text-sm";

export type AdminAction = {
    id: string;
    label: string;
    hint?: string;
    icon?: LucideIcon;
    to?: string;
    href?: string;
    target?: HTMLAttributeAnchorTarget;
    rel?: string;
    download?: string | boolean;
    disabled?: boolean;
    busy?: boolean;
    danger?: boolean;
    separatorBefore?: boolean;
    onSelect?: () => void | Promise<unknown>;
    confirm?: { question: string; confirmLabel: string };
    testId?: string;
};

export function AdminActionMenu({ label, items, testId, primary = false, iconOnly = false, disabled = false }: {
    label: string;
    items: AdminAction[];
    testId: string;
    primary?: boolean;
    iconOnly?: boolean;
    disabled?: boolean;
}) {
    const t = useAdminT();
    const triggerRef = useRef<HTMLButtonElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const pendingRef = useRef(false);
    // Lists may contain hundreds of menus. Avoid initializing a closed dialog's
    // context/effects for every row; once used, keep it mounted for focus return.
    const [confirmationReady, setConfirmationReady] = useState(false);
    const [confirmation, setConfirmation] = useState<AdminAction | null>(null);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");
    const [slideResetKey, setSlideResetKey] = useState(0);
    const currentAction = confirmation ? items.find((item) => item.id === confirmation.id) : undefined;
    const confirmationUnavailable = disabled || !currentAction?.confirm || currentAction.disabled || currentAction.busy;

    if (!items.length) return null;

    async function accept() {
        if (!currentAction?.confirm || confirmationUnavailable || pendingRef.current) return;
        pendingRef.current = true;
        setPending(true);
        setError("");
        try {
            // Parent form values can change while a confirmation is open.
            await currentAction.onSelect?.();
            setConfirmation(null);
        } catch {
            setError(t("adminActionFailed"));
            setSlideResetKey((prev) => prev + 1);
        } finally {
            pendingRef.current = false;
            setPending(false);
        }
    }

    return (
        <>
            <Menu.Root modal={false}>
                <Menu.Trigger
                    ref={triggerRef}
                    disabled={disabled || pending}
                    aria-label={label}
                    className={`tnl-btn ${primary ? "tnl-btn-primary" : "tnl-btn-outline"} h-11 min-h-11 ${iconOnly ? "w-11 min-w-11 px-0" : "px-3"} text-sm`}
                    data-testid={testId}
                >
                    {iconOnly ? <MoreHorizontal className="h-4 w-4" aria-hidden="true" /> : <>
                        {primary ? <Plus className="h-4 w-4" aria-hidden="true" /> : null}
                        {label}
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    </>}
                </Menu.Trigger>
                <Menu.Portal>
                    <Menu.Positioner align="end" sideOffset={6} collisionPadding={8} positionMethod="fixed" className="z-[80]">
                        <Menu.Popup
                            finalFocus={confirmation ? false : undefined}
                            aria-label={label}
                            className="max-h-[var(--available-height)] min-w-60 w-max max-w-[min(24rem,calc(100vw-1rem))] overflow-y-auto rounded-lg border border-[var(--tnl-border)] bg-[var(--card)] p-1 shadow-lg"
                            data-testid={`${testId}-menu`}
                        >
                            {items.map((item, index) => {
                                const Icon = item.icon;
                                const className = `flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm ${item.danger ? "text-[var(--tnl-danger)]" : "text-[var(--tnl-heading)]"} data-[highlighted]:bg-[var(--accent)] data-[disabled]:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--tnl-link)]`;
                                const content = <>{Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}<span className="min-w-0 break-words">{item.label}</span>{item.hint ? <span className="ml-auto shrink-0 text-xs text-[var(--tnl-tan-text)]">{item.hint}</span> : null}</>;
                                return (
                                    <Fragment key={item.id}>
                                        {item.separatorBefore && index > 0 ? <Menu.Separator className="my-1 border-t border-[var(--tnl-border)]" /> : null}
                                        {(item.to || item.href) && !item.disabled && !item.busy ? (
                                            <Menu.LinkItem
                                                render={item.to ? <Link to={item.to} /> : undefined}
                                                href={item.href}
                                                target={item.target}
                                                rel={item.rel}
                                                download={item.download}
                                                closeOnClick
                                                label={item.label}
                                                className={className}
                                                data-testid={item.testId}
                                            >{content}</Menu.LinkItem>
                                        ) : (
                                            <Menu.Item
                                                disabled={item.disabled || item.busy}
                                                aria-busy={item.busy || undefined}
                                                label={item.label}
                                                className={className}
                                                data-testid={item.testId}
                                                onClick={async () => {
                                                    setError("");
                                                    if (item.confirm) {
                                                        setConfirmationReady(true);
                                                        setConfirmation(item);
                                                    }
                                                    else {
                                                        try {
                                                            await item.onSelect?.();
                                                        } catch {
                                                            toast.error(t("adminActionFailed"));
                                                        }
                                                    }
                                                }}
                                            >{content}</Menu.Item>
                                        )}
                                    </Fragment>
                                );
                            })}
                        </Menu.Popup>
                    </Menu.Positioner>
                </Menu.Portal>
            </Menu.Root>
            {confirmationReady ? <Dialog open={Boolean(confirmation)} disablePointerDismissal onOpenChange={(open) => {
                if (!open && !pendingRef.current) setConfirmation(null);
            }}>
                <DialogContent size="md" showCloseButton={false} initialFocus={cancelRef} finalFocus={triggerRef}>
                    <DialogHeader>
                        <DialogTitle>{confirmation?.label}</DialogTitle>
                        <DialogDescription>{confirmation?.confirm?.question}</DialogDescription>
                    </DialogHeader>
                    {error ? <p role="alert" className="text-sm text-[var(--tnl-danger)]">{error}</p> : null}
                    {confirmation?.danger ? (
                        <div className="pt-1">
                            <p className="mb-1.5 text-xs font-medium text-[var(--tnl-tan-text)]">{t("adminSlideToConfirm")}</p>
                            <SlideToConfirm
                                key={`${confirmation.id}-${slideResetKey}`}
                                label={confirmation.confirm?.confirmLabel || t("adminSlideToConfirm")}
                                confirmedLabel={t("adminSlideConfirmed")}
                                disabled={pending || confirmationUnavailable}
                                onConfirm={() => void accept()}
                                testId={`${confirmation?.testId ?? confirmation?.id}-slide`}
                            />
                        </div>
                    ) : null}
                    <DialogFooter>
                        <button ref={cancelRef} type="button" disabled={pending} onClick={() => setConfirmation(null)} className={ADMIN_ACTION_BUTTON_CLASS} data-testid={`${confirmation?.testId ?? confirmation?.id}-cancel`}>
                            {t("adminCancel")}
                        </button>
                        {!confirmation?.danger ? (
                            <button
                                type="button"
                                disabled={pending || confirmationUnavailable}
                                aria-busy={pending}
                                onClick={() => void accept()}
                                className="tnl-btn h-11 min-h-11 bg-[var(--tnl-green)] px-3 text-sm font-semibold text-[var(--primary-foreground)] disabled:opacity-50"
                                data-testid={`${confirmation?.testId ?? confirmation?.id}-confirm`}
                            >
                                {pending ? t("adminWorking") : confirmation?.confirm?.confirmLabel}
                            </button>
                        ) : null}
                    </DialogFooter>
                </DialogContent>
            </Dialog> : null}
        </>
    );
}
