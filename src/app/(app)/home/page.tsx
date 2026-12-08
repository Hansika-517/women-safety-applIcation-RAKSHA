"use client";
import { Suspense, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { PageTitle, Banner, LinkButton } from "@/components/ui/basic";
import { SOSButton, Call112 } from "@/components/ui/sos";
import { useSos } from "@/components/app/SosController";
import { VoiceButton } from "@/components/app/Voice";
import { DialList } from "@/app/(public)/emergency/emergency";
import { useAuth } from "@/components/providers/Auth";
import { useAsync, useOnline, usePoll } from "@/lib/hooks";
import { rpc, supabase } from "@/lib/supabase";
import { readinessChecks, type ReadinessData } from "@/lib/readiness";
import { permissionState } from "@/lib/location";
import { pushSupported } from "@/lib/push";

function HomeInner() {
  const t = useTranslations("home");
  const { trigger } = useSos();
  const { prefs, profile } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const online = useOnline();
  const fired = useRef(false);
  const current = usePoll(() => rpc<{ id: string } | null>("incident_current"), 15000);
  const journey = usePoll(async () => supabase().from("journeys").select("id,status,due_at").in("status", ["active", "overdue"]).maybeSingle().then((r) => r.data), 30000);
  const ready = useAsync(async () => {
    const d = await rpc<ReadinessData>("readiness");
    return readinessChecks(d, { location: await permissionState(), online: navigator.onLine, push: pushSupported() });
  });

  // App shortcut: /home?sos=1 opens the cancellable countdown. No personal data before sign-in (AppShell).
  useEffect(() => {
    if (params.get("sos") === "1" && !fired.current) { fired.current = true; trigger("button"); router.replace("/home"); }
  }, [params, trigger, router]);

  const failing = ready.data?.filter((c) => !c.ok && c.severity !== "nice") ?? [];
  const a11y = !!prefs?.accessibility_mode;

  if (a11y) {
    // M6e simplified Home: four very large actions, simple language, fewer steps.
    return (
      <div className="flex flex-col items-center gap-5">
        <PageTitle title={t("title")} />
        {current.data?.id && <LinkButton href={`/sos/${current.data.id}`} variant="alert" className="w-full !min-h-20 text-xl">{t("activeOpen")}</LinkButton>}
        <SOSButton onTrigger={() => trigger("button")} mode={prefs?.trigger_style ?? "tap"} size={260} />
        <a href="tel:112" className="flex min-h-20 w-full items-center justify-center rounded-2xl border-4 border-alert text-2xl font-bold text-alert-text">{t("a11y.call")}</a>
        <Link href="/share" className="flex min-h-20 w-full items-center justify-center rounded-2xl bg-ink text-2xl font-bold text-on-ink">{t("a11y.share")}</Link>
        <Link href={current.data?.id ? `/sos/${current.data.id}?safe=1` : "/home"} aria-disabled={!current.data?.id}
          className={`flex min-h-20 w-full items-center justify-center rounded-2xl text-2xl font-bold ${current.data?.id ? "bg-teal text-white" : "border-2 border-line text-muted"}`}>
          {current.data?.id ? t("a11y.safe") : t("a11y.noAlert")}</Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title={t("title")} />
      <h1 className="sr-only">{t("title")}</h1>
      {current.data?.id && (
        <Banner tone="alert" role="alert" title={t("activeTitle")} action={<LinkButton href={`/sos/${current.data.id}`} variant="alert">{t("activeOpen")}</LinkButton>}>{t("activeBody")}</Banner>
      )}
      {!online && <Banner tone="warn" title={t("offlineTitle")}>{t("offlineBody")}</Banner>}
      <section aria-label={t("sosRegion")} className="flex flex-col items-center gap-4 pt-2">
        <p className="text-center text-lg">{profile?.display_name ? t("greeting", { name: profile.display_name }) : t("greetingNoName")}</p>
        <SOSButton onTrigger={() => trigger("button")} mode={prefs?.trigger_style ?? "tap"} size={208} />
        <p className="max-w-xs text-center text-sm text-muted">{prefs?.trigger_style === "hold" ? t("sosHintHold", { n: prefs?.countdown_s ?? 5 }) : t("sosHintTap", { n: prefs?.countdown_s ?? 5 })}</p>
        <div className="flex w-full max-w-sm flex-wrap justify-center gap-2">
          <Call112 className="flex-1" />
          <Link href="/share" className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl border-2 border-ink px-4 font-semibold">{t("share")}</Link>
          <Link href="/contacts" className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl border-2 border-ink px-4 font-semibold">{t("callContact")}</Link>
        </div>
        {prefs?.voice_enabled && <VoiceButton />}
      </section>
      <section aria-labelledby="journey-h" className="rounded-2xl bg-ink p-4 text-on-ink">
        <h2 id="journey-h" className="font-display text-xl font-semibold">{journey.data ? t("journeyActive") : t("journeyTitle")}</h2>
        <p className="mt-1 text-[0.95rem]">{journey.data ? t("journeyActiveBody") : t("journeyBody")}</p>
        <Link href={journey.data ? `/journey/${journey.data.id}` : "/journey"} className="mt-3 inline-flex min-h-12 items-center rounded-xl bg-marigold px-5 font-semibold text-[#1F1B3A]">
          {journey.data ? t("journeyOpen") : t("journeyStart")}</Link>
      </section>
      <section aria-labelledby="ready-h">
        <h2 id="ready-h" className="sr-only">{t("readinessTitle")}</h2>
        <Link href="/readiness" className={`flex min-h-12 items-center justify-between gap-2 rounded-xl border-2 p-3 font-semibold ${failing.length ? "border-marigold bg-warn-soft" : "border-teal bg-teal-soft"}`}>
          <span>{ready.loading ? t("readinessLoading") : failing.length ? t("readinessFix", { count: failing.length }) : t("readinessOk")}</span><span aria-hidden>→</span>
        </Link>
      </section>
      <section aria-labelledby="help-h">
        <div className="mb-2 flex items-center justify-between"><h2 id="help-h" className="font-display text-xl font-semibold">{t("helpTitle")}</h2>
          <Link href="/nearby" className="inline-flex min-h-12 items-center font-semibold underline underline-offset-4">{t("helpNearby")}</Link></div>
        <DialList compact />
      </section>
    </div>
  );
}

export default function Home() { return <Suspense><HomeInner /></Suspense>; }
