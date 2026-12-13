"use client";
// Device-only Settings (D31, D32): language, SOS triggers, safe word, fake caller, accessibility, phone
// features done the web way (lock-screen SOS notification, shake, install), privacy and erasing data.
import { useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/basic";
import { TextField } from "@/components/ui/forms";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { LANGS, useLang } from "@/components/providers/I18n";
import { useDevice } from "@/components/device/DeviceApp";
import { Icon } from "@/components/device/Icon";
import { VoiceRecorder } from "@/components/device/VoiceRecorder";
import { withBase } from "@/lib/base-path";
import { getThemeChoice, onThemeChange, setThemeChoice, type ThemeChoice } from "@/lib/theme";
import { canPromptInstall, isInstalled, onInstallChange, promptInstall } from "@/lib/install";
import { eraseDevice, updateProfile, updateSettings, type Countdown, type DeviceSettings, type ProfileError } from "@/lib/device";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-3xl border border-line bg-surface p-5">
      <h2 id={id} className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-muted">{title}</h2>
      {children}
    </section>
  );
}
function Segmented<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button key={String(o.v)} type="button" role="radio" aria-checked={value === o.v} onClick={() => onChange(o.v)}
          className={`min-h-14 rounded-2xl border px-2 font-semibold transition ${value === o.v ? "border-ink bg-ink text-on-ink" : "border-line bg-surface hover:bg-surface-2"}`}>{o.label}</button>
      ))}
    </div>
  );
}
function Toggle({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1">
      <div><p className="font-semibold">{label}</p><p className="text-sm text-muted">{hint}</p></div>
      <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
        className={`relative mt-1 h-8 w-14 shrink-0 rounded-full transition ${on ? "bg-ink" : "bg-line"}`}>
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-7" : "left-1"}`} />
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const t = useTranslations("device.settings");
  const td = useTranslations("device");
  const { data, update, speak } = useDevice();
  const { lang, setLang } = useLang();
  const s = data.settings;
  const set = (patch: Partial<DeviceSettings>) => update((d) => updateSettings(d, patch));
  const [word, setWord] = useState(s.safeWord);
  const [wordSaved, setWordSaved] = useState(false);
  const [name, setName] = useState(data.name);
  const [phone, setPhone] = useState(data.phone);
  const [email, setEmail] = useState(data.email);
  const [profileErr, setProfileErr] = useState<ProfileError | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);
  const [shakeMsg, setShakeMsg] = useState<string | null>(null);
  const [lockMsg, setLockMsg] = useState<string | null>(null);
  const [installable, setInstallable] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [erase, setErase] = useState(false);
  const tt = useTranslations("theme");
  const [theme, setTheme] = useState<ThemeChoice>("system");
  useEffect(() => { const u = () => setTheme(getThemeChoice()); u(); return onThemeChange(u); }, []);
  useEffect(() => {
    const u = () => { setInstallable(canPromptInstall()); setInstalled(isInstalled()); };
    u(); return onInstallChange(u);
  }, []);

  const enableShake = async (on: boolean) => {
    setShakeMsg(null);
    if (!on) { set({ shake: false }); return; }
    if (typeof DeviceMotionEvent === "undefined") { setShakeMsg(t("shakeUnsupported")); return; }
    const req = (DeviceMotionEvent as unknown as { requestPermission?: () => Promise<"granted" | "denied"> }).requestPermission;
    if (req) { try { if ((await req()) !== "granted") { setShakeMsg(t("shakeDenied")); return; } } catch { setShakeMsg(t("shakeDenied")); return; } }
    set({ shake: true }); setShakeMsg(t("shakeOn"));
  };

  const lockScreen = async () => {
    setLockMsg(null);
    if (!("Notification" in window) || !("serviceWorker" in navigator)) { setLockMsg(t("lockUnsupported")); return; }
    const p = await Notification.requestPermission();
    if (p !== "granted") { setLockMsg(t("lockDenied")); return; }
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(t("lockNoteTitle"), {
      body: t("lockNoteBody"), tag: "raksha-sos-shortcut", requireInteraction: true, silent: true,
      icon: withBase("/icons/icon-192.png"), badge: withBase("/icons/badge-96.png"),
      data: { url: `${location.origin}${withBase("/device/?sos=1")}` },
      ...({ actions: [{ action: "sos", title: "SOS" }] } as object),
    });
    setLockMsg(t("lockOn"));
  };

  const countdowns: Countdown[] = [0, 3, 5, 10];
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="font-display text-3xl font-bold">{t("title")}</h1>

      <Section id="s-theme" title={tt("title")}>
        <Segmented label={tt("title")} value={theme} options={(["light", "dark", "system"] as const).map((v) => ({ v, label: tt(v) }))}
          onChange={(v) => { setThemeChoice(v); setTheme(v); }} />
      </Section>

      <Section id="s-lang" title={t("language")}>
        <Segmented label={t("language")} value={lang} options={LANGS.map((l) => ({ v: l.id, label: l.label }))} onChange={setLang} />
        {lang !== "en" && <p className="mt-2 text-sm text-muted">{t("langReview")}</p>}
      </Section>

      <Section id="s-trig" title={t("triggers")}>
        <p className="font-semibold">{t("countdown")}</p>
        <p className="mb-3 text-sm text-muted">{t("countdownHint")}</p>
        <Segmented label={t("countdown")} value={s.countdownS} options={countdowns.map((c) => ({ v: c, label: c === 0 ? t("off") : `${c} s` }))} onChange={(v) => set({ countdownS: v })} />
        <div className="mt-4"><Toggle label={t("shake")} hint={t("shakeHint")} on={s.shake} onChange={enableShake} /></div>
        {shakeMsg && <p role="status" className="mt-1 text-sm">{shakeMsg}</p>}
      </Section>

      <Section id="s-word" title={t("safeWord")}>
        <p className="mb-3 text-sm text-muted">{t("safeWordHint")}</p>
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); set({ safeWord: word }); setWordSaved(true); }}>
          <div className="flex-1"><TextField label={t("safeWordLabel")} value={word} maxLength={40} onChange={(e) => { setWord(e.target.value); setWordSaved(false); }} /></div>
          <Button type="submit" className="min-h-[3.25rem]">{t("save")}</Button>
        </form>
        <p role="status" className="mt-2 text-sm text-muted">{wordSaved ? (word.trim() ? t("safeWordSaved", { word: word.trim().toLowerCase() }) : t("safeWordCleared")) : s.safeWord ? t("safeWordCurrent", { word: s.safeWord }) : t("safeWordNone")}</p>
      </Section>

      <Section id="s-acc" title={t("accessibility")}>
        <Toggle label={t("contrast")} hint={t("contrastHint")} on={s.highContrast} onChange={(v) => set({ highContrast: v })} />
        <p className="mb-2 mt-4 font-semibold">{t("textSize")}</p>
        <Segmented label={t("textSize")} value={s.textSize} options={[{ v: "small", label: t("small") }, { v: "standard", label: t("standard") }, { v: "large", label: t("large") }]} onChange={(v) => set({ textSize: v })} />
        <div className="mt-4"><Toggle label={t("voiceGuidance")} hint={t("voiceGuidanceHint")} on={s.voiceGuidance} onChange={(v) => {
          set({ voiceGuidance: v });
          if (v && window.speechSynthesis) { const u = new SpeechSynthesisUtterance(t("voiceOnSay")); window.speechSynthesis.speak(u); }
        }} /></div>
      </Section>

      <Section id="s-prof" title={t("profile")}>
        <form noValidate className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
          e.preventDefault();
          const r = updateProfile(data, name, phone, email);
          if (typeof r === "string") { setProfileErr(r); return; }
          setProfileErr(null); update(() => r); speak(t("saved")); setProfileSaved(true);
        }}>
          <TextField label={t("yourName")} autoComplete="name" value={name} maxLength={60} error={profileErr === "name" ? td("errName") : null} onChange={(e) => { setName(e.target.value); setProfileSaved(false); }} />
          <TextField label={td("yourPhone")} type="tel" inputMode="tel" autoComplete="tel" value={phone} maxLength={20} error={profileErr === "phone" ? td("errPhone") : null} onChange={(e) => { setPhone(e.target.value); setProfileSaved(false); }} />
          <div className="sm:col-span-2"><TextField label={td("yourEmail")} type="email" inputMode="email" autoComplete="email" value={email} maxLength={120} error={profileErr === "email" ? td("errEmail") : null} onChange={(e) => { setEmail(e.target.value); setProfileSaved(false); }} /></div>
          <Button type="submit" variant="secondary" className="sm:col-span-2 sm:justify-self-start">{t("save")}</Button>
        </form>
        {profileSaved && <p role="status" className="mt-2 text-sm text-teal">{t("saved")}</p>}
        <div className="mt-3"><VoiceRecorder /></div>
        <div className="mt-3"><TextField label={t("caller")} hint={t("callerHint")} defaultValue={s.callerName} maxLength={30} onBlur={(e) => set({ callerName: e.target.value })} /></div>
      </Section>

      <Section id="s-phone" title={t("phoneFeatures")}>
        <p className="mb-4 text-sm text-muted">{t("phoneFeaturesLead")}</p>
        <ul className="flex flex-col gap-4">
          <li>
            <p className="font-semibold">{t("lockTitle")}</p>
            <p className="text-sm text-muted">{t("lockBody")}</p>
            <Button variant="secondary" className="mt-2" onClick={lockScreen}><Icon name="bell" className="h-5 w-5" />{t("lockButton")}</Button>
            {lockMsg && <p role="status" className="mt-1 text-sm">{lockMsg}</p>}
          </li>
          <li><p className="font-semibold">{t("volumeTitle")}</p><p className="text-sm text-muted">{t("volumeBody")}</p></li>
          <li><p className="font-semibold">{t("gpsTitle")}</p><p className="text-sm text-muted">{t("gpsBody")}</p></li>
          <li><p className="font-semibold">{t("smsTitle")}</p><p className="text-sm text-muted">{t("smsBody")}</p></li>
        </ul>
      </Section>

      <Section id="s-inst" title={t("install")}>
        {installed ? <p className="font-semibold text-teal">{t("installed")}</p> : installable ? (
          <><p className="mb-2 text-sm text-muted">{t("installReady")}</p><Button onClick={async () => { if (await promptInstall()) setInstalled(true); }}><Icon name="download" className="h-5 w-5" />{t("installButton")}</Button></>
        ) : <p className="text-sm text-muted">{t("installManual")}</p>}
      </Section>

      <Section id="s-priv" title={t("privacy")}>
        <p className="text-sm">{t("privacyBody")}</p>
        <Button variant="secondary" className="mt-3" onClick={() => setErase(true)}>{t("erase")}</Button>
      </Section>
      <ConfirmDialog open={erase} onOpenChange={setErase} title={t("eraseTitle")} body={t("eraseBody")} confirmLabel={t("erase")} tone="alert"
        onConfirm={() => { eraseDevice(); location.href = withBase("/"); }} />
    </div>
  );
}
