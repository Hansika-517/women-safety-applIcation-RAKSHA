"use client";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

/** The dominant SOS control. Tap mode: one tap starts the countdown. Hold mode: press for 1.5 s. */
export function SOSButton({ onTrigger, mode = "tap", size = 192, disabled, label }:
  { onTrigger: () => void; mode?: "tap" | "hold"; size?: number; disabled?: boolean; label?: string }) {
  const t = useTranslations("sos");
  const [holding, setHolding] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const HOLD_MS = 1500;
  const stop = () => { if (timer.current) clearInterval(timer.current); timer.current = null; setHolding(0); };
  useEffect(() => stop, []);
  const startHold = () => {
    if (mode !== "hold" || disabled) return;
    const t0 = Date.now();
    timer.current = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / HOLD_MS);
      setHolding(p);
      if (p >= 1) { stop(); navigator.vibrate?.(60); onTrigger(); }
    }, 50);
  };
  return (
    <button type="button" disabled={disabled}
      aria-label={label}
      onClick={mode === "tap" ? () => { navigator.vibrate?.(40); onTrigger(); } : undefined}
      onPointerDown={startHold} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={(e) => { if (mode === "hold" && (e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); startHold(); } }}
      onKeyUp={(e) => { if (mode === "hold" && (e.key === "Enter" || e.key === " ")) stop(); }}
      style={{ width: size, height: size }}
      className="pulse-ring relative flex shrink-0 select-none flex-col items-center justify-center rounded-full bg-alert text-on-alert shadow-lg touch-manipulation disabled:opacity-60">
      <span className="font-display text-[2.6rem] font-bold leading-none tracking-wide">SOS</span>
      <span className="mt-2 px-6 text-center text-sm font-semibold">{mode === "hold" ? t("holdHint") : t("tapHint")}</span>
      {!label && <span className="sr-only"> {mode === "hold" ? t("buttonHoldAria") : t("buttonTapAria")}</span>}
      {holding > 0 && (
        <svg aria-hidden className="absolute inset-0" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="47" fill="none" stroke="white" strokeWidth="4" strokeDasharray={`${holding * 295} 300`} transform="rotate(-90 50 50)" />
        </svg>
      )}
    </button>
  );
}

/** Call 112: always one tap, works signed out and offline. Opens the dialer; RAKSHA cannot confirm a call. */
export function Call112({ className = "", compact = false }: { className?: string; compact?: boolean }) {
  const t = useTranslations("sos");
  return (
    <a href="tel:112" className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-alert bg-surface px-4 py-3 font-bold text-alert-text ${className}`}>
      <span aria-hidden>☎</span>{compact ? "112" : t("call112")}
    </a>
  );
}
