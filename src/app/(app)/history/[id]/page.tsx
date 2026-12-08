"use client";
// Timeline with server timestamps. Exportable as a personal record, explicitly NOT legal evidence.
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useTranslations, useFormatter } from "next-intl";
import { PageTitle, Banner, Button, Loading, ErrorState, Card } from "@/components/ui/basic";
import { TextArea } from "@/components/ui/forms";
import { DeliveryRow } from "@/components/ui/status";
import { useAsync } from "@/lib/hooks";
import { rpc } from "@/lib/supabase";
import { viewIncident } from "@/lib/incident";

export default function HistoryItem() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("history");
  const tt = useTranslations("events");
  const f = useFormatter();
  const v = useAsync(() => viewIncident(id), [id]);
  const notesQ = useAsync(async () => (await rpc<{ id: string; notes: string | null }[]>("incident_history")).find((r) => r.id === id)?.notes ?? "", [id]);
  const [notes, setNotes] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (notesQ.data != null) setNotes(notesQ.data); }, [notesQ.data]);
  if (v.loading) return <Loading />;
  if (v.error) return <ErrorState onRetry={v.reload} />;
  const i = v.data;
  if (!i || i.masked) return <Banner tone="info">{t("notAvailable")}</Banner>;
  const dt = (s: string) => f.dateTime(new Date(s), { dateStyle: "medium", timeStyle: "medium" });
  const save = async () => { await rpc("incident_set_notes", { p_incident: id, p_notes: notes.slice(0, 2000) }); setSaved(true); };
  return (
    <div className="flex flex-col gap-4 print:text-black">
      <PageTitle title={t("itemTitle")} />
      <h1 className="font-display text-2xl font-semibold">{t("itemTitle")}{i.is_test ? ` (${t("drill")})` : ""}</h1>
      <Banner tone="warn" title={t("notEvidenceTitle")}>{t("notEvidence")}</Banner>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="font-semibold">{t("started")}</dt><dd>{dt(i.started_at)}</dd>
        {i.device_created_at && <><dt className="font-semibold">{t("deviceTime")}</dt><dd>{dt(i.device_created_at)}</dd></>}
        <dt className="font-semibold">{t("statusLabel")}</dt><dd>{t(`status.${i.status}`)}</dd>
        {i.resolved_at && <><dt className="font-semibold">{t("ended")}</dt><dd>{dt(i.resolved_at)}</dd></>}
      </dl>
      <section>
        <h2 className="mb-2 font-display text-xl font-semibold">{t("timeline")}</h2>
        <ol className="flex flex-col gap-1 border-l-2 border-line pl-4">
          {i.events.filter((e) => e.type !== "duress_pin").map((e, k) => <li key={k} className="text-sm"><span className="font-mono text-muted">{dt(e.at)}</span> · {tt.has(e.type) ? tt(e.type) : e.type}</li>)}
        </ol>
      </section>
      {i.contacts.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-display text-xl font-semibold">{t("deliveries")}</h2>
          {i.contacts.map((c) => <Card key={c.contact_id}><DeliveryRow c={c} /></Card>)}
        </section>
      )}
      <section className="flex flex-col gap-2 print:hidden">
        <TextArea label={t("notes")} hint={t("notesHint")} rows={4} maxLength={2000} value={notes} onChange={(e) => { setNotes(e.target.value); setSaved(false); }} />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={save}>{t("saveNotes")}</Button>
          <Button variant="ghost" onClick={() => window.print()}>{t("print")}</Button>
        </div>
        {saved && <p role="status" className="font-semibold text-safe-text">{t("notesSaved")}</p>}
      </section>
      {notes && <p className="hidden whitespace-pre-wrap print:block">{notes}</p>}
    </div>
  );
}
