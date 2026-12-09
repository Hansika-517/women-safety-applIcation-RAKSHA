"use client";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations, useFormatter } from "next-intl";
import { PageTitle, Banner, Button, Loading, ErrorState, LinkButton } from "@/components/ui/basic";
import { StatusPath } from "@/components/ui/status";
import { PinDialog } from "@/components/ui/dialogs";
import { LiveSender } from "@/components/app/LiveSender";
import { usePoll, useNow } from "@/lib/hooks";
import { supabase, rpc } from "@/lib/supabase";

interface J { id: string; destination_label: string | null; status: "active" | "overdue" | "alerted" | "completed" | "cancelled"; due_at: string; grace_until: string | null; share_session_id: string | null; incident_id: string | null; started_at: string }

export default function JourneyView() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("journey");
  const f = useFormatter();
  const router = useRouter();
  const now = useNow(1000);
  const { data: j, error, loading, reload } = usePoll<J | null>(async () => {
    const { data, error } = await supabase().from("journeys").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data as J | null;
  }, 5000, [id]);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinErr, setPinErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  if (loading && !j) return <Loading />;
  if (error && !j) return <ErrorState onRetry={reload} />;
  if (!j) return <Banner tone="warn">{t("notFound")}</Banner>;
  const open = j.status === "active" || j.status === "overdue";
  const due = new Date(j.due_at).getTime();
  const left = Math.round((due - now) / 1000);
  const graceLeft = j.grace_until ? Math.round((new Date(j.grace_until).getTime() - now) / 1000) : null;
  const stepIdx = { active: 1, overdue: 2, alerted: 2, completed: 3, cancelled: 3 }[j.status];
  const mmss = (s: number) => `${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, "0")}`;

  const checkin = async () => {
    const r = await rpc<{ ok: boolean; reason?: string; incident_id?: string }>("journey_checkin", { p_journey: id });
    if (!r.ok && r.reason === "alert_sent") setMsg(t("alertAlreadySent"));
    reload();
  };
  const extend = async (m: number) => { await rpc("journey_extend", { p_journey: id, p_minutes: m }); reload(); };
  const cancel = async (pin: string | null) => {
    const r = await rpc<{ ok: boolean; reason?: string }>("journey_cancel", { p_journey: id, p_pin: pin });
    if (!r.ok) { setPinErr(t("pinWrong")); return; }
    setPinOpen(false); reload();
  };

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("viewTitle")} />
      <h1 className="font-display text-2xl font-semibold">{j.destination_label ? t("to", { dest: j.destination_label }) : t("viewTitle")}</h1>
      <StatusPath steps={["planned", "travelling", "due", "arrived"].map((s) => ({ id: s, label: t(`path.${s}`) }))} current={stepIdx} failed={j.status === "alerted"} />
      {j.status === "active" && <p className="text-lg" aria-live="polite">{left > 0 ? t("dueIn", { time: mmss(left), at: f.dateTime(new Date(j.due_at), { timeStyle: "short" }) }) : t("dueNow")}</p>}
      {j.status === "overdue" && (
        <Banner tone="alert" role="alert" title={t("overdueTitle")}>{graceLeft != null && graceLeft > 0 ? t("overdueBody", { time: mmss(graceLeft) }) : t("overdueSending")}</Banner>
      )}
      {j.status === "alerted" && (
        <Banner tone="alert" role="alert" title={t("alertedTitle")} action={j.incident_id && <LinkButton href={`/sos/${j.incident_id}`} variant="alert">{t("openAlert")}</LinkButton>}>{t("alertedBody")}</Banner>
      )}
      {j.status === "completed" && <Banner tone="safe" title={t("completedTitle")}>{t("completedBody")}</Banner>}
      {j.status === "cancelled" && <Banner tone="info" title={t("cancelledTitle")}>{t("cancelledBody")}</Banner>}
      {msg && <Banner tone="warn">{msg}</Banner>}
      {open && (
        <>
          <Button variant="safe" className="min-h-16 text-lg" onClick={checkin}>{t("checkin")}</Button>
          <div className="grid grid-cols-3 gap-2">{[10, 20, 30].map((m) => <Button key={m} variant="secondary" onClick={() => extend(m)}>{t("extend", { n: m })}</Button>)}</div>
          {j.share_session_id && <LiveSender sessionId={j.share_session_id} />}
          <Banner tone="info">{t("serverNote")}</Banner>
          <Button variant="ghost" onClick={() => { setPinErr(null); setPinOpen(true); }}>{t("cancel")}</Button>
        </>
      )}
      {!open && <div className="flex gap-2"><Button onClick={() => router.push("/journey")}>{t("newJourney")}</Button><Link href="/home" className="inline-flex min-h-12 items-center px-3 font-semibold underline">{t("home")}</Link></div>}
      <PinDialog open={pinOpen} onOpenChange={setPinOpen} title={t("cancelTitle")} body={t("cancelBody")} error={pinErr} onSubmit={cancel} />
    </div>
  );
}
