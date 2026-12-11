"use client";
// Device-only Home (D31, D32): status, emergency level, hold-to-send SOS, quick actions and Safe Journey.
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/basic";
import { TextField } from "@/components/ui/forms";
import { BottomSheet } from "@/components/ui/dialogs";
import { useDevice, useDateTime } from "@/components/device/DeviceApp";
import { Icon, type IconName } from "@/components/device/Icon";
import { VoiceRecorder } from "@/components/device/VoiceRecorder";
import { SelfDefenseIntro } from "@/components/learn/SelfDefenseIntro";
import { useNow } from "@/lib/hooks";
import { batteryLevel, batterySupported, permissionState } from "@/lib/location";
import { smsHref } from "@/lib/contacts";
import { endJourney, extendJourney, startJourney, updateSettings, LEVELS, type Level } from "@/lib/device";

export default function Page() { return <Suspense><Home /></Suspense>; }

function Home() {
  const t = useTranslations("device");
  const { data, trigger, busy } = useDevice();
  const params = useSearchParams();
  const used = useRef(false);
  // Home-screen shortcut and lock-screen notification open /device?sos=1: start the (cancellable) countdown.
  useEffect(() => {
    if (used.current || params.get("sos") !== "1") return;
    used.current = true;
    trigger(data.settings.level, "shake"); // "shake" always waits at least 5 s, so a stray tap can be cancelled
  }, [params, trigger, data.settings.level]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only">{t("homeTitle")}</h1>
      <p className="text-muted">{t("hello", { name: data.name })}</p>
      <StatusRow />
      <div className="grid gap-4 md:grid-cols-[1.15fr_1fr] md:items-start">
        <SosCard />
        <div className="flex flex-col gap-4">
          <QuickActions />
          <Journey />
          <Recent />
        </div>
      </div>
      <SelfDefenseIntro href="/device/self-defense" blocked={busy} dueAt={data.journey?.dueAt} />
    </div>
  );
}

function Chip({ icon, label, value, tone }: { icon: IconName; label: string; value: string; tone?: "ok" | "warn" }) {
  return (
    <li className="min-w-0 rounded-2xl border border-line bg-surface p-3">
      <p className="flex items-center gap-1.5 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-muted"><Icon name={icon} className="h-4 w-4" />{label}</p>
      <p className={`mt-1 truncate font-semibold ${tone === "ok" ? "text-teal" : tone === "warn" ? "text-alert-text" : ""}`}>{value}</p>
    </li>
  );
}

function StatusRow() {
  const tst = useTranslations("device.status");
  const [gps, setGps] = useState<string>("…");
  const [online, setOnline] = useState(true);
  const [battery, setBattery] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    permissionState().then(setGps);
    const u = () => setOnline(navigator.onLine);
    u(); window.addEventListener("online", u); window.addEventListener("offline", u);
    if (batterySupported()) {
      const read = () => batteryLevel().then(setBattery);
      read(); const id = setInterval(read, 60000);
      return () => { clearInterval(id); window.removeEventListener("online", u); window.removeEventListener("offline", u); };
    }
    setBattery(null);
    return () => { window.removeEventListener("online", u); window.removeEventListener("offline", u); };
  }, []);
  const gpsText = gps === "granted" ? tst("gpsReady") : gps === "denied" ? tst("gpsBlocked") : gps === "prompt" ? tst("gpsAsk") : gps === "…" ? "…" : tst("gpsUnknown");
  return (
    <ul className="grid grid-cols-3 gap-2" aria-label={tst("aria")}>
      <Chip icon="gps" label={tst("gps")} value={gpsText} tone={gps === "granted" ? "ok" : gps === "denied" ? "warn" : undefined} />
      <Chip icon="wifi" label={tst("network")} value={online ? tst("online") : tst("offline")} tone={online ? "ok" : "warn"} />
      <Chip icon="battery" label={tst("battery")} value={battery == null ? (battery === null ? tst("batteryNA") : "…") : `${Math.round(battery)}%`}
        tone={battery != null && battery <= 15 ? "warn" : undefined} />
    </ul>
  );
}

const HOLD_MS = 1200;
function SosCard() {
  const t = useTranslations("device");
  const { data, update, trigger } = useDevice();
  const level = data.settings.level;
  const [p, setP] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = () => { if (timer.current) clearInterval(timer.current); timer.current = null; setP(0); };
  useEffect(() => stop, []);
  const start = () => {
    if (timer.current) return;
    const t0 = Date.now();
    navigator.vibrate?.(30);
    timer.current = setInterval(() => {
      const v = Math.min(1, (Date.now() - t0) / HOLD_MS);
      setP(v);
      if (v >= 1) { stop(); navigator.vibrate?.(80); trigger(level); }
    }, 30);
  };
  const wait = level === "danger" ? 0 : data.settings.countdownS;
  const n = data.contacts.length;
  return (
    <section aria-labelledby="sos-h" className="relative overflow-hidden rounded-[2rem] bg-[radial-gradient(120%_90%_at_0%_0%,#3d1a14_0%,#221714_45%,#141110_100%)] p-5 text-white shadow-[0_20px_50px_-20px_rgba(20,10,5,.75)] ring-1 ring-white/5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="sos-h" className="text-[0.7rem] font-bold uppercase tracking-[0.25em] text-white/60">{t("levelTitle")}</h2>
          <p className="mt-1 font-display text-xl font-semibold">{t(`level.${level}.says`)}</p>
        </div>
        <Link href="/device/contacts" className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">{t("contactsCount", { n: String(n) })}</Link>
      </div>
      <div className="my-6 flex justify-center">
        <div className="relative flex h-60 w-60 items-center justify-center rounded-full border border-white/15 sm:h-64 sm:w-64">
          <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
            <circle cx="50" cy="50" r="48" fill="none" stroke="white" strokeOpacity={0.08} strokeWidth="2.5" />
            <circle cx="50" cy="50" r="48" fill="none" stroke="#ff6b5e" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${p * 301.6} 302`} />
          </svg>
          <button type="button"
            onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); start(); } }}
            onKeyUp={(e) => { if (e.key === "Enter" || e.key === " ") stop(); }}
            style={{ transform: `scale(${1 - p * 0.05})` }}
            className="pulse-ring relative flex h-48 w-48 touch-none select-none flex-col items-center justify-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#ff7a70_0%,#e53935_45%,#b71c1c_100%)] shadow-[0_18px_40px_-10px_rgba(229,57,53,.7),inset_0_-8px_20px_rgba(0,0,0,.25)] sm:h-52 sm:w-52">
            <span className="font-display text-5xl font-bold tracking-[0.3em] pl-[0.3em]">SOS</span>
            <span className="mt-3 text-sm font-semibold text-white/90">{p > 0 ? t("keepHolding") : t("holdToSend")}</span>
            <span className="sr-only"> {t("holdAria", { level: t(`level.${level}.label`) })}</span>
          </button>
        </div>
      </div>
      <fieldset>
        <legend className="sr-only">{t("levelTitle")}</legend>
        <div className="grid grid-cols-3 gap-2">
          {LEVELS.map((l: Level) => (
            <label key={l} className={`cursor-pointer rounded-2xl border p-3 transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#f2a93b] ${level === l ? (l === "danger" ? "border-transparent bg-[#c62828]" : l === "caution" ? "border-transparent bg-[#b04a12]" : "border-transparent bg-[#8a6d1f]") : "border-white/15 bg-white/5 hover:bg-white/10"}`}>
              <input type="radio" name="level" value={l} checked={level === l} onChange={() => update((d) => updateSettings(d, { level: l }))} className="sr-only" />
              <span className={`block text-[0.65rem] font-bold uppercase tracking-[0.15em] ${level === l ? "text-white" : "text-white/70"}`}>{t(`level.${l}.label`)}</span>
              <span className="mt-0.5 block text-[0.8rem] [overflow-wrap:anywhere] font-semibold leading-snug sm:text-sm">{t(`level.${l}.says`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="mt-3 text-center text-sm text-white/70">{wait === 0 ? t("levelNow") : t("levelWait", { s: String(wait) })}</p>
    </section>
  );
}

function QuickActions() {
  const t = useTranslations("device");
  const { shareLocation, scheduleCall, data, update } = useDevice();
  const [sharing, setSharing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [callOpen, setCallOpen] = useState(false);
  const [caller, setCaller] = useState(data.settings.callerName);
  const tile = "flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-line bg-surface p-3 text-center font-semibold shadow-sm transition hover:bg-surface-2 active:scale-[.98]";
  return (
    <section aria-label={t("quickAria")}>
      <div className="grid grid-cols-3 gap-2">
        <button type="button" className={tile} disabled={sharing} onClick={async () => {
          setSharing(true); setMsg(null);
          const r = await shareLocation();
          setSharing(false);
          if (r === "failed") setMsg(t("shareFailed"));
        }}><Icon name="pin" />{sharing ? t("locatingShort") : t("shareLocation")}</button>
        <button type="button" className={tile} onClick={() => setCallOpen(true)}><Icon name="phoneIn" />{t("fake.title")}</button>
        <a href="tel:112" className={`${tile} text-alert-text`}><Icon name="phone" />{t("call112")}</a>
      </div>
      {msg && <p role="status" className="mt-2 text-sm">{msg}</p>}
      <BottomSheet open={callOpen} onOpenChange={setCallOpen} title={t("fake.title")}>
        <p className="text-sm text-muted">{t("fake.body")}</p>
        <div className="mt-3"><VoiceRecorder /></div>
        <div className="mt-3"><TextField label={t("fake.caller")} value={caller} maxLength={30} onChange={(e) => setCaller(e.target.value)} /></div>
        <p className="mt-4 font-semibold">{t("fake.when")}</p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[0, 10, 30, 60].map((s) => (
            <Button key={s} variant={s === 0 ? "primary" : "secondary"} onClick={() => {
              update((d) => updateSettings(d, { callerName: caller }));
              setCallOpen(false); scheduleCall(s);
            }}>{s === 0 ? t("fake.nowShort") : t("fake.inS", { s: String(s) })}</Button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">{t("fake.note")}</p>
      </BottomSheet>
    </section>
  );
}

function Journey() {
  const tj = useTranslations("device.journey");
  const { data, update } = useDevice();
  const now = useNow(1000);
  const [open, setOpen] = useState(false);
  const [dest, setDest] = useState("");
  const [mins, setMins] = useState(30);
  const j = data.journey;
  if (j) {
    const left = Math.max(0, Math.ceil((new Date(j.dueAt).getTime() - now) / 1000));
    const body = tj("sms", { name: data.name, dest: j.dest || tj("destUnknown"), time: new Date(j.dueAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) });
    return (
      <section aria-labelledby="jr-h" className="rounded-3xl border-2 border-teal bg-teal-soft p-4">
        <p className="text-[0.7rem] font-bold uppercase tracking-[0.15em] text-teal">{tj("active")}</p>
        <h2 id="jr-h" className="mt-1 font-display text-lg font-semibold">{j.dest || tj("destUnknown")}</h2>
        <p className="font-mono text-3xl font-bold tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>
        <p className="text-sm text-muted">{tj("activeHint")}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="safe" onClick={() => update(endJourney)}>{tj("arrived")}</Button>
          <Button variant="secondary" onClick={() => update((d) => extendJourney(d, 15))}>{tj("extend")}</Button>
        </div>
        {data.contacts.length > 0 && <a href={smsHref(data.contacts.map((c) => c.phone), body)} className="mt-2 flex min-h-12 items-center justify-center rounded-xl font-semibold underline underline-offset-4">{tj("tellContacts")}</a>}
      </section>
    );
  }
  return (
    <section aria-labelledby="jn-h" className="rounded-3xl border border-line bg-surface p-4">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <span><span id="jn-h" className="block font-display text-lg font-semibold">{tj("title")}</span><span className="block text-sm text-muted">{tj("lead")}</span></span>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-2"><Icon name="route" /></span>
      </button>
      {open && (
        <form className="mt-4 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); update((d) => startJourney(d, dest, mins, new Date())); setOpen(false); }}>
          <TextField label={tj("dest")} value={dest} maxLength={80} onChange={(e) => setDest(e.target.value)} placeholder={tj("destPlaceholder")} />
          <fieldset>
            <legend className="mb-2 font-semibold">{tj("checkIn")}</legend>
            <div className="grid grid-cols-4 gap-2">
              {[15, 30, 45, 60].map((m) => (
                <button key={m} type="button" aria-pressed={mins === m} onClick={() => setMins(m)}
                  className={`min-h-12 rounded-xl border font-semibold ${mins === m ? "border-ink bg-ink text-on-ink" : "border-line"}`}>{tj("min", { m: String(m) })}</button>
              ))}
            </div>
          </fieldset>
          <p className="text-sm text-muted">{tj("explain")}</p>
          <Button type="submit">{tj("start")}</Button>
        </form>
      )}
    </section>
  );
}

function Recent() {
  const t = useTranslations("device");
  const { data } = useDevice();
  const fmt = useDateTime();
  if (data.sos.length === 0) return null;
  return (
    <section aria-labelledby="rc-h" className="rounded-3xl border border-line bg-surface p-4">
      <h2 id="rc-h" className="font-display text-lg font-semibold">{t("historyTitle")}</h2>
      <ul className="mt-2 flex flex-col gap-1 text-sm">
        {[...data.sos].reverse().slice(0, 4).map((s) => (
          <li key={s.startedAt}>{t(`level.${s.level ?? "danger"}.label`)} · {s.endedAt ? t("historyItem", { start: fmt(s.startedAt), end: fmt(s.endedAt) }) : t("historyOpen", { start: fmt(s.startedAt) })}</li>
        ))}
      </ul>
    </section>
  );
}
