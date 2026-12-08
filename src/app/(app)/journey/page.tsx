"use client";
// Journey Safety Companion (F6): destination, expected arrival, contacts. A missed check-in prompts her,
// waits a grace period, then the SERVER alerts contacts with her last known location, even if her phone is off.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PageTitle, PageHeader, Banner, Button } from "@/components/ui/basic";
import { Checkbox, Select, TextField } from "@/components/ui/forms";
import { RecipientPicker } from "@/components/app/RecipientPicker";
import { rpc, supabase, pokeDispatcher, RakshaError } from "@/lib/supabase";
import { getFix } from "@/lib/location";
import { postLocation } from "@/lib/incident";

export default function JourneyStart() {
  const t = useTranslations("journey");
  const router = useRouter();
  const [dest, setDest] = useState("");
  const [mins, setMins] = useState("30");
  const [grace, setGrace] = useState("300");
  const [ids, setIds] = useState<string[]>([]);
  const [share, setShare] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    supabase().from("journeys").select("id").in("status", ["active", "overdue", "alerted"]).maybeSingle().then(({ data }) => { if (data) router.replace(`/journey/${data.id}`); });
  }, [router]);
  const start = async () => {
    setBusy(true); setErr(null);
    try {
      const due = new Date(Date.now() + Number(mins) * 60000).toISOString();
      const r = await rpc<{ journey_id: string; share_session_id: string }>("journey_start", { p_destination: dest.trim() || null, p_lat: null, p_lng: null, p_due_at: due, p_grace_s: Number(grace), p_contact_ids: ids, p_share: share });
      pokeDispatcher();
      getFix(8000).then((f) => postLocation(r.share_session_id, f)).catch(() => undefined);
      router.push(`/journey/${r.journey_id}`);
    } catch (e) { setErr(e instanceof RakshaError && e.code === "RAKSHA_JOURNEY_OPEN" ? t("alreadyOpen") : t("startFailed")); setBusy(false); }
  };
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} lead={t("lead")} />
      <TextField label={t("destination")} hint={t("destinationHint")} maxLength={120} value={dest} onChange={(e) => setDest(e.target.value)} />
      <Select label={t("arriveIn")} value={mins} onChange={(e) => setMins(e.target.value)} options={[10, 15, 20, 30, 45, 60, 90, 120, 180].map((m) => ({ value: String(m), label: t("minutes", { n: m }) }))} />
      <Select label={t("grace")} hint={t("graceHint")} value={grace} onChange={(e) => setGrace(e.target.value)} options={[120, 300, 600, 900].map((s) => ({ value: String(s), label: t("minutes", { n: s / 60 }) }))} />
      <RecipientPicker value={ids} onChange={setIds} />
      <Checkbox label={t("shareLive")} hint={t("shareLiveHint")} checked={share} onChange={(e) => setShare(e.target.checked)} />
      <Banner tone="info" title={t("limitsTitle")}>{t("limitsBody")}</Banner>
      {err && <p role="alert" className="font-semibold text-alert-text">{err}</p>}
      <Button onClick={start} disabled={busy || ids.length === 0}>{t("start")}</Button>
    </div>
  );
}
