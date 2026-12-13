"use client";
// Device-only RAKSHA (D31, D32): the app used when this copy has no server. State lives in localStorage
// (lib/device). SOS, journeys, shake, voice and the fake call are handled here once and used by every screen.
// Nothing is sent automatically: an SOS opens her SMS app with the message ready and she presses send.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Lockup, LogoSymbol } from "@/components/brand/Logo";
import { Button } from "@/components/ui/basic";
import { Checkbox, TextField } from "@/components/ui/forms";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { LANGS, useLang } from "@/components/providers/I18n";
import { useNow } from "@/lib/hooks";
import { osmLink, type Fix } from "@/lib/geo";
import { getFix, keepAwake, watch, type GeoError } from "@/lib/location";
import { smsHref, telHref } from "@/lib/contacts";
import { matchIntent, SPEECH_LANG } from "@/lib/voice";
import {
  activeSos, addDeviceContact, countdownFor, findContactInSpeech, endJourney, endSos, extendJourney, hasSafeWord, loadDevice, saveDevice, setupDevice, startSos,
  type DeviceContact, type DeviceData, type Level, type ProfileError,
} from "@/lib/device";
import "@/lib/install";
import { ThemeToggle } from "@/components/app/ThemeToggle";
import { FakeCall } from "./FakeCall";
import { Icon, type IconName } from "./Icon";
import { HelpMenu } from "./HelpMenu";

type Source = "button" | "voice" | "shake" | "journey" | "safeword";
interface Ctx {
  data: DeviceData;
  update: (fn: (d: DeviceData) => DeviceData) => void;
  trigger: (level: Level, source?: Source) => void;
  scheduleCall: (delayS: number) => void;
  pendingCallAt: number | null;
  cancelCall: () => void;
  speak: (text: string) => void;
  shareLocation: () => Promise<"shared" | "sms" | "failed">;
  openVoice: () => void;
  /** An SOS, countdown, fake call or the voice assistant is on screen: nothing else may pop up. */
  busy: boolean;
}
const DeviceCtx = createContext<Ctx | null>(null);
export function useDevice(): Ctx {
  const c = useContext(DeviceCtx);
  if (!c) throw new Error("useDevice outside DeviceApp");
  return c;
}

export function sosBody(t: (k: string, v?: Record<string, string>) => string, level: Level, name: string, at: Date, fix: Fix | null, phone = "") {
  const time = at.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  return `${t(`msg.${level}`, { name, time })} ${fix ? osmLink(fix.lat, fix.lng) : t("msg.noLocation")}${phone ? ` ${t("msg.myNumber", { phone })}` : ""}`;
}

export function DeviceApp({ children }: { children: ReactNode }) {
  const [data, setData] = useState<DeviceData | null>(null);
  useEffect(() => { setData(loadDevice()); }, []);
  const update = useCallback((fn: (d: DeviceData) => DeviceData) => {
    setData((d) => { if (!d) return d; const n = fn(d); saveDevice(n); return n; });
  }, []);

  // Text size and contrast apply to the whole page.
  useEffect(() => {
    if (!data) return;
    const el = document.documentElement;
    el.dataset.text = data.settings.textSize;
    el.dataset.contrast = data.settings.highContrast ? "high" : "normal";
    return () => { delete el.dataset.text; };
  }, [data]);

  if (!data) return <div className="min-h-dvh" />;
  if (!data.ready) return <Setup data={data} onDone={(d) => { saveDevice(d); setData(d); }} />;
  return <Runtime data={data} update={update}>{children}</Runtime>;
}

function Runtime({ data, update, children }: { data: DeviceData; update: Ctx["update"]; children: ReactNode }) {
  const t = useTranslations("device");
  const { lang } = useLang();
  const [countdown, setCountdown] = useState<{ level: Level; endsAt: number } | null>(null);
  const [pendingCallAt, setPendingCallAt] = useState<number | null>(null);
  const [calling, setCalling] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const callTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const open = activeSos(data);

  const speak = useCallback((text: string) => {
    if (!data.settings.voiceGuidance || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = SPEECH_LANG[lang];
    window.speechSynthesis.speak(u);
  }, [data.settings.voiceGuidance, lang]);

  const begin = useCallback((level: Level) => {
    setCountdown(null);
    update((d) => startSos(d, new Date(), level));
    navigator.vibrate?.([200, 100, 200]);
    speak(t("say.started"));
  }, [update, speak, t]);

  const trigger = useCallback((level: Level, source: Source = "button") => {
    if (activeSos(data) || countdown) return;
    const s = countdownFor(level, data.settings, source);
    if (s === 0) begin(level);
    else { setCountdown({ level, endsAt: Date.now() + s * 1000 }); speak(t("say.countdown", { n: String(s) })); }
  }, [data, countdown, begin, speak, t]);

  const scheduleCall = useCallback((delayS: number) => {
    if (callTimer.current) clearTimeout(callTimer.current);
    if (delayS === 0) { setCalling(true); return; }
    setPendingCallAt(Date.now() + delayS * 1000);
    callTimer.current = setTimeout(() => { setPendingCallAt(null); setCalling(true); }, delayS * 1000);
  }, []);
  const cancelCall = useCallback(() => { if (callTimer.current) clearTimeout(callTimer.current); setPendingCallAt(null); }, []);

  const shareLocation = useCallback(async (): Promise<"shared" | "sms" | "failed"> => {
    let fix: Fix | null = null;
    try { fix = await getFix(10000); } catch { /* share without it */ }
    const text = `${t("shareText", { name: data.name, time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) })} ${fix ? osmLink(fix.lat, fix.lng) : t("msg.noLocation")}${data.phone ? ` ${t("msg.myNumber", { phone: data.phone })}` : ""}`;
    if (navigator.share) {
      try { await navigator.share({ text }); return "shared"; } catch { /* cancelled: fall through to SMS */ }
    }
    if (data.contacts.length) { window.location.href = smsHref(data.contacts.map((c) => c.phone), text); return "sms"; }
    return "failed";
  }, [data, t]);

  // Shake to alert: three strong shakes within 1.5 s start a cancellable countdown.
  useEffect(() => {
    if (!data.settings.shake) return;
    let hits: number[] = [];
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a) return;
      const g = Math.sqrt((a.x ?? 0) ** 2 + (a.y ?? 0) ** 2 + (a.z ?? 0) ** 2);
      if (g < 25) return;
      const now = Date.now();
      hits = [...hits.filter((h) => now - h < 1500), now];
      if (hits.length >= 3) { hits = []; trigger(data.settings.level, "shake"); }
    };
    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, [data.settings.shake, data.settings.level, trigger]);

  const ctx: Ctx = { data, update, trigger, scheduleCall, pendingCallAt, cancelCall, speak, shareLocation, openVoice: () => setVoiceOpen(true),
    busy: !!open || !!countdown || calling || voiceOpen };
  return (
    <DeviceCtx.Provider value={ctx}>
      <Shell>{children}</Shell>
      {data.journey && !open && <JourneyWatch />}
      {countdown && <Countdown level={countdown.level} endsAt={countdown.endsAt} onCancel={() => { setCountdown(null); speak(t("say.cancelled")); }} onDone={() => begin(countdown.level)} />}
      {open && <ActiveSos />}
      {voiceOpen && <VoiceSheet onClose={() => setVoiceOpen(false)} />}
      {calling && <FakeCall caller={data.settings.callerName} onClose={() => setCalling(false)} />}
    </DeviceCtx.Provider>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const t = useTranslations("device");
  const path = usePathname().replace(/\/$/, "");
  const { openVoice, pendingCallAt, cancelCall } = useDevice();
  const now = useNow(1000);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const u = () => setOnline(navigator.onLine);
    u(); window.addEventListener("online", u); window.addEventListener("offline", u);
    return () => { window.removeEventListener("online", u); window.removeEventListener("offline", u); };
  }, []);
  const nav = [
    { href: "/device", key: "home", icon: "home" },
    { href: "/device/contacts", key: "contacts", icon: "users" },
    { href: "/device/settings", key: "settings", icon: "settings" },
  ] as const;
  return (
    <div className="min-h-dvh bg-paper lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[90] focus:rounded focus:bg-surface focus:p-3">{t("skip")}</a>
      <nav aria-label={t("navAria")} className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-1 border-r border-line bg-surface p-4 lg:flex">
        <Link href="/" className="mb-6 rounded-lg"><Lockup size={36} /></Link>
        {nav.map((n) => (
          <Link key={n.href} href={n.href} aria-current={path === n.href ? "page" : undefined}
            className={`flex min-h-12 items-center gap-3 rounded-xl px-3 font-semibold ${path === n.href ? "bg-ink text-on-ink" : "hover:bg-surface-2"}`}>
            <Icon name={n.icon} />{t(`nav.${n.key}`)}
          </Link>
        ))}
        <a href="tel:112" className="mt-auto flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-alert font-bold text-alert-text"><Icon name="phone" className="h-5 w-5" />{t("call112")}</a>
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line/60 bg-paper/90 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3">
            <Link href="/" className="flex items-center gap-3 rounded-lg lg:hidden">
              <LogoSymbol size={44} />
              <span className="leading-tight"><span className="block font-display text-lg font-bold">RAKSHA</span><span className="block whitespace-nowrap max-[359px]:hidden text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-muted">{t("onThisPhone")}</span></span>
            </Link>
            <span className={`ml-auto hidden rounded-full px-3 py-1 min-[400px]:inline text-xs font-bold uppercase tracking-wider ${online ? "bg-teal-soft text-teal" : "bg-warn-soft text-ink"}`} role="status">{online ? t("online") : t("offline")}</span>
            <ThemeToggle className="ml-auto min-[400px]:ml-0" />
            <button type="button" onClick={openVoice} className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-surface" aria-label={t("voice.open")}><Icon name="mic" /></button>
            <HelpMenu />
          </div>
        </header>
        {pendingCallAt && (
          <div role="status" className="mx-auto mt-3 flex w-[calc(100%-2rem)] max-w-5xl items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-2 text-on-ink">
            <span className="flex items-center gap-2"><Icon name="phoneIn" className="h-5 w-5" />{t("fake.pending", { s: String(Math.max(0, Math.ceil((pendingCallAt - now) / 1000))) })}</span>
            <button type="button" onClick={cancelCall} className="min-h-10 rounded-lg px-3 font-semibold underline underline-offset-4">{t("fake.cancel")}</button>
          </div>
        )}
        <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 pb-32 pt-4 lg:pb-10">{children}</main>
        <nav aria-label={t("navAria")} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          <ul className="mx-auto grid max-w-md grid-cols-3">
            {nav.map((n) => (
              <li key={n.href}>
                <Link href={n.href} aria-current={path === n.href ? "page" : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold ${path === n.href ? "text-ink" : "text-muted"}`}>
                  <Icon name={n.icon} className={`h-6 w-6 ${path === n.href ? "stroke-[2.4]" : ""}`} />{t(`nav.${n.key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}

function Setup({ data, onDone }: { data: DeviceData; onDone: (d: DeviceData) => void }) {
  const t = useTranslations("device");
  const [name, setName] = useState(data.name);
  const [phone, setPhone] = useState(data.phone);
  const [email, setEmail] = useState(data.email);
  const [err, setErr] = useState<ProfileError | null>(null);
  const { lang, setLang } = useLang();
  const points: { icon: IconName; key: string }[] = [
    { icon: "shield", key: "sos" }, { icon: "users", key: "circle" }, { icon: "phoneIn", key: "tools" },
  ];
  return (
    <main className="flex min-h-dvh flex-col">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between p-5">
        <span className="hidden lg:block"><Lockup size={36} /></span>
        <ThemeToggle className="ml-auto" />
      </div>
      <div className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-8 px-5 pb-6 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:px-10">
        <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <span className="lg:hidden"><LogoSymbol size={72} /></span>
          <h1 className="mt-4 font-display text-3xl font-bold sm:text-4xl lg:mt-0 lg:text-5xl lg:leading-tight">{t("title")}</h1>
          <p className="mt-2 max-w-sm text-muted lg:max-w-md lg:text-lg">{t("lead")}</p>
          <ul className="mt-8 hidden flex-col gap-4 lg:flex">
            {points.map((p) => (
              <li key={p.key} className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-soft text-teal"><Icon name={p.icon} className="h-5 w-5" /></span>
                <span className="font-semibold">{t(`point.${p.key}`)}</span>
              </li>
            ))}
          </ul>
        </div>
        <form noValidate className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-7" onSubmit={(e) => {
          e.preventDefault();
          const r = setupDevice(data, name, phone, email);
          if (typeof r === "string") setErr(r); else onDone(r);
        }}>
          <fieldset>
            <legend className="mb-2 font-semibold">{t("setupLang")}</legend>
            <div className="grid grid-cols-3 gap-2">
              {LANGS.map((l) => (
                <label key={l.id} className={`flex min-h-12 cursor-pointer items-center justify-center rounded-xl border-2 px-2 text-center font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink ${lang === l.id ? "border-ink bg-ink text-on-ink" : "border-line hover:bg-surface-2"}`}>
                  <input type="radio" name="setup-lang" value={l.id} checked={lang === l.id} onChange={() => setLang(l.id)} className="sr-only" />{l.label}
                </label>
              ))}
            </div>
          </fieldset>
          <TextField label={t("name")} autoComplete="name" value={name} maxLength={60}
            error={err === "name" ? t("errName") : null} onChange={(e) => { setName(e.target.value); if (err === "name") setErr(null); }} />
          <TextField label={t("yourPhone")} hint={t("yourPhoneHint")} type="tel" inputMode="tel" autoComplete="tel" value={phone} maxLength={20}
            error={err === "phone" ? t("errPhone") : null} onChange={(e) => { setPhone(e.target.value); if (err === "phone") setErr(null); }} />
          <TextField label={t("yourEmail")} type="email" inputMode="email" autoComplete="email" value={email} maxLength={120}
            error={err === "email" ? t("errEmail") : null} onChange={(e) => { setEmail(e.target.value); if (err === "email") setErr(null); }} />
          <Button type="submit" className="mt-1">{t("start")}</Button>
        </form>
      </div>
      <a href="tel:112" className="mx-auto mb-[max(1rem,env(safe-area-inset-bottom))] flex min-h-12 items-center gap-2 px-4 font-semibold text-alert-text"><Icon name="phone" className="h-5 w-5" />{t("call112")}</a>
    </main>
  );
}

function Countdown({ level, endsAt, onCancel, onDone }: { level: Level; endsAt: number; onCancel: () => void; onDone: () => void }) {
  const t = useTranslations("device");
  const now = useNow(200);
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const cancelRef = useRef<HTMLButtonElement>(null);
  const done = useRef(false);
  useEffect(() => { cancelRef.current?.focus(); }, []);
  useEffect(() => { if (left > 0) navigator.vibrate?.(80); }, [left]);
  useEffect(() => { if (left === 0 && !done.current) { done.current = true; onDone(); } }, [left, onDone]);
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="dev-cd-title" className="fixed inset-0 z-[70] flex flex-col items-center justify-between bg-[radial-gradient(120%_90%_at_50%_10%,#e53935_0%,#b71c1c_55%,#5c0d0d_100%)] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white">
      <div className="mt-10 text-center">
        <p className="text-sm font-bold uppercase tracking-[0.25em] text-white/80">{t(`level.${level}.label`)}</p>
        <h2 id="dev-cd-title" className="mt-2 font-display text-2xl font-semibold">{t("countdownTitle")}</h2>
        <p aria-live="assertive" className="font-display text-[8rem] font-bold leading-none tabular-nums">{left}</p>
        <p className="mx-auto mt-2 max-w-xs text-white/90">{t("countdownBody")}</p>
      </div>
      <div className="flex w-full max-w-sm flex-col gap-3">
        <button ref={cancelRef} type="button" onClick={onCancel} className="min-h-20 w-full rounded-2xl bg-white text-2xl font-bold text-[#1c1614]">{t("cancel")}</button>
        <a href="tel:112" className="flex min-h-14 w-full items-center justify-center rounded-2xl border-2 border-white text-lg font-bold">{t("call112")}</a>
      </div>
    </div>
  );
}

function ActiveSos() {
  const t = useTranslations("device");
  const { data, update, speak, scheduleCall } = useDevice();
  const now = useNow(1000);
  const [fix, setFix] = useState<Fix | null>(null);
  const [geoErr, setGeoErr] = useState<GeoError | null>(null);
  const [opened, setOpened] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const sos = activeSos(data)!;
  const level = sos.level ?? "danger";

  useEffect(() => { titleRef.current?.focus(); }, []);
  useEffect(() => watch((f) => { setFix(f); setGeoErr(null); }, setGeoErr), []);
  useEffect(() => {
    let release: (() => void) | null = null;
    keepAwake().then((r) => { release = r; });
    return () => release?.();
  }, []);

  const body = sosBody(t as never, level, data.name, new Date(sos.startedAt), fix, data.phone);
  const numbers = data.contacts.map((c) => c.phone);
  const elapsed = Math.max(0, Math.floor((now - new Date(sos.startedAt).getTime()) / 1000));
  const end = () => { setConfirm(false); update((d) => endSos(d, new Date())); speak(t("say.ended")); };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="sos-on" className="fixed inset-0 z-[60] overflow-y-auto bg-paper">
      <div className="mx-auto flex max-w-lg flex-col gap-4 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:pt-10">
        <div className="rounded-3xl bg-[radial-gradient(140%_100%_at_0%_0%,#4a1a14_0%,#1c1614_70%)] p-5 text-white shadow-xl">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-[#c62828] px-3 py-1 text-xs font-bold uppercase tracking-wider">{t(`level.${level}.label`)}</span>
            <span className="font-mono text-sm tabular-nums text-white/80">{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}</span>
          </div>
          <h1 ref={titleRef} tabIndex={-1} id="sos-on" className="mt-3 font-display text-3xl font-bold outline-none">{t("activeTitle")}</h1>
          <p className="mt-1 font-semibold text-white/90">{t("notSentYet")}</p>
        </div>
        <a href="tel:112" className="flex min-h-16 items-center justify-center gap-2 rounded-2xl border-2 border-alert bg-surface text-xl font-bold text-alert-text"><Icon name="phone" />{t("call112")}</a>
        {numbers.length > 0 ? (
          <a href={smsHref(numbers, body)} onClick={() => setOpened(true)} className="flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-ink px-4 text-center text-lg font-semibold text-on-ink"><Icon name="message" />{t("sendAll")}</a>
        ) : <QuickAddContact />}
        {opened && <p role="status" className="text-sm">{t("smsOpened")}</p>}
        <p role="status" className="rounded-2xl bg-surface-2 p-3 text-sm">
          <Icon name="gps" className="mr-1 inline h-4 w-4 align-[-2px]" />
          {fix ? <>{fix.accuracy_m != null ? t("location", { m: String(fix.accuracy_m) }) : t("locationFound")} {t("locationAge", { s: String(Math.max(0, Math.round((now - new Date(fix.at).getTime()) / 1000))) })}</>
            : geoErr === "denied" ? t("locationDenied") : geoErr ? t("locationUnavailable") : t("locating")}
        </p>
        {data.contacts.length > 0 && (
          <ul className="flex flex-col gap-2">
            {data.contacts.map((c) => (
              <li key={c.id} className="grid grid-cols-2 gap-2">
                <a href={smsHref([c.phone], body)} onClick={() => setOpened(true)} className="flex min-h-12 items-center justify-center rounded-xl border-2 border-ink px-2 text-center font-semibold">{t("sendOne", { name: c.name })}</a>
                <a href={telHref(c.phone)} className="flex min-h-12 items-center justify-center rounded-xl border-2 border-ink px-2 text-center font-semibold">{t("callOne", { name: c.name })}</a>
              </li>
            ))}
          </ul>
        )}
        <div className="grid grid-cols-2 gap-2">
          {typeof navigator !== "undefined" && "share" in navigator && (
            <Button variant="secondary" onClick={() => { navigator.share({ title: t("shareTitle", { name: data.name }), text: body }).catch(() => undefined); }}><Icon name="share" className="h-5 w-5" />{t("share")}</Button>
          )}
          <Button variant="secondary" onClick={() => scheduleCall(0)}><Icon name="phoneIn" className="h-5 w-5" />{t("fake.now")}</Button>
        </div>
        <p className="text-sm text-muted">{t("keepOpen")}</p>
        <Button variant="safe" onClick={() => setConfirm(true)}>{t("end")}</Button>
      </div>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title={t("endTitle")} body={t("endBody")} confirmLabel={t("endConfirm")} tone="safe" onConfirm={end} />
    </div>
  );
}

/** Add a contact without leaving the SOS screen (the SOS stays on top of every page). */
function QuickAddContact() {
  const t = useTranslations("device");
  const { data, update } = useDevice();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4" onSubmit={(e) => {
      e.preventDefault();
      const r = addDeviceContact(data, name, phone, typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()));
      if (typeof r === "string") { setErr(r === "name" ? t("errContactName") : r === "phone" ? t("errPhone") : r === "duplicate" ? t("errDuplicate") : t("errFull", { max: "5" })); return; }
      update(() => r);
    }}>
      <p className="font-semibold">{t("noContactsSos")}</p>
      <TextField label={t("contactName")} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      <TextField label={t("contactPhone")} type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      {err && <p role="alert" className="text-sm text-alert-text">{err}</p>}
      <Button type="submit" variant="secondary">{t("add")}</Button>
    </form>
  );
}

/** Journey check-in on this phone. When time is up she has 60 s to answer before an SOS starts. */
function JourneyWatch() {
  const tj = useTranslations("device.journey");
  const { data, update, trigger, speak } = useDevice();
  const now = useNow(1000);
  const due = new Date(data.journey!.dueAt).getTime();
  const left = Math.ceil((due + 60000 - now) / 1000);
  const fired = useRef(false);
  const overdue = now >= due;
  useEffect(() => { if (overdue) { navigator.vibrate?.([500, 300, 500]); speak(tj("dueSay")); } }, [overdue, speak, tj]);
  useEffect(() => {
    if (overdue && left <= 0 && !fired.current) { fired.current = true; update(endJourney); trigger("danger", "journey"); }
  }, [overdue, left, update, trigger]);
  if (!overdue) return null;
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="jw-t" className="fixed inset-0 z-[65] flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-sm rounded-3xl bg-surface p-6 text-center shadow-2xl">
        <p className="text-sm font-bold uppercase tracking-widest text-muted">{tj("dueEyebrow")}</p>
        <h2 id="jw-t" className="mt-2 font-display text-2xl font-bold">{tj("dueTitle")}</h2>
        <p className="mt-1">{tj("dueBody", { dest: data.journey!.dest || tj("destUnknown") })}</p>
        <p aria-live="assertive" className="my-3 font-display text-6xl font-bold tabular-nums text-alert-text">{Math.max(0, left)}</p>
        <div className="flex flex-col gap-2">
          <Button variant="safe" onClick={() => update(endJourney)}>{tj("arrived")}</Button>
          <Button variant="secondary" onClick={() => update((d) => extendJourney(d, 15))}>{tj("extend")}</Button>
          <Button variant="alert" onClick={() => { fired.current = true; update(endJourney); trigger("danger"); }}>{tj("sosNow")}</Button>
        </div>
      </div>
    </div>
  );
}

type Rec = { lang: string; interimResults: boolean; maxAlternatives: number; start: () => void; stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };

function VoiceSheet({ onClose }: { onClose: () => void }) {
  const tv = useTranslations("device.voice");
  const { data, trigger, shareLocation, update } = useDevice();
  const { lang } = useLang();
  const [heard, setHeard] = useState("");
  const [state, setState] = useState<"listening" | "done" | "unsupported" | "blocked">("listening");
  const [result, setResult] = useState<string | null>(null);
  const [callTarget, setCallTarget] = useState<DeviceContact | null>(null);
  const rec = useRef<Rec | null>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const R = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!R) { setState("unsupported"); return; }
    const r = new R();
    r.lang = SPEECH_LANG[lang]; r.interimResults = true; r.maxAlternatives = 1;
    r.onresult = (e) => {
      const said = Array.from(e.results).map((x) => x[0]!.transcript).join(" ");
      setHeard(said);
      if (hasSafeWord(said, data.settings.safeWord)) { r.stop(); onClose(); trigger("danger", "safeword"); return; }
      const last = e.results[e.results.length - 1]!;
      if (!last.isFinal) return;
      setState("done");
      const person = findContactInSpeech(said, data.contacts);
      if (person) {
        // Phones only place a call from a tap: show a big call button and try to open the dialler too.
        setCallTarget(person);
        setResult(tv("tapToCall", { name: person.name }));
        try { window.location.href = telHref(person.phone); } catch { /* blocked: the button remains */ }
        return;
      }
      const m = matchIntent(said, lang, data.contacts.map((c) => c.name));
      if (m.kind !== "match") { setResult(tv("notUnderstood")); return; }
      const { intent, contact } = m.match;
      if (intent === "start_sos") { onClose(); trigger(data.settings.level, "voice"); }
      else if (intent === "call_112") { setCallTarget({ id: "112", name: "112", phone: "112" }); setResult(tv("tapToCall", { name: "112" })); try { window.location.href = "tel:112"; } catch { /* button remains */ } }
      else if (intent === "call_contact") {
        const c = data.contacts.find((x) => x.name.toLowerCase() === contact?.toLowerCase());
        if (c) { setCallTarget(c); setResult(tv("tapToCall", { name: c.name })); } else setResult(tv("noSuchContact"));
      } else if (intent === "share_location") { void shareLocation(); onClose(); }
      else if (intent === "i_am_safe") { update((d) => endSos(d, new Date())); setResult(tv("safeDone")); }
      else if (intent === "find_help") window.location.href = document.baseURI.replace(/device\/?.*$/, "emergency/");
      else setResult(tv("notHere"));
    };
    r.onerror = (e) => setState(e.error === "not-allowed" ? "blocked" : "done");
    r.onend = () => setState((s) => (s === "listening" ? "done" : s));
    rec.current = r;
    try { r.start(); } catch { setState("unsupported"); }
    return () => { r.onresult = null; r.onend = null; try { r.stop(); } catch { /* stopped */ } };
  }, [data, lang, onClose, shareLocation, tv, trigger, update]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="vs-t" className="fixed inset-0 z-[65] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl bg-surface p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-3xl">
        <div className="flex items-start justify-between">
          <h2 id="vs-t" className="font-display text-xl font-semibold">{tv("title")}</h2>
          <button type="button" onClick={onClose} className="-mr-2 -mt-2 flex h-12 w-12 items-center justify-center rounded-full" aria-label={tv("close")}><Icon name="x" /></button>
        </div>
        <div className="my-6 flex justify-center">
          <span className={`relative flex h-20 w-20 items-center justify-center rounded-full ${state === "listening" ? "rk-ring bg-alert text-alert" : "bg-surface-2 text-ink"}`}>
            <span className="relative text-white"><Icon name="mic" className={`h-9 w-9 ${state === "listening" ? "" : "text-ink"}`} /></span>
          </span>
        </div>
        <p role="status" className="min-h-6 text-center font-semibold">
          {state === "listening" ? tv("listening") : state === "unsupported" ? tv("unsupported") : state === "blocked" ? tv("blocked") : result ?? tv("stopped")}
        </p>
        {heard && <p className="mt-2 text-center text-muted">“{heard}”</p>}
        {callTarget && (
          <a href={telHref(callTarget.phone)} className="mt-4 flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-teal text-lg font-bold text-white dark:text-paper">
            <Icon name="phone" />{tv("callName", { name: callTarget.name })}
          </a>
        )}
        <p className="mt-4 text-sm text-muted">{data.settings.safeWord ? tv("hintSafeWord", { word: data.settings.safeWord }) : tv("hint")}</p>
      </div>
    </div>
  );
}

export function useDateTime() {
  const f = useFormatter();
  return (iso: string) => f.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
}
