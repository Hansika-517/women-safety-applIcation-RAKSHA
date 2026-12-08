"use client";
// Active Alert (F1, F2, F5, M2). Shows per-contact, per-channel evidence, elapsed time (server clock),
// location accuracy and age, Call 112, call a contact, and "I'm safe" (PIN). While this screen is open it
// keeps sending location; browsers stop GPS when the screen locks, so we ask her to keep it open.
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { PageTitle, Banner, Button, Loading, ErrorState } from "@/components/ui/basic";
import { Call112 } from "@/components/ui/sos";
import { DeliveryRow } from "@/components/ui/status";
import { PinDialog } from "@/components/ui/dialogs";
import { MapView } from "@/components/ui/map";
import { usePoll, useNow, useOnline } from "@/lib/hooks";
import { viewIncident, endSos, postLocation, type IncidentView } from "@/lib/incident";
import { anyAcknowledged } from "@/lib/delivery";
import { watch, keepAwake, batteryLevel, type GeoError } from "@/lib/location";
import { ageSeconds, freshness } from "@/lib/geo";
import { supabase, rpc } from "@/lib/supabase";
import { telHref } from "@/lib/contacts";
import { useAuth } from "@/components/providers/Auth";

function fmtElapsed(s: number) {
  const m = Math.floor(s / 60), r = s % 60;
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}:${String(r).padStart(2, "0")}`;
}

function ActiveAlert() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const t = useTranslations("alert");
  const { prefs } = useAuth();
  const online = useOnline();
  const now = useNow(1000);
  const { data: inc, error, loading, reload } = usePoll<IncidentView | null>(() => viewIncident(id), 2000, [id]);
  const [skew, setSkew] = useState(0);
  const [pinOpen, setPinOpen] = useState(params.get("safe") === "1");
  const [pinErr, setPinErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState<"safe" | "false_alarm">("safe");
  const [geoErr, setGeoErr] = useState<GeoError | null>(null);
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [discreet, setDiscreet] = useState(!!prefs?.discreet_default);
  const [phones, setPhones] = useState<Record<string, string>>({});
  const lastSent = useRef(0);
  const announced = useRef(false);
  const [announce, setAnnounce] = useState("");

  useEffect(() => { if (inc?.server_now) setSkew(new Date(inc.server_now).getTime() - Date.now()); }, [inc?.server_now]);
  useEffect(() => { rpc<{ has_pin: boolean }>("pin_status").then((s) => setHasPin(s.has_pin)).catch(() => setHasPin(true)); }, []);
  useEffect(() => {
    supabase().from("trusted_contacts").select("id,phone_e164").then(({ data }) => {
      if (data) setPhones(Object.fromEntries(data.filter((c) => c.phone_e164).map((c) => [c.id, c.phone_e164!])));
    }, () => undefined);
  }, []);

  const open = inc && (inc.status === "active" || inc.status === "acknowledged");
  const sessionId = inc?.share_session_id;
  const masked = !!inc?.masked;

  // Keep sending location while the alert is open (also silently after a duress PIN).
  useEffect(() => {
    if (!(open || masked) || !sessionId) return;
    let release: (() => void) | null = null;
    keepAwake().then((r) => { release = r; });
    const stop = watch(async (f) => {
      setGeoErr(null);
      if (Date.now() - lastSent.current < 5000) return;
      lastSent.current = Date.now();
      try { await postLocation(sessionId, f, await batteryLevel()); } catch { /* retried on next fix */ }
    }, setGeoErr);
    return () => { stop(); release?.(); };
  }, [open, masked, sessionId]);

  // Live announcement when someone acknowledges.
  useEffect(() => {
    if (!inc || masked || announced.current) return;
    const acked = inc.contacts.filter((c) => c.acknowledged_at);
    if (acked.length) { announced.current = true; setAnnounce(t("seen", { name: acked[0].name })); navigator.vibrate?.([80, 60, 80]); }
  }, [inc, masked, t]);

  const submitPin = async (pin: string | null) => {
    setBusy(true); setPinErr(null);
    try {
      const r = await endSos(id, pin, reason);
      if (r.result === "resolved") { setPinOpen(false); await reload(); }
      else if (r.result === "locked") setPinErr(t("pinLocked"));
      else setPinErr(t("pinWrong"));
    } catch { setPinErr(t("endFailed")); }
    setBusy(false);
  };

  const serverNow = now + skew;
  const elapsed = inc ? Math.max(0, Math.round((serverNow - new Date(inc.started_at).getTime()) / 1000)) : 0;
  const fixAge = ageSeconds(inc?.last_fix?.at, serverNow);
  const fresh = freshness(inc?.last_fix?.at, serverNow);
  const acked = inc ? anyAcknowledged(inc.contacts) : false;
  const markers = useMemo(() => inc?.last_fix ? [{ id: "me", lat: inc.last_fix.lat, lng: inc.last_fix.lng, label: t("you"), tone: "alert" as const, radiusM: inc.last_fix.accuracy_m }] : [], [inc?.last_fix, t]);

  if (loading && !inc) return <div className="flex flex-col gap-4"><Loading /><Call112 /></div>;
  if (error && !inc) return <div className="flex flex-col gap-4"><ErrorState onRetry={reload} detail={t("loadFailed")} /><Call112 className="min-h-16 text-xl" /></div>;
  if (!inc) return <div className="flex flex-col gap-4"><Banner tone="warn">{t("notFound")}</Banner><Call112 /></div>;

  // Duress: neutral "ended" screen, no branding. The alert continues on the server.
  if (masked) {
    return (
      <div className="fixed inset-0 z-[55] flex flex-col items-center justify-center gap-3 bg-[#f4f4f4] p-6 text-[#333]">
        <PageTitle title={t("neutralTitle")} neutral />
        <p className="text-xl">{t("neutralEnded")}</p>
        <Link href="/home" className="min-h-12 rounded-lg border border-[#999] bg-white px-6 py-3">{t("neutralOk")}</Link>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="flex flex-col gap-4">
        <PageTitle title={t("endedTitle")} />
        <Banner tone="safe" title={inc.status === "cancelled" ? t("cancelledTitle") : t("endedTitle")}>{inc.status === "cancelled" ? t("cancelledBody") : t("endedBody")}</Banner>
        <ul className="flex flex-col gap-2">{inc.contacts.map((c) => <DeliveryRow key={c.contact_id} c={c} />)}</ul>
        <div className="flex flex-wrap gap-2"><Link href={`/history/${inc.id}`} className="inline-flex min-h-12 items-center rounded-xl bg-ink px-5 font-semibold text-on-ink">{t("timeline")}</Link>
          <Link href="/home" className="inline-flex min-h-12 items-center rounded-xl border-2 border-ink px-5 font-semibold">{t("home")}</Link></div>
        <p className="text-sm text-muted">{t("followUp")} <Link href="/learn" className="underline">{t("support")}</Link></p>
      </div>
    );
  }

  if (discreet) {
    return (
      <div className="fixed inset-0 z-[55] flex flex-col gap-4 bg-[#f4f4f4] p-6 text-[#333]">
        <PageTitle title={t("neutralTitle")} neutral />
        <p className="text-lg">{t("discreetStatus", { n: inc.contacts.filter((c) => c.deliveries.some((d) => d.status === "accepted" || d.status === "delivered")).length, seen: inc.contacts.filter((c) => c.acknowledged_at).length })}</p>
        <p className="text-sm">{fmtElapsed(elapsed)}</p>
        <a href="tel:112" className="min-h-12 rounded-lg border border-[#999] bg-white px-4 py-3 text-center">112</a>
        <button type="button" onClick={() => setDiscreet(false)} className="min-h-12 rounded-lg border border-[#999] bg-white px-4">{t("discreetExit")}</button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} />
      <div aria-live="assertive" className="sr-only">{announce}</div>
      <header className={`rounded-2xl p-4 ${inc.is_test ? "bg-marigold text-[#1F1B3A]" : "bg-alert text-on-alert"}`}>
        {inc.is_test && <p className="font-bold">{t("drillLabel")}</p>}
        <h1 className="font-display text-2xl font-bold">{acked ? t("headingAcked") : t("heading")}</h1>
        <p className="mt-1">{t("elapsed", { time: fmtElapsed(elapsed) })}{inc.device_created_at && Math.abs(new Date(inc.started_at).getTime() - new Date(inc.device_created_at).getTime()) > 60000 ? ` · ${t("delayed")}` : ""}</p>
      </header>

      {acked ? (
        <Banner tone="safe" role="status" title={inc.contacts.filter((c) => c.acknowledged_at).map((c) => t("seen", { name: c.name })).join(" ")}>{t("seenBody")}</Banner>
      ) : inc.escalation_level > 0 ? (
        <Banner tone="alert" role="alert" title={t("noResponseTitle")}>{t("noResponseBody", { n: inc.escalation_level })}<div className="mt-2"><Call112 className="min-h-14 text-lg" /></div></Banner>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <Call112 className="min-h-16 text-lg" />
        <Button variant="safe" className="min-h-16 text-lg" onClick={() => { setReason("safe"); setPinErr(null); setPinOpen(true); }}>{t("imSafe")}</Button>
      </div>

      {!online && <Banner tone="warn" title={t("offlineTitle")}>{t("offlineBody")}</Banner>}

      <section aria-labelledby="loc-h" className="rounded-xl border border-line bg-surface p-3">
        <h2 id="loc-h" className="font-semibold">{t("locationTitle")}</h2>
        {inc.last_fix ? (
          <p className={fresh === "stale" ? "font-semibold text-alert-text" : ""}>
            {t("locationAge", { age: fixAge ?? 0, acc: inc.last_fix.accuracy_m ?? "?" })}{fresh === "stale" ? ` · ${t("stale")}` : ""}
          </p>
        ) : <p className="font-semibold text-alert-text">{t("noLocation")}</p>}
        {geoErr === "denied" && <p className="mt-1 text-sm font-semibold text-alert-text">{t("geoDenied")}</p>}
        {(geoErr === "unavailable" || geoErr === "timeout") && <p className="mt-1 text-sm">{t("geoUnavailable")}</p>}
        <p className="mt-1 text-sm text-muted">{t("keepOpen")}</p>
        {inc.last_fix && <div className="mt-2"><MapView center={inc.last_fix} markers={markers} className="h-48" ariaLabel={t("mapAria")} /></div>}
      </section>

      <section aria-labelledby="contacts-h">
        <h2 id="contacts-h" className="mb-2 font-display text-xl font-semibold">{t("contactsTitle")}</h2>
        {inc.contacts.length === 0 ? (
          <Banner tone="alert" title={t("noContactsTitle")}>{t("noContactsBody")}</Banner>
        ) : (
          <ul className="flex flex-col gap-2">
            {inc.contacts.map((c) => (
              <div key={c.contact_id} className="flex flex-col gap-1">
                <DeliveryRow c={c} />
                {phones[c.contact_id] && <a href={telHref(phones[c.contact_id])} className="inline-flex min-h-12 items-center self-start rounded-xl border-2 border-ink px-4 text-sm font-semibold">{t("callName", { name: c.name })}</a>}
              </div>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted">{t("evidenceNote")}</p>
      </section>

      <div className="flex flex-wrap gap-2">
        {elapsed <= 30 && <Button variant="secondary" onClick={() => { setReason("false_alarm"); setPinErr(null); setPinOpen(true); }}>{t("falseAlarm")}</Button>}
        <Button variant="secondary" onClick={() => setDiscreet(true)}>{t("discreetEnter")}</Button>
      </div>
      <p className="text-sm text-muted">{t("noAuthority")}</p>

      <PinDialog open={pinOpen} onOpenChange={setPinOpen} busy={busy} error={pinErr} allowNoPin={hasPin === false}
        title={reason === "false_alarm" ? t("falseAlarmTitle") : t("safeTitle")}
        body={hasPin === false ? t("noPinConfirm") : reason === "false_alarm" ? t("falseAlarmBody") : t("safeBody")}
        onSubmit={submitPin} />
    </div>
  );
}

export default function Page() { return <Suspense><ActiveAlert /></Suspense>; }
