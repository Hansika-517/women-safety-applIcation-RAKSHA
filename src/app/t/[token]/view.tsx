"use client";
// Contact tracking page (F2). No account needed: the unguessable link is the only key, and it expires or
// can be revoked. Shows position, accuracy, last update, battery, Call 112, call her and "I'm responding".
// Stale positions look stale; movement is never animated or guessed.
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { useTranslations, useFormatter } from "next-intl";
import { Lockup } from "@/components/brand/Logo";
import { LanguageSwitch } from "@/components/app/Shells";
import { PageTitle, Banner, Button, Loading } from "@/components/ui/basic";
import { Call112 } from "@/components/ui/sos";
import { MapView } from "@/components/ui/map";
import { usePoll, useNow } from "@/lib/hooks";
import { ageSeconds, freshness, directionsLink, osmLink } from "@/lib/geo";
import { telHref } from "@/lib/contacts";
import { useLang } from "@/components/providers/I18n";
import { backendConfigured, env } from "@/lib/env";

interface Track {
  valid: boolean; rate_limited?: boolean; purpose?: "sos" | "journey" | "manual"; owner_name?: string; owner_phone?: string | null; contact_name?: string;
  contact_language?: "en" | "kn" | "hi"; live?: boolean; server_now?: string; session_expires_at?: string | null; stopped_at?: string | null; battery_pct?: number | null;
  incident?: { status: string; is_test: boolean; duress: boolean; source: string; started_at: string; device_created_at: string | null; resolved_at: string | null; escalation_level: number; you_acknowledged: boolean; acknowledged_by: { name: string; at: string }[] } | null;
  journey?: { destination: string | null; due_at: string; status: string } | null;
  last?: { lat: number; lng: number; accuracy_m: number | null; captured_at: string; received_at: string } | null;
  trail?: { lat: number; lng: number; at: string }[];
  card?: { blood_group: string | null; allergies: string | null; conditions: string | null; medicines: string | null; notes: string | null } | null;
}

// Anonymous RPC through PostgREST (no session; the token is the only credential).
async function anonRpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (!backendConfigured()) throw new Error("RAKSHA_BACKEND_NOT_CONFIGURED"); // no request without a server
  const res = await fetch(`${env.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: "POST", headers: { apikey: env.supabaseAnonKey, Authorization: `Bearer ${env.supabaseAnonKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(args), cache: "no-store",
  });
  if (!res.ok) throw new Error(`http_${res.status}`);
  return res.json();
}

export default function Tracking() {
  const { token } = useParams<{ token: string }>();
  const t = useTranslations("track");
  const f = useFormatter();
  const { setLang } = useLang();
  const now = useNow(1000);
  const { data, error, loading } = usePoll<Track>(() => anonRpc<Track>("track_get", { p_token: token }), 5000, [token]);
  const [ackState, setAckState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const opened = useRef(false);
  const langSet = useRef(false);
  const [skew, setSkew] = useState(0);

  useEffect(() => {
    if (data?.valid && !opened.current) { opened.current = true; anonRpc("track_opened", { p_token: token }).catch(() => undefined); }
    if (data?.contact_language && !langSet.current && !localStorage.getItem("raksha.lang")) { langSet.current = true; setLang(data.contact_language); }
    if (data?.server_now) setSkew(new Date(data.server_now).getTime() - Date.now());
  }, [data, token, setLang]);

  const serverNow = now + skew;
  const markers = useMemo(() => data?.last ? [{ id: "her", lat: data.last.lat, lng: data.last.lng, label: data.owner_name ?? "", tone: "alert" as const, radiusM: data.last.accuracy_m }] : [], [data?.last, data?.owner_name]);

  const ack = async () => {
    setAckState("busy");
    try { const r = await anonRpc<{ ok: boolean }>("track_ack", { p_token: token }); setAckState(r.ok ? "done" : "error"); }
    catch { setAckState("error"); }
  };

  const shell = (children: React.ReactNode) => (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between gap-2"><Lockup size={32} /><LanguageSwitch compact /></header>
      <main id="main" className="flex flex-col gap-4">{children}</main>
      <p className="mt-auto pt-6 text-xs text-muted">{t("footer")}</p>
    </div>
  );

  if (!backendConfigured()) return shell(<><PageTitle title={t("title")} /><Banner tone="warn">{t("unavailable")}</Banner><Call112 /></>);
  if (loading && !data) return shell(<><PageTitle title={t("title")} /><Loading /><Call112 /></>);
  if (error && !data) return shell(<><PageTitle title={t("title")} /><Banner tone="warn" title={t("errorTitle")}>{t("errorBody")}</Banner><Call112 /></>);
  if (!data?.valid) return shell(<><PageTitle title={t("invalidTitle")} /><Banner tone="info" title={t("invalidTitle")}>{t("invalidBody")}</Banner><Call112 /></>);

  const inc = data.incident;
  const alertOpen = inc && (inc.status === "active" || inc.status === "acknowledged");
  const ended = inc && (inc.status === "resolved" || inc.status === "cancelled");
  const age = ageSeconds(data.last?.captured_at, serverNow);
  const fresh = freshness(data.last?.captured_at, serverNow);
  const name = data.owner_name || t("someone");

  return shell(
    <>
      <PageTitle title={alertOpen ? t("titleAlert", { name }) : t("title")} />
      {inc?.is_test && <Banner tone="demo" title={t("testTitle")}>{t("testBody")}</Banner>}
      {alertOpen ? (
        <header className={`rounded-2xl p-4 ${inc!.is_test ? "bg-marigold text-[#1F1B3A]" : "bg-alert text-on-alert"}`}>
          <h1 className="font-display text-2xl font-bold">{inc!.source === "journey" ? t("journeyHeading", { name }) : t("sosHeading", { name })}</h1>
          <p className="mt-1">{t("since", { time: f.dateTime(new Date(inc!.started_at), { timeStyle: "short" }) })}</p>
          {inc!.duress && <p className="mt-2 rounded-lg bg-white/15 p-2 font-bold">{t("duress")}</p>}
        </header>
      ) : ended ? (
        <Banner tone="safe" title={inc!.status === "cancelled" ? t("cancelled", { name }) : t("resolved", { name })}>{t("resolvedBody")}</Banner>
      ) : (
        <header>
          <h1 className="font-display text-2xl font-semibold">{data.purpose === "journey" ? t("journeyShare", { name }) : t("manualShare", { name })}</h1>
          {data.session_expires_at && data.live && <p className="text-muted">{t("until", { time: f.dateTime(new Date(data.session_expires_at), { timeStyle: "short" }) })}</p>}
          {!data.live && <p className="font-semibold">{t("stopped", { name })}</p>}
        </header>
      )}

      {alertOpen && (
        <div className="flex flex-col gap-2">
          {inc!.you_acknowledged || ackState === "done" ? (
            <Banner tone="safe" role="status" title={t("ackDone")}>{t("ackDoneBody", { name })}</Banner>
          ) : (
            <Button variant="primary" className="min-h-16 text-lg" onClick={ack} disabled={ackState === "busy"}>{t("respond")}</Button>
          )}
          {ackState === "error" && <p role="alert" className="font-semibold text-alert-text">{t("ackError")}</p>}
          <p className="text-sm text-muted">{t("respondHint")}</p>
        </div>
      )}

      {(alertOpen || data.live) && (
        <div className="grid grid-cols-2 gap-2">
          <Call112 className="min-h-14" />
          {data.owner_phone ? <a href={telHref(data.owner_phone)} className="inline-flex min-h-14 items-center justify-center rounded-xl bg-ink px-4 font-semibold text-on-ink">{t("callHer", { name })}</a>
            : <span className="inline-flex min-h-14 items-center justify-center rounded-xl border-2 border-line px-2 text-center text-sm text-muted">{t("noPhone")}</span>}
        </div>
      )}

      {data.last ? (
        <section aria-labelledby="loc-h" className="flex flex-col gap-2">
          <h2 id="loc-h" className="font-display text-xl font-semibold">{t("locationTitle")}</h2>
          <p className={`rounded-xl border-2 p-3 ${fresh === "stale" ? "border-alert bg-alert-soft font-semibold" : "border-line"}`} aria-live="polite">
            {t("updated", { age: age ?? 0 })} · {t("accuracy", { m: Math.round(data.last.accuracy_m ?? 0) })}
            {data.battery_pct != null && <> · {t("battery", { pct: data.battery_pct })}</>}
            {fresh === "stale" && <span className="block">{t("staleWarn")}</span>}
          </p>
          <MapView center={data.last} markers={markers} trail={data.trail} className="h-72" ariaLabel={t("mapAria", { name })} />
          <p className="text-sm">{t("coords", { lat: data.last.lat.toFixed(5), lng: data.last.lng.toFixed(5) })}</p>
          <div className="flex flex-wrap gap-2">
            <a href={directionsLink(data.last.lat, data.last.lng)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center rounded-xl border-2 border-ink px-4 font-semibold">{t("directions")}</a>
            <a href={osmLink(data.last.lat, data.last.lng)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center px-2 font-semibold underline underline-offset-4">{t("openMap")}</a>
          </div>
        </section>
      ) : !ended && <Banner tone="warn" title={t("noLocationTitle")}>{t("noLocationBody")}</Banner>}

      {data.journey && <p className="text-sm">{t("journeyInfo", { dest: data.journey.destination ?? "?", time: f.dateTime(new Date(data.journey.due_at), { timeStyle: "short" }) })}</p>}

      {inc?.acknowledged_by && inc.acknowledged_by.length > 0 && (
        <p className="text-sm">{t("othersResponding", { names: inc.acknowledged_by.map((a) => a.name).join(", ") })}</p>
      )}

      {data.card && alertOpen && (
        <section aria-labelledby="card-h" className="rounded-xl border-2 border-line p-3">
          <h2 id="card-h" className="font-display text-lg font-semibold">{t("cardTitle")}</h2>
          <p className="text-xs text-muted">{t("cardSelfReported")}</p>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            {(["blood_group", "allergies", "conditions", "medicines", "notes"] as const).map((k) => data.card![k] ? (
              <div key={k} className="contents"><dt className="font-semibold">{t(`card.${k}`)}</dt><dd>{data.card![k]}</dd></div>) : null)}
          </dl>
        </section>
      )}
      <Banner tone="info">{t("noAuthority")}</Banner>
    </>,
  );
}
