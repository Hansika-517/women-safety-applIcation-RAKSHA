"use client";
// Partner application (F7/M3): a business or organisation commits to being a safe place. A moderator checks it
// (phone call or visit) before it is listed as Partner. Nothing is listed automatically.
import { useState } from "react";
import { useTranslations } from "next-intl";
import { PageTitle, PageHeader, Banner, Button, Card } from "@/components/ui/basic";
import { TextField, Select, Checkbox } from "@/components/ui/forms";
import { PointPicker } from "@/components/app/PointPicker";
import { MySubmissions } from "@/components/app/MySubmissions";
import { rpc } from "@/lib/supabase";
import { normalisePhone } from "@/lib/contacts";
import { PLACE_KINDS } from "@/lib/places";

const OFFERS = ["wait_inside", "phone_charging", "call_help", "water", "first_aid", "staff_24h"] as const;

export default function PartnerApply() {
  const t = useTranslations("partner");
  const tp = useTranslations("places");
  const [f, setF] = useState({ name: "", kind: "shop", address: "", phone: "", hours: "", person: "" });
  const [offers, setOffers] = useState<string[]>([]);
  const [pt, setPt] = useState<{ lat: number; lng: number } | null>(null);
  const [commit, setCommit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "safe" | "warn"; text: string } | null>(null);
  const [n, setN] = useState(0);
  const phone = normalisePhone(f.phone);
  const submit = async () => {
    setBusy(true);
    try {
      const r = await rpc<{ ok: boolean; reason?: string }>("place_apply", { p_kind: "partner", p_place_kind: f.kind, p_name: f.name.trim(), p_lat: pt!.lat, p_lng: pt!.lng,
        p_address: f.address, p_phone: phone, p_hours: f.hours, p_offers: offers, p_contact_person: f.person, p_commitment: commit });
      setMsg(r.ok ? { tone: "safe", text: t("thanks") } : { tone: "warn", text: tp("rateLimited") });
      if (r.ok) setN(n + 1);
    } catch { setMsg({ tone: "warn", text: tp("submitFailed") }); }
    setBusy(false);
  };
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("applyTitle")} />
      <PageHeader title={t("applyTitle")} lead={t("applyLead")} />
      <TextField label={tp("placeName")} value={f.name} maxLength={120} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <Select label={tp("placeKind")} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} options={PLACE_KINDS.map((k) => ({ value: k, label: tp(`kind.${k}`) }))} />
      <PointPicker value={pt} onChange={setPt} />
      <TextField label={tp("address")} value={f.address} maxLength={200} onChange={(e) => setF({ ...f, address: e.target.value })} />
      <TextField label={t("phone")} type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} error={f.phone && !phone ? t("phoneInvalid") : null} />
      <TextField label={tp("hours")} hint={tp("hoursHint")} value={f.hours} maxLength={80} onChange={(e) => setF({ ...f, hours: e.target.value })} />
      <TextField label={t("person")} value={f.person} maxLength={80} onChange={(e) => setF({ ...f, person: e.target.value })} />
      <fieldset className="flex flex-col gap-1"><legend className="mb-1 font-semibold">{t("offers")}</legend>
        {OFFERS.map((o) => <Checkbox key={o} label={t(`offer.${o}`)} checked={offers.includes(o)} onChange={(e) => setOffers(e.target.checked ? [...offers, o] : offers.filter((x) => x !== o))} />)}
      </fieldset>
      <Card><h2 className="font-semibold">{t("commitmentTitle")}</h2><ul className="ml-5 list-disc text-sm">{[1, 2, 3, 4].map((i) => <li key={i}>{t(`commitment${i}`)}</li>)}</ul></Card>
      <Checkbox label={t("commit")} checked={commit} onChange={(e) => setCommit(e.target.checked)} />
      <Banner tone="info">{t("reviewNote")}</Banner>
      {msg && <Banner tone={msg.tone} role="status">{msg.text}</Banner>}
      <Button onClick={submit} disabled={busy || !commit || !pt || f.name.trim().length < 2 || !phone}>{tp("submit")}</Button>
      <MySubmissions key={n} />
    </div>
  );
}
