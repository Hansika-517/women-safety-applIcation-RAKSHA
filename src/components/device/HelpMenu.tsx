"use client";
// The Help (?) button in the phone app's header opens a small menu: self-defense moves and how RAKSHA works.
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Icon } from "./Icon";

export function HelpMenu() {
  const t = useTranslations("device");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    box.current?.querySelector("a")?.focus();
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const item = "flex min-h-12 items-center gap-3 rounded-xl px-3 font-semibold hover:bg-surface-2 focus-visible:bg-surface-2";
  return (
    <div ref={box} className="relative">
      <button ref={btn} type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id} aria-label={t("helpMenu")}
        className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-surface"><Icon name="help" /></button>
      {open && (
        <ul id={id} className="absolute right-0 top-14 z-40 w-64 rounded-2xl border border-line bg-surface p-2 shadow-xl">
          <li><Link href="/device/self-defense" onClick={() => setOpen(false)} className={item}><Icon name="shield" className="h-5 w-5" />{t("selfDefense")}</Link></li>
          <li><Link href="/how-it-works" onClick={() => setOpen(false)} className={item}><Icon name="help" className="h-5 w-5" />{t("help")}</Link></li>
        </ul>
      )}
    </div>
  );
}
