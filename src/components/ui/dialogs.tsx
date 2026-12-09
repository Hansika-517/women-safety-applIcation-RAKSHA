"use client";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Button } from "./basic";

export function ConfirmDialog({ open, onOpenChange, title, body, confirmLabel, onConfirm, tone = "primary", busy }:
  { open: boolean; onOpenChange: (o: boolean) => void; title: string; body: ReactNode; confirmLabel: string; onConfirm: () => void; tone?: "primary" | "alert" | "safe"; busy?: boolean }) {
  const t = useTranslations("common");
  return (
    <ModalOverlay isOpen={open} onOpenChange={onOpenChange} isDismissable className="fixed inset-0 z-[75] flex items-end justify-center bg-black/50 p-4 sm:items-center">
      <Modal className="w-full max-w-md rounded-2xl bg-surface p-5 text-ink shadow-xl">
        <Dialog role="alertdialog" className="outline-none">
          <Heading slot="title" className="font-display text-xl font-semibold">{title}</Heading>
          <div className="mt-2 text-[0.95rem]">{body}</div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>{t("cancel")}</Button>
            <Button variant={tone} onClick={onConfirm} disabled={busy}>{confirmLabel}</Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

export function BottomSheet({ open, onOpenChange, title, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; children: ReactNode }) {
  const t = useTranslations("common");
  return (
    <ModalOverlay isOpen={open} onOpenChange={onOpenChange} isDismissable className="fixed inset-0 z-[75] flex items-end justify-center bg-black/50">
      <Modal className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-ink shadow-xl">
        <Dialog className="outline-none">
          <div aria-hidden className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-line" />
          <div className="mb-3 flex items-center justify-between gap-2">
            <Heading slot="title" className="font-display text-xl font-semibold">{title}</Heading>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>{t("close")}</Button>
          </div>
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** PIN entry used to end an SOS, cancel a journey or confirm sensitive actions. */
export function PinDialog({ open, onOpenChange, title, body, onSubmit, error, busy, allowNoPin }:
  { open: boolean; onOpenChange: (o: boolean) => void; title: string; body?: ReactNode; onSubmit: (pin: string | null) => void; error?: string | null; busy?: boolean; allowNoPin?: boolean }) {
  const t = useTranslations("pin");
  const tc = useTranslations("common");
  const [pin, setPin] = useState("");
  return (
    <ModalOverlay isOpen={open} onOpenChange={(o) => { setPin(""); onOpenChange(o); }} isDismissable className="fixed inset-0 z-[75] flex items-end justify-center bg-black/50 p-4 sm:items-center">
      <Modal className="w-full max-w-sm rounded-2xl bg-surface p-5 text-ink shadow-xl">
        <Dialog className="outline-none">
          <Heading slot="title" className="font-display text-xl font-semibold">{title}</Heading>
          {body && <div className="mt-2 text-[0.95rem]">{body}</div>}
          <form className="mt-4 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); onSubmit(allowNoPin ? null : pin); setPin(""); }}>
            {!allowNoPin && (
              <>
                <label htmlFor="pin-input" className="font-semibold">{t("label")}</label>
                <input id="pin-input" inputMode="numeric" autoComplete="off" pattern="[0-9]*" maxLength={8} value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} autoFocus
                  className="min-h-14 rounded-xl border-2 border-line bg-surface px-3 text-center font-display text-2xl tracking-[0.5em]" type="password" />
              </>
            )}
            {error && <p role="alert" className="font-semibold text-alert-text">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => onOpenChange(false)} className="min-h-12 rounded-xl border-2 border-ink px-5 font-semibold">{tc("cancel")}</button>
              <button type="submit" disabled={busy || (!allowNoPin && pin.length < 4)} className="min-h-12 rounded-xl bg-teal px-5 font-semibold text-white disabled:opacity-50 dark:text-paper">{t("confirm")}</button>
            </div>
          </form>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
