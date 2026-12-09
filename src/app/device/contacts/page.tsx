"use client";
// Trusted Circle on this phone (D31): up to five people, stored only in this browser, plus a test alert.
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/basic";
import { TextField } from "@/components/ui/forms";
import { BottomSheet, ConfirmDialog } from "@/components/ui/dialogs";
import { useDevice } from "@/components/device/DeviceApp";
import { Icon } from "@/components/device/Icon";
import { smsHref, telHref } from "@/lib/contacts";
import { addDeviceContact, removeDeviceContact, MAX_DEVICE_CONTACTS, type DeviceContact } from "@/lib/device";

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

export default function ContactsPage() {
  const t = useTranslations("device");
  const { data, update } = useDevice();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [removing, setRemoving] = useState<DeviceContact | null>(null);
  const [tested, setTested] = useState(false);
  const full = data.contacts.length >= MAX_DEVICE_CONTACTS;
  const testBody = t("testSms", { name: data.name });

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div>
        <h1 className="font-display text-3xl font-bold">{t("circleTitle")}</h1>
        <p className="text-muted">{t("circleLead", { max: String(MAX_DEVICE_CONTACTS) })}</p>
      </div>

      {data.contacts.length === 0 ? (
        <div className="rounded-3xl border border-line bg-surface px-6 py-10 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-surface-2"><Icon name="users" /></span>
          <h2 className="mt-3 font-display text-xl font-semibold">{t("circleEmpty")}</h2>
          <p className="mx-auto mt-1 max-w-xs text-muted">{t("circleEmptyBody")}</p>
        </div>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {data.contacts.map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
              <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink font-display text-lg font-bold text-on-ink">{c.name[0]?.toUpperCase()}</span>
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span><span className="block text-sm text-muted">{c.phone}</span></span>
              <a href={telHref(c.phone)} className="flex h-12 w-12 items-center justify-center rounded-full border border-line" aria-label={t("callOne", { name: c.name })}><Icon name="phone" className="h-5 w-5" /></a>
              <button type="button" onClick={() => setRemoving(c)} className="flex h-12 w-12 items-center justify-center rounded-full border border-line" aria-label={t("remove", { name: c.name })}><Icon name="x" className="h-5 w-5" /></button>
            </li>
          ))}
        </ul>
      )}

      <Button onClick={() => { setErr(null); setAdding(true); }} disabled={full} className="min-h-14 rounded-2xl text-lg"><Icon name="plus" className="h-5 w-5" />{t("add")}</Button>
      <p className="text-center text-sm text-muted">{t("circleCount", { n: String(data.contacts.length), max: String(MAX_DEVICE_CONTACTS) })}</p>

      <section aria-labelledby="test-h" className="rounded-3xl border border-line bg-surface p-4">
        <h2 id="test-h" className="flex items-center gap-2 font-semibold"><Icon name="shield" className="h-5 w-5 text-teal" />{t("testTitle")}</h2>
        <p className="mt-1 text-sm text-muted">{t("testBody")}</p>
        {data.contacts.length > 0
          ? <a href={smsHref(data.contacts.map((c) => c.phone), testBody)} onClick={() => setTested(true)} className="mt-3 flex min-h-12 items-center justify-center rounded-xl border-2 border-ink font-semibold">{t("testSend")}</a>
          : <p className="mt-3 text-sm">{t("testNeedsContact")}</p>}
        {tested && <p role="status" className="mt-2 text-sm">{t("smsOpened")}</p>}
      </section>
      <p className="text-center text-sm text-muted">{t("circlePrivate")}</p>

      <BottomSheet open={adding} onOpenChange={setAdding} title={t("add")}>
        <form className="flex flex-col gap-3" onSubmit={(e) => {
          e.preventDefault();
          const r = addDeviceContact(data, name, phone, newId());
          if (typeof r === "string") {
            setErr(r === "name" ? t("errContactName") : r === "phone" ? t("errPhone") : r === "duplicate" ? t("errDuplicate") : t("errFull", { max: String(MAX_DEVICE_CONTACTS) }));
            return;
          }
          update(() => r); setName(""); setPhone(""); setAdding(false);
        }}>
          <TextField label={t("contactName")} value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} />
          <TextField label={t("contactPhone")} hint={t("contactPhoneHint")} type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          {err && <p role="alert" className="text-sm text-alert-text">{err}</p>}
          <p className="text-sm text-muted">{t("tellThem")}</p>
          <Button type="submit">{t("save")}</Button>
        </form>
      </BottomSheet>
      <ConfirmDialog open={!!removing} onOpenChange={(o) => { if (!o) setRemoving(null); }} title={t("removeTitle", { name: removing?.name ?? "" })} body={t("removeBody")}
        confirmLabel={t("removeConfirm")} tone="alert" onConfirm={() => { if (removing) update((d) => removeDeviceContact(d, removing.id)); setRemoving(null); }} />
    </div>
  );
}
