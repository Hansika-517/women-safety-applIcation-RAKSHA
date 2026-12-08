"use client";
// Privacy-first live sharing (M5): choose who and for how long; Stop revokes access on the server.
import { useState } from "react";
import { useTranslations, useFormatter } from "next-intl";
import { PageTitle, PageHeader, Banner, Button, Loading } from "@/components/ui/basic";
import { Select, Checkbox } from "@/components/ui/forms";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { RecipientPicker } from "@/components/app/RecipientPicker";
import { LiveSender } from "@/components/app/LiveSender";
import { useAsync, useOnline } from "@/lib/hooks";
import { supabase, rpc, pokeDispatcher } from "@/lib/supabase";
import { batterySupported } from "@/lib/location";

export default function Share() {
  const t = useTranslations("share");
  const f = useFormatter();
  const online = useOnline();
  const active = useAsync(async () => (await supabase().from("share_sessions").select("id,purpose,started_at,expires_at,stopped_at")
    .eq("purpose", "manual").is("stopped_at", null).gt("expires_at", new Date().toISOString()).order("started_at", { ascending: false }).limit(1)).data?.[0] ?? null);
  const [ids, setIds] = useState<string[]>([]);
  const [mins, setMins] = useState("60");
  const [battery, setBattery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [stopState, setStopState] = useState<"idle" | "pending" | "done">("idle");

  const start = async () => {
    setBusy(true); setErr(null);
    try {
      await rpc("share_start", { p_contact_ids: ids, p_minutes: Number(mins), p_battery_threshold: battery ? 15 : null });
      pokeDispatcher(); active.reload();
    } catch { setErr(t("startFailed")); }
    setBusy(false);
  };
  const stop = async () => {
    setConfirmStop(false);
    setStopState("pending");
    try { await rpc("share_stop", { p_session: active.data!.id }); pokeDispatcher(); setStopState("done"); active.reload(); }
    catch { setStopState("pending"); }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} lead={t("lead")} />
      {active.loading ? <Loading /> : active.data ? (
        <>
          <Banner tone="safe" title={t("activeTitle")}>{t("activeUntil", { time: f.dateTime(new Date(active.data.expires_at!), { timeStyle: "short" }) })}</Banner>
          {stopState !== "pending" && <LiveSender sessionId={active.data.id} onStopped={() => active.reload()} />}
          {stopState === "pending" && <Banner tone="warn" role="status" title={t("stopPending")}>{online ? t("stopPendingBody") : t("stopOffline")}</Banner>}
          <Button variant="primary" className="min-h-14 text-lg" onClick={() => setConfirmStop(true)}>{t("stop")}</Button>
          <p className="text-sm text-muted">{t("recallNote")}</p>
        </>
      ) : (
        <>
          {stopState === "done" && <Banner tone="safe" role="status">{t("stopped")}</Banner>}
          <RecipientPicker value={ids} onChange={setIds} />
          <Select label={t("duration")} value={mins} onChange={(e) => setMins(e.target.value)}
            options={[15, 30, 60, 120, 240, 480].map((m) => ({ value: String(m), label: t("minutes", { n: m }) }))} />
          {batterySupported() ? <Checkbox label={t("battery")} hint={t("batteryHint")} checked={battery} onChange={(e) => setBattery(e.target.checked)} />
            : <p className="text-sm text-muted">{t("batteryUnsupported")}</p>}
          <Banner tone="info">{t("browserLimit")}</Banner>
          {err && <p role="alert" className="font-semibold text-alert-text">{err}</p>}
          <Button onClick={start} disabled={busy || ids.length === 0 || !online}>{t("start")}</Button>
        </>
      )}
      <ConfirmDialog open={confirmStop} onOpenChange={setConfirmStop} title={t("stopTitle")} body={t("stopBody")} confirmLabel={t("stop")} onConfirm={stop} />
    </div>
  );
}
