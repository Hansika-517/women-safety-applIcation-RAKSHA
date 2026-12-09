"use client";
// Device-only mode (D31): SOS without an account or a server. Everything is stored on this phone. The SOS
// opens her own SMS app with a prefilled message and her location; RAKSHA never claims a message was sent.
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Banner, Button, Card, PageHeader, PageTitle } from "@/components/ui/basic";
import { Checkbox, TextField } from "@/components/ui/forms";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { Call112, SOSButton } from "@/components/ui/sos";
import { useNow } from "@/lib/hooks";
import { osmLink, type Fix } from "@/lib/geo";
import { keepAwake, watch, type GeoError } from "@/lib/location";
import { smsHref, telHref } from "@/lib/contacts";
import {
  activeSos, addDeviceContact, endSos, eraseDevice, loadDevice, removeDeviceContact, saveDevice, setupDevice, startSos,
  MAX_DEVICE_CONTACTS, type DeviceData,
} from "@/lib/device";

const COUNTDOWN_S = 5;
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

export default function Page() { return <Suspense><DeviceMode /></Suspense>; }

function DeviceMode() {
  const t = useTranslations("device");
  const [data, setData] = useState<DeviceData | null>(null);
  const [countdownEnds, setCountdownEnds] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const params = useSearchParams();
  const shortcutUsed = useRef(false);

  useEffect(() => { setData(loadDevice()); }, []);
  const update = useCallback((d: DeviceData) => { saveDevice(d); setData(d); }, []);

  const trigger = useCallback(() => { setNotice(null); setCountdownEnds(Date.now() + COUNTDOWN_S * 1000); }, []);
  // The home-screen shortcut (?sos=1) starts the countdown, which can still be cancelled.
  useEffect(() => {
    if (!data?.adult || shortcutUsed.current || params.get("sos") !== "1") return;
    shortcutUsed.current = true;
    if (!activeSos(data)) trigger();
  }, [data, params, trigger]);

  if (!data) return <PageTitle title={t("title")} />;
  if (!data.adult) return <Setup data={data} onDone={update} />;

  const open = activeSos(data);
  if (open) return <ActiveSos data={data} onEnd={() => { update(endSos(data, new Date())); setNotice(t("ended")); }} />;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} lead={t("lead")} />
      <Banner tone="info" title={t("modeTitle")}>{t("modeBody")}</Banner>
      {notice && <SafeNotice data={data} text={notice} />}
      <div className="flex flex-col items-center gap-4 py-2">
        <SOSButton onTrigger={trigger} />
        <Call112 className="w-full max-w-xs" />
      </div>
      <Contacts data={data} onChange={update} />
      <History data={data} />
      <Erase onErase={() => { eraseDevice(); setData(loadDevice()); }} />
      <Banner tone="info" title={t("fullAppTitle")}>{t("fullAppBody")}</Banner>
      {countdownEnds !== null && (
        <Countdown endsAt={countdownEnds} onCancel={() => setCountdownEnds(null)}
          onDone={() => { setCountdownEnds(null); update(startSos(data, new Date())); }} />
      )}
    </div>
  );
}

function Setup({ data, onDone }: { data: DeviceData; onDone: (d: DeviceData) => void }) {
  const t = useTranslations("device");
  const [name, setName] = useState(data.name);
  const [adult, setAdult] = useState(false);
  const [err, setErr] = useState<"name" | "adult" | null>(null);
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} lead={t("lead")} />
      <Banner tone="info" title={t("modeTitle")}>{t("modeBody")}</Banner>
      <Call112 />
      <form className="flex flex-col gap-3" onSubmit={(e) => {
        e.preventDefault();
        const r = setupDevice(data, name, adult);
        if (typeof r === "string") setErr(r); else onDone(r);
      }}>
        <h2 className="font-display text-xl font-semibold">{t("setupTitle")}</h2>
        <TextField label={t("name")} hint={t("nameHint")} autoComplete="given-name" value={name} maxLength={60}
          error={err === "name" ? t("errName") : null} onChange={(e) => setName(e.target.value)} />
        <Checkbox label={t("adult")} checked={adult} onChange={(e) => setAdult(e.target.checked)} />
        {err === "adult" && <p role="alert" className="text-sm text-alert-text">{t("errAdult")}</p>}
        <Button type="submit">{t("start")}</Button>
      </form>
    </div>
  );
}

function Contacts({ data, onChange }: { data: DeviceData; onChange: (d: DeviceData) => void }) {
  const t = useTranslations("device");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const full = data.contacts.length >= MAX_DEVICE_CONTACTS;
  return (
    <Card>
      <h2 className="font-display text-xl font-semibold">{t("contactsTitle")}</h2>
      <p className="text-sm text-muted">{t("contactsLead", { max: MAX_DEVICE_CONTACTS })}</p>
      {data.contacts.length === 0 ? <p className="mt-3">{t("noContacts")}</p> : (
        <ul className="mt-3 flex flex-col divide-y divide-line">
          {data.contacts.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2">
              <span><span className="font-semibold">{c.name}</span><br /><span className="text-sm text-muted">{c.phone}</span></span>
              <Button variant="secondary" onClick={() => onChange(removeDeviceContact(data, c.id))}>
                <span aria-hidden>✕</span><span className="sr-only">{t("remove", { name: c.name })}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {full ? <p className="mt-3 text-sm">{t("errFull", { max: MAX_DEVICE_CONTACTS })}</p> : (
        <form className="mt-4 flex flex-col gap-3" onSubmit={(e) => {
          e.preventDefault();
          const r = addDeviceContact(data, name, phone, newId());
          if (typeof r === "string") {
            setErr(r === "name" ? t("errName") : r === "phone" ? t("errPhone") : r === "duplicate" ? t("errDuplicate") : t("errFull", { max: MAX_DEVICE_CONTACTS }));
            return;
          }
          setErr(null); setName(""); setPhone(""); onChange(r);
        }}>
          <TextField label={t("contactName")} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          <TextField label={t("contactPhone")} hint={t("contactPhoneHint")} type="tel" inputMode="tel" autoComplete="tel" value={phone}
            onChange={(e) => setPhone(e.target.value)} />
          {err && <p role="alert" className="text-sm text-alert-text">{err}</p>}
          <Button type="submit" variant="secondary">{t("add")}</Button>
        </form>
      )}
      {data.contacts.length > 0 && <p className="mt-3 text-sm text-muted">{t("tellThem")}</p>}
    </Card>
  );
}

function Countdown({ endsAt, onCancel, onDone }: { endsAt: number; onCancel: () => void; onDone: () => void }) {
  const ts = useTranslations("sos");
  const t = useTranslations("device");
  const now = useNow(200);
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const cancelRef = useRef<HTMLButtonElement>(null);
  const done = useRef(false);
  useEffect(() => { cancelRef.current?.focus(); }, []);
  useEffect(() => { if (left > 0) navigator.vibrate?.(80); }, [left]);
  useEffect(() => { if (left === 0 && !done.current) { done.current = true; onDone(); } }, [left, onDone]);
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="dev-cd-title" className="fixed inset-0 z-[60] flex flex-col items-center justify-between bg-alert p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-on-alert">
      <div className="mt-8 text-center">
        <h2 id="dev-cd-title" className="font-display text-2xl font-semibold">{t("countdownTitle")}</h2>
        <p aria-live="assertive" className="font-display text-[7rem] font-bold leading-none">{left}</p>
        <p className="mx-auto mt-2 max-w-xs">{t("countdownBody")}</p>
      </div>
      <div className="flex w-full max-w-sm flex-col gap-3">
        <button ref={cancelRef} type="button" onClick={onCancel} className="min-h-20 w-full rounded-2xl bg-white text-2xl font-bold text-[#1F1B3A]">{ts("cancel")}</button>
        <a href="tel:112" className="flex min-h-14 w-full items-center justify-center rounded-2xl border-2 border-white text-lg font-bold">{ts("call112")}</a>
      </div>
    </div>
  );
}

function ActiveSos({ data, onEnd }: { data: DeviceData; onEnd: () => void }) {
  const t = useTranslations("device");
  const ts = useTranslations("sos");
  const now = useNow(1000);
  const [fix, setFix] = useState<Fix | null>(null);
  const [geoErr, setGeoErr] = useState<GeoError | null>(null);
  const [opened, setOpened] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => { titleRef.current?.focus(); navigator.vibrate?.([200, 100, 200]); }, []);
  useEffect(() => watch((f) => { setFix(f); setGeoErr(null); }, setGeoErr), []);
  useEffect(() => {
    let release: (() => void) | null = null;
    keepAwake().then((r) => { release = r; });
    return () => release?.();
  }, []);

  const started = activeSos(data)?.startedAt ?? new Date().toISOString();
  const body = ts("smsBody", { name: data.name, time: new Date(started).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) })
    + (fix ? ` ${osmLink(fix.lat, fix.lng)}` : ` ${ts("smsNoLocation")}`);
  const numbers = data.contacts.map((c) => c.phone);
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4">
      <PageTitle title={t("activeTitle")} />
      <div className="rounded-2xl border-4 border-alert bg-alert-soft p-4">
        <h1 ref={titleRef} tabIndex={-1} className="font-display text-3xl font-bold text-alert-text outline-none">{t("activeTitle")}</h1>
        <p className="mt-1 font-semibold">{t("notSentYet")}</p>
      </div>
      <Call112 className="min-h-16 text-xl" />
      {numbers.length > 0 ? (
        <a href={smsHref(numbers, body)} onClick={() => setOpened(true)} className="flex min-h-16 items-center justify-center rounded-xl bg-ink px-4 text-center text-lg font-semibold text-on-ink">{t("sendAll")}</a>
      ) : <p>{t("noContacts")}</p>}
      {opened && <p role="status" className="text-sm">{ts("smsOpened")}</p>}
      {canShare && (
        <Button variant="secondary" onClick={() => { navigator.share({ title: t("shareTitle", { name: data.name }), text: body }).catch(() => undefined); }}>{t("share")}</Button>
      )}
      <p role="status" className="text-sm">
        {fix ? <>{fix.accuracy_m != null ? t("location", { m: fix.accuracy_m }) : t("locationFound")} {t("locationAge", { s: Math.max(0, Math.round((now - new Date(fix.at).getTime()) / 1000)) })}</>
          : geoErr === "denied" ? t("locationDenied") : geoErr ? t("locationUnavailable") : t("locating")}
      </p>
      <p className="text-sm text-muted">{t("keepOpen")}</p>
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
      <Button variant="safe" onClick={() => setConfirm(true)}>{t("end")}</Button>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title={t("endTitle")} body={t("endBody")} confirmLabel={t("endConfirm")} tone="safe"
        onConfirm={() => { setConfirm(false); onEnd(); }} />
    </div>
  );
}

function SafeNotice({ data, text }: { data: DeviceData; text: string }) {
  const t = useTranslations("device");
  return (
    <Banner tone="safe" role="status">
      {text}
      {data.contacts.length > 0 && (
        <div className="mt-2"><a href={smsHref(data.contacts.map((c) => c.phone), t("safeSms"))} className="inline-flex min-h-12 items-center font-semibold underline underline-offset-4">{t("textSafe")}</a></div>
      )}
    </Banner>
  );
}

function History({ data }: { data: DeviceData }) {
  const t = useTranslations("device");
  const f = useFormatter();
  if (data.sos.length === 0) return null;
  const fmt = (iso: string) => f.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
  return (
    <Card>
      <h2 className="font-display text-xl font-semibold">{t("historyTitle")}</h2>
      <ul className="mt-2 flex flex-col gap-1">
        {[...data.sos].reverse().slice(0, 5).map((s) => (
          <li key={s.startedAt}>{s.endedAt ? t("historyItem", { start: fmt(s.startedAt), end: fmt(s.endedAt) }) : t("historyOpen", { start: fmt(s.startedAt) })}</li>
        ))}
      </ul>
    </Card>
  );
}

function Erase({ onErase }: { onErase: () => void }) {
  const t = useTranslations("device");
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <h2 className="font-display text-xl font-semibold">{t("eraseTitle")}</h2>
      <p className="text-sm text-muted">{t("eraseBody")}</p>
      <div className="mt-3"><Button variant="secondary" onClick={() => setOpen(true)}>{t("erase")}</Button></div>
      <ConfirmDialog open={open} onOpenChange={setOpen} title={t("eraseTitle")} body={t("eraseBody")} confirmLabel={t("erase")} tone="alert"
        onConfirm={() => { setOpen(false); onErase(); }} />
    </Card>
  );
}
