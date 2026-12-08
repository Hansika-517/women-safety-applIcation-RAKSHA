"use client";
// Moderation queues (F7/M3/M4). Every decision needs a reason; approvals need the verification method.
import { useState } from "react";
import { useTranslations, useFormatter } from "next-intl";
import { PageTitle, PageHeader, Card, Button, Loading, ErrorState, EmptyState, Badge } from "@/components/ui/basic";
import { TextField, Select } from "@/components/ui/forms";
import { RoleGate } from "@/components/app/RoleGate";
import { useAsync } from "@/lib/hooks";
import { rpc, supabase, RakshaError } from "@/lib/supabase";

interface Q {
  applications: { id: string; kind: string; place_kind: string; name: string; address: string | null; phone: string | null; hours: string | null; offers: string[]; contact_person: string | null; commitment_accepted: boolean; created_at: string }[];
  reports: { id: string; place_name: string; place_hidden: boolean; category: string; serious: boolean; details: string | null; created_at: string }[];
  issues: { id: string; category: string; details: string | null; photo_path: string | null; created_at: string }[];
  expiring: { id: string; name: string; tier: string; verified_until: string }[];
}

function Decide({ actions, needsMethod, onDo }: { actions: string[]; needsMethod?: (a: string) => boolean; onDo: (a: string, reason: string, method: string) => Promise<void> }) {
  const t = useTranslations("moderate");
  const [reason, setReason] = useState("");
  const [method, setMethod] = useState("phone");
  const [err, setErr] = useState<string | null>(null);
  const run = async (a: string) => {
    setErr(null);
    try { await onDo(a, reason.trim(), method); } catch (e) { setErr(e instanceof RakshaError ? t(`err.${e.code}`) : t("failed")); }
  };
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-2">
      <TextField label={t("reason")} hint={t("reasonHint")} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
      {needsMethod && <Select label={t("method")} value={method} onChange={(e) => setMethod(e.target.value)} options={["phone", "visit", "document"].map((m) => ({ value: m, label: t(`methods.${m}`) }))} />}
      <div className="flex flex-wrap gap-2">{actions.map((a) => <Button key={a} variant={a.startsWith("approve") || a === "uphold" ? "primary" : "secondary"} disabled={reason.length < 3} onClick={() => run(a)}>{t(`actions.${a}`)}</Button>)}</div>
      {err && <p role="alert" className="font-semibold text-alert-text">{err}</p>}
    </div>
  );
}

function Photo({ path }: { path: string }) {
  const t = useTranslations("moderate");
  const [url, setUrl] = useState<string | null>(null);
  // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL; next/image would proxy it
  return url ? <img src={url} alt={t("photoAlt")} className="max-h-60 rounded-lg" /> :
    <Button variant="ghost" onClick={async () => setUrl((await supabase().storage.from("issue-photos").createSignedUrl(path, 120)).data?.signedUrl ?? null)}>{t("viewPhoto")}</Button>;
}

export default function Moderate() {
  const t = useTranslations("moderate");
  const tp = useTranslations("places");
  const f = useFormatter();
  const q = useAsync(() => rpc<Q>("moderation_queue"));
  const d = (s: string) => f.dateTime(new Date(s), { dateStyle: "medium" });
  const body = () => {
    if (q.loading) return <Loading />;
    if (q.error || !q.data) return <ErrorState onRetry={q.reload} />;
    const { applications, reports, issues, expiring } = q.data;
    return (
      <>
        <section className="flex flex-col gap-2">
          <h2 className="font-display text-xl font-semibold">{t("applications")} ({applications.length})</h2>
          {!applications.length ? <EmptyState title={t("empty")} /> : applications.map((a) => (
            <Card key={a.id} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{a.name}</h3><Badge>{t(`appKind.${a.kind}`)}</Badge><Badge>{tp(`kind.${a.place_kind}`)}</Badge></div>
              <p className="text-sm">{[a.address, a.hours, a.phone, a.contact_person].filter(Boolean).join(" · ")}</p>
              {a.offers.length > 0 && <p className="text-sm">{t("offers")}: {a.offers.join(", ")}</p>}
              <p className="text-sm">{a.commitment_accepted ? t("commitmentYes") : t("commitmentNo")} · {d(a.created_at)}</p>
              <Decide actions={a.kind === "partner" ? ["approve_partner", "approve_verified", "needs_info", "reject"] : ["approve_community", "approve_verified", "reject"]}
                needsMethod={() => true} onDo={async (act, reason, method) => { await rpc("moderate_application", { p_id: a.id, p_action: act, p_method: method, p_reason: reason }); q.reload(); }} />
            </Card>
          ))}
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="font-display text-xl font-semibold">{t("reports")} ({reports.length})</h2>
          {!reports.length ? <EmptyState title={t("empty")} /> : reports.map((r) => (
            <Card key={r.id} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{r.place_name}</h3>{r.serious && <Badge tone="alert">{t("serious")}</Badge>}{r.place_hidden && <Badge tone="warn">{t("hiddenNow")}</Badge>}</div>
              <p className="text-sm">{tp(`reportCat.${r.category}`)}{r.details ? ` · ${r.details}` : ""} · {d(r.created_at)}</p>
              <Decide actions={["uphold", "dismiss"]} onDo={async (act, reason) => { await rpc("moderate_report", { p_id: r.id, p_action: act, p_reason: reason }); q.reload(); }} />
            </Card>
          ))}
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="font-display text-xl font-semibold">{t("issues")} ({issues.length})</h2>
          {!issues.length ? <EmptyState title={t("empty")} /> : issues.map((i) => (
            <Card key={i.id} className="flex flex-col gap-1">
              <h3 className="font-semibold">{tp(`issueCat.${i.category}`)}</h3>
              <p className="text-sm">{i.details ?? ""} · {d(i.created_at)}</p>
              {i.photo_path && <Photo path={i.photo_path} />}
              <Decide actions={["approve", "reject"]} onDo={async (act, reason) => { await rpc("moderate_issue", { p_id: i.id, p_action: act, p_reason: reason }); q.reload(); }} />
            </Card>
          ))}
        </section>
        <section className="flex flex-col gap-2">
          <h2 className="font-display text-xl font-semibold">{t("expiring")} ({expiring.length})</h2>
          {expiring.map((p) => (
            <Card key={p.id} className="flex flex-col gap-1">
              <h3 className="font-semibold">{p.name}</h3><p className="text-sm">{t("expiresOn", { date: d(p.verified_until) })}</p>
              <Decide actions={["reverify", "downgrade", "hide"]} needsMethod={(a) => a === "reverify"} onDo={async (act, reason, method) => { await rpc("moderate_place", { p_id: p.id, p_action: act, p_method: method, p_reason: reason }); q.reload(); }} />
            </Card>
          ))}
        </section>
      </>
    );
  };
  return (
    <div className="flex flex-col gap-5">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} lead={t("lead")} />
      <RoleGate any={["moderator", "admin"]}>{body()}</RoleGate>
    </div>
  );
}
