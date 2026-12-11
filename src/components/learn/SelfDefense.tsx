"use client";
// Swipeable self-defense cards (D36). Native scroll-snap does the swiping, so touch, trackpad and
// mouse all work; buttons, dots and the arrow keys move between cards for keyboard and screen readers.
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { STEPS, TECHNIQUES } from "@/lib/self-defense";
import { Illustration } from "./Illustration";

export function SelfDefenseCarousel() {
  const t = useTranslations("selfDefense");
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  const go = useCallback((i: number) => {
    const el = track.current;
    const card = el?.children[Math.max(0, Math.min(TECHNIQUES.length - 1, i))] as HTMLElement | undefined;
    if (!el || !card) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: card.offsetLeft - (el.clientWidth - card.clientWidth) / 2, behavior: reduce ? "auto" : "smooth" });
  }, []);

  // The card nearest the centre of the track is the current one.
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const onScroll = () => {
      const mid = el.scrollLeft + el.clientWidth / 2;
      let best = 0, dist = Infinity;
      [...el.children].forEach((c, i) => { const h = c as HTMLElement; const d = Math.abs(h.offsetLeft + h.clientWidth / 2 - mid); if (d < dist) { dist = d; best = i; } });
      setIndex(best);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); go(index + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(index - 1); }
  };

  return (
    <section aria-roledescription={t("carousel")} aria-label={t("carouselLabel")} className="flex flex-col gap-3">
      <div ref={track} tabIndex={0} onKeyDown={onKey} aria-label={t("swipeHint")}
        className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 outline-none [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-ink [&::-webkit-scrollbar]:hidden">
        {TECHNIQUES.map((id, i) => (
          <div key={id} role="group" aria-roledescription={t("slide")} aria-label={t("slideOf", { n: String(i + 1), total: String(TECHNIQUES.length), title: t(`${id}.title`) })}
            className="flex w-[86%] max-w-md shrink-0 snap-center flex-col gap-3 rounded-3xl border border-line bg-surface p-4 shadow-sm">
            <Illustration id={id} playing={i === index} label={t(`${id}.alt`)} />
            <h2 className="font-display text-xl font-semibold">{t(`${id}.title`)}</h2>
            <ol className="flex flex-col gap-2">
              {Array.from({ length: STEPS[id] }, (_, s) => (
                <li key={s} className="flex gap-3">
                  <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-soft text-sm font-bold text-teal">{s + 1}</span>
                  <span className="pt-0.5">{t(`${id}.s${s + 1}`)}</span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-center gap-3">
        <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label={t("prev")}
          className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-surface text-xl disabled:opacity-40"><span aria-hidden>‹</span></button>
        <ul className="flex gap-1">
          {TECHNIQUES.map((id, i) => (
            <li key={id}>
              <button type="button" onClick={() => go(i)} aria-label={t("show", { title: t(`${id}.title`) })} aria-current={i === index ? "true" : undefined}
                className="flex h-12 w-8 items-center justify-center">
                <span aria-hidden className={`block h-2.5 rounded-full transition-all ${i === index ? "w-6 bg-ink" : "w-2.5 bg-line"}`} />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => go(index + 1)} disabled={index === TECHNIQUES.length - 1} aria-label={t("next")}
          className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-surface text-xl disabled:opacity-40"><span aria-hidden>›</span></button>
      </div>
      <p className="sr-only" aria-live="polite">{t("position", { n: String(index + 1), total: String(TECHNIQUES.length), title: t(`${TECHNIQUES[index]}.title`) })}</p>
    </section>
  );
}

/** The whole Self-defense section: carousel plus the safety notes. Used on the website and in the phone app. */
export function SelfDefenseSection() {
  const t = useTranslations("selfDefense");
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="font-display text-3xl font-bold">{t("title")}</h1>
        <p className="mt-1 text-muted">{t("lead")}</p>
      </div>
      <SelfDefenseCarousel />
      <section aria-labelledby="sd-safety" className="rounded-2xl border border-line bg-surface-2 p-4">
        <h2 id="sd-safety" className="font-semibold">{t("safetyTitle")}</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[0.95rem]">
          <li>{t("safety1")}</li>
          <li>{t("safety2")}</li>
          <li>{t("safety3")}</li>
        </ul>
        <a href="tel:112" className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-xl border-2 border-alert px-4 font-bold text-alert-text">{t("call112")}</a>
      </section>
      <p className="text-sm text-muted">{t("offline")}</p>
    </div>
  );
}
