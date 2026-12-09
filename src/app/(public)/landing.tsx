"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Lockup } from "@/components/brand/Logo";
import { Banner, Card, LinkButton } from "@/components/ui/basic";
import { StatusPath } from "@/components/ui/status";
import { Call112 } from "@/components/ui/sos";
import { backendConfigured } from "@/lib/env";

/** Interactive DEMO of what an alert looks like. Runs entirely in the page on made-up data; sends nothing. */
function LandingDemo() {
  const t = useTranslations("landing");
  const td = useTranslations("delivery");
  const [step, setStep] = useState(-1);
  useEffect(() => {
    if (step < 0 || step >= 4) return;
    const id = setTimeout(() => setStep((s) => s + 1), 1400);
    return () => clearTimeout(id);
  }, [step]);
  const steps = (["queued", "accepted", "delivered", "opened", "acknowledged"] as const).map((s) => ({ id: s, label: td(`step.${s}`) }));
  return (
    <Card className="border-2 border-marigold">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-display text-xl font-semibold">{t("title")}</h2>
        <span className="rounded bg-marigold px-2 py-0.5 text-sm font-bold text-[#1F1B3A]">DEMO</span>
      </div>
      <p className="mb-3 text-sm text-muted">{t("body")}</p>
      <div className="rounded-xl border border-line p-3" aria-live="polite">
        <p className="mb-2 font-semibold">{t("contact")}</p>
        <StatusPath steps={steps} current={Math.max(0, step)} />
        <p className="mt-3 text-sm">{step < 0 ? t("idle") : t(`state${Math.min(step, 4)}`)}</p>
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => setStep(0)} className="min-h-12 rounded-xl bg-ink px-4 font-semibold text-on-ink">{step < 0 ? t("start") : t("restart")}</button>
      </div>
    </Card>
  );
}

export default function Landing() {
  const t = useTranslations("landing");
  const router = useRouter();
  const noServer = !backendConfigured();
  // Without a server (GitHub Pages build, D31) the site opens straight into the app on this phone.
  useEffect(() => { if (noServer) router.replace("/device"); }, [noServer, router]);
  if (noServer) return <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4"><Lockup size={44} /><Call112 /></div>;
  return (
    <div className="flex flex-col gap-10">
      <section className="grid items-center gap-8 md:grid-cols-[1.2fr_1fr]">
        <div>
          <Lockup layout="horizontal" size={56} tagline />
          <h1 className="mt-6 font-display text-[2.25rem] font-semibold leading-tight">{t("headline")}</h1>
          <p className="mt-3 max-w-prose text-lg">{t("lead")}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <LinkButton href={backendConfigured() ? "/sign-in" : "/device"}>{t("getStarted")}</LinkButton>
            <LinkButton href="/how-it-works" variant="secondary">{t("howItWorks")}</LinkButton>
          </div>
          <div className="mt-6"><Banner tone="warn" title={t("supplementTitle")}>{t("supplementBody")} <Call112 compact className="ml-1 !min-h-10 !py-1" /></Banner></div>
        </div>
        <LandingDemo />
      </section>
      <section aria-labelledby="phases">
        <h2 id="phases" className="font-display text-2xl font-semibold">{t("phasesTitle")}</h2>
        <ol className="mt-4 grid gap-4 md:grid-cols-3">
          {(["before", "during", "after"] as const).map((k, i) => (
            <li key={k} className="relative rounded-xl border border-line bg-surface p-4">
              <span aria-hidden className="font-display text-3xl font-bold text-marigold-deep">{i + 1}</span>
              <h3 className="font-display text-lg font-semibold">{t(`${k}.title`)}</h3>
              <p className="mt-1 text-[0.95rem]">{t(`${k}.body`)}</p>
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby="honest" className="rounded-2xl bg-ink p-6 text-on-ink">
        <h2 id="honest" className="font-display text-2xl font-semibold">{t("honestTitle")}</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5">
          {["h1", "h2", "h3", "h4"].map((k) => <li key={k}>{t(`honest.${k}`)}</li>)}
        </ul>
        <Link href="/how-it-works" className="mt-4 inline-flex min-h-12 items-center font-semibold text-marigold underline underline-offset-4">{t("seeStatus")}</Link>
      </section>
    </div>
  );
}
