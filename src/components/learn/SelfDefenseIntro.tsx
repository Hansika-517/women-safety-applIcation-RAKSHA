"use client";
// First-time intro (D36): "Watch now" opens the cards; "Later" asks again the following day.
// It is a docked, non-modal sheet: it never covers the SOS button with a backdrop or traps focus,
// and it never appears on the first open, during an SOS, a countdown, a fake call or an overdue check-in.
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/basic";
import { Checkbox } from "@/components/ui/forms";
import { introDue, introLater, introWatched, loadIntro, saveIntro } from "@/lib/self-defense";

/** `dueAt`: a Safe Journey check-in time; the sheet never covers an overdue check-in. */
export function SelfDefenseIntro({ href, blocked, dueAt }: { href: string; blocked?: boolean; dueAt?: string }) {
  const t = useTranslations("selfDefense");
  const tc = useTranslations("common");
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [dontShow, setDontShow] = useState(false);

  // Remember the first open (no sheet then), and wait a moment after Home appears.
  const firstOpen = useRef(false);
  useEffect(() => {
    const s = loadIntro();
    if (s.firstOpenAt === undefined) { firstOpen.current = true; saveIntro({ ...s, firstOpenAt: Date.now() }); }
  }, []);
  useEffect(() => {
    const overdue = () => !!dueAt && Date.parse(dueAt) <= Date.now();
    const show = setTimeout(() => { if (!firstOpen.current && !blocked && !overdue() && introDue(loadIntro(), Date.now())) setOpen(true); }, 1500);
    const hide = setInterval(() => { if (overdue()) setOpen(false); }, 5000);
    return () => { clearTimeout(show); clearInterval(hide); };
  }, [blocked, dueAt]);

  if (!open || blocked) return null;
  const later = () => { saveIntro(introLater(loadIntro(), Date.now(), dontShow)); setOpen(false); };
  const watch = () => { saveIntro(introWatched({ ...loadIntro(), dontShow: dontShow || undefined })); setOpen(false); router.push(href); };

  return (
    <section aria-labelledby={id}
      className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-[35] mx-auto w-full max-w-lg rounded-t-3xl border border-line bg-surface p-4 shadow-[0_-8px_30px_rgba(0,0,0,0.18)] lg:inset-x-auto lg:bottom-6 lg:right-6 lg:max-w-sm lg:rounded-3xl">
      <div aria-hidden className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-line lg:hidden" />
      <div className="flex items-start justify-between gap-2">
        <h2 id={id} className="font-display text-lg font-semibold">{t("introTitle")}</h2>
        <button type="button" onClick={later} aria-label={tc("close")} className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xl hover:bg-surface-2"><span aria-hidden>×</span></button>
      </div>
      <p className="mt-1 text-[0.95rem]">{t("introBody")}</p>
      <div className="mt-2"><Checkbox label={t("dontShow")} checked={dontShow} onChange={(e) => setDontShow(e.target.checked)} /></div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={later}>{t("later")}</Button>
        <Button onClick={watch}>{t("watchNow")}</Button>
      </div>
      <p className="mt-2 text-xs text-muted">{t("laterHint")}</p>
    </section>
  );
}
