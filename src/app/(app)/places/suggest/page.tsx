"use client";
// Community suggestion (F7/M3): appears as "Community suggestion (unverified)" only after a moderator approves it.
import { useState } from "react";
import { useTranslations } from "next-intl";
import { PageTitle, PageHeader, Banner, Button } from "@/components/ui/basic";
import { TextField, Select } from "@/components/ui/forms";
import { PointPicker } from "@/components/app/PointPicker";
import { MySubmissions } from "@/components/app/MySubmissions";
import { rpc } from "@/lib/supabase";
import { PLACE_KINDS as KINDS } from "@/lib/places";

export default function Suggest() {
  const t = useTranslations("places");
  const [name, setName] = useState("");
  const [kind, setKind] = useState<string>("safe_place");
  const [pt, setPt] = useState<{ lat: number; lng: number } | null>(null);
  const [address, setAddress] = useState("");
  const [hours, setHours] = useState("");
  const [msg, setMsg] = useState<{ tone: "safe" | "warn"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [n, setN] = useState(0);
  const submit = async () => {
    setBusy(true);
    try {
      const r = await rpc<{ ok: boolean; reason?: string }>("place_apply", { p_kind: "community_suggestion", p_place_kind: kind, p_name: name.trim(), p_lat: pt!.lat, p_lng: pt!.lng,
        p_address: address, p_phone: null, p_hours: hours, p_offers: [], p_contact_person: null, p_commitment: false });
      setMsg(r.ok ? { tone: "safe", text: t("suggestThanks") } : { tone: "warn", text: t(r.reason === "duplicate" ? "duplicate" : "rateLimited") });
      if (r.ok) { setName(""); setAddress(""); setHours(""); setN(n + 1); }
    } catch { setMsg({ tone: "warn", text: t("submitFailed") }); }
    setBusy(false);
  };
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("suggestTitle")} />
      <PageHeader title={t("suggestTitle")} lead={t("suggestLead")} />
      <TextField label={t("placeName")} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      <Select label={t("placeKind")} value={kind} onChange={(e) => setKind(e.target.value)} options={KINDS.map((k) => ({ value: k, label: t(`kind.${k}`) }))} />
      <PointPicker value={pt} onChange={setPt} />
      <TextField label={t("address")} value={address} maxLength={200} onChange={(e) => setAddress(e.target.value)} />
      <TextField label={t("hours")} hint={t("hoursHint")} value={hours} maxLength={80} onChange={(e) => setHours(e.target.value)} />
      {msg && <Banner tone={msg.tone} role="status">{msg.text}</Banner>}
      <Button onClick={submit} disabled={busy || name.trim().length < 2 || !pt}>{t("submit")}</Button>
      <MySubmissions key={n} />
    </div>
  );
}
