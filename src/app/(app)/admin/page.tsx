"use client";
// Admin console: aggregates only (no personal data), role grants with reason, organisations, emergency numbers.
import { useState } from "react";
import { useTranslations, useFormatter } from "next-intl";
import { PageTitle, PageHeader, Card, Button, Loading, ErrorState, Banner, Badge } from "@/components/ui/basic";
import { TextField, Select, Checkbox } from "@/components/ui/forms";
import { RoleGate } from "@/components/app/RoleGate";
import { useAsync } from "@/lib/hooks";
import { rpc, supabase, RakshaError } from "@/lib/supabase";

interface Stats { users: number; incidents_30d: Record<string, number>; drills_30d: number; deliveries_7d: { channel: string; status: string; n: number }[]; failed_24h: number; stuck: number; heartbeats: Record<string, { last_run_at: string; last_result: unknown }>; pending_moderation: number }
const ROLES = ["partner", "campus_officer", "moderator", "admin"];

function StatsCard() {
  const t = useTranslations("admin");
  const f = useFormatter();
  const s = useAsync(() => rpc<Stats>("admin_stats"));
  if (s.loading) return <Loading />;
  if (s.error || !s.data) return <ErrorState onRetry={s.reload} />;
  const d = s.data;
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex items-center justify-between"><h2 className="font-display text-xl font-semibold">{t("health")}</h2><Button variant="ghost" onClick={s.reload}>{t("refresh")}</Button></div>
      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        {[["users", d.users], ["drills", d.drills_30d], ["failed", d.failed_24h], ["stuck", d.stuck], ["pending", d.pending_moderation]].map(([k, v]) => (
          <div key={k as string} className="rounded-xl bg-surface-2 p-2"><dt className="text-muted">{t(`stat.${k}`)}</dt><dd className="text-2xl font-semibold">{v as number}</dd></div>))}
      </dl>
      {d.stuck > 0 && <Banner tone="alert">{t("stuckWarn")}</Banner>}
      <h3 className="font-semibold">{t("incidents30")}</h3>
      <p className="text-sm">{Object.entries(d.incidents_30d).map(([k, v]) => `${k}: ${v}`).join(" · ") || "0"}</p>
      <h3 className="font-semibold">{t("deliveries7")}</h3>
      <ul className="text-sm">{d.deliveries_7d.map((x, i) => <li key={i}>{x.channel} · {x.status}: {x.n}</li>)}</ul>
      <h3 className="font-semibold">{t("jobs")}</h3>
      <ul className="text-sm">{Object.entries(d.heartbeats).map(([k, v]) => <li key={k}>{k}: {f.relativeTime(new Date(v.last_run_at))}</li>)}</ul>
    </Card>
  );
}

function RolesCard() {
  const t = useTranslations("admin");
  const [email, setEmail] = useState(""); const [role, setRole] = useState("moderator"); const [org, setOrg] = useState(""); const [reason, setReason] = useState(""); const [revoke, setRevoke] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const orgs = useAsync(async () => (await supabase().from("organisations").select("id,name").order("name")).data ?? []);
  const go = async () => {
    setMsg(null);
    try { const r = await rpc<{ ok: boolean; reason?: string }>("admin_grant_role", { p_email: email.trim(), p_role: role, p_org: org || null, p_reason: reason, p_revoke: revoke }); setMsg(r.ok ? t("roleDone") : t(`roleErr.${r.reason ?? "unknown"}`)); }
    catch (e) { setMsg(e instanceof RakshaError ? t(`roleErr.${e.code}`) : t("failed")); }
  };
  return (
    <Card className="flex flex-col gap-2">
      <h2 className="font-display text-xl font-semibold">{t("roles")}</h2>
      <TextField label={t("email")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <Select label={t("role")} value={role} onChange={(e) => setRole(e.target.value)} options={ROLES.map((r) => ({ value: r, label: t(`roleName.${r}`) }))} />
      {role === "campus_officer" && <Select label={t("org")} value={org} onChange={(e) => setOrg(e.target.value)} options={[{ value: "", label: t("chooseOrg") }, ...(orgs.data ?? []).map((o) => ({ value: o.id, label: o.name }))]} />}
      <TextField label={t("reason")} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
      <Checkbox label={t("revoke")} checked={revoke} onChange={(e) => setRevoke(e.target.checked)} />
      <Button variant="secondary" onClick={go} disabled={!email.includes("@") || reason.length < 3}>{revoke ? t("revokeBtn") : t("grantBtn")}</Button>
      {msg && <p role="status" className="font-semibold">{msg}</p>}
    </Card>
  );
}

function OrgCard() {
  const t = useTranslations("admin");
  const [name, setName] = useState(""); const [kind, setKind] = useState("campus"); const [method, setMethod] = useState("phone");
  const [code, setCode] = useState<string | null>(null);
  const go = async () => { const r = await rpc<{ join_code: string }>("admin_org_create", { p_name: name.trim(), p_kind: kind, p_verified_method: method, p_website: null, p_phone: null, p_services: null }); setCode(r.join_code); setName(""); };
  return (
    <Card className="flex flex-col gap-2">
      <h2 className="font-display text-xl font-semibold">{t("orgs")}</h2>
      <TextField label={t("orgName")} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      <Select label={t("orgKind")} value={kind} onChange={(e) => setKind(e.target.value)} options={["campus", "ngo", "business"].map((k) => ({ value: k, label: t(`orgKinds.${k}`) }))} />
      <Select label={t("verifiedHow")} value={method} onChange={(e) => setMethod(e.target.value)} options={["phone", "visit", "document"].map((k) => ({ value: k, label: t(`methods.${k}`) }))} />
      <Button variant="secondary" onClick={go} disabled={name.trim().length < 2}>{t("createOrg")}</Button>
      {code && <Banner tone="safe" title={t("joinCodeTitle")}><span className="font-mono text-lg">{code}</span><br />{t("joinCodeOnce")}</Banner>}
    </Card>
  );
}

function NumbersCard() {
  const t = useTranslations("admin");
  const q = useAsync(async () => (await supabase().from("emergency_numbers").select("id,number,label,source_url,verified_on").order("sort")).data ?? []);
  const reverify = async (id: string) => { await supabase().from("emergency_numbers").update({ verified_on: new Date().toISOString().slice(0, 10) }).eq("id", id); q.reload(); };
  return (
    <Card className="flex flex-col gap-2">
      <h2 className="font-display text-xl font-semibold">{t("numbers")}</h2>
      <p className="text-sm">{t("numbersBody")}</p>
      <ul className="flex flex-col gap-2">{(q.data ?? []).map((n) => (
        <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span><span className="font-mono font-semibold">{n.number}</span> · {(n.label as Record<string, string>).en} · <a className="underline" href={n.source_url} target="_blank" rel="noopener noreferrer">{t("source")}</a> · <Badge>{n.verified_on}</Badge></span>
          <Button variant="ghost" onClick={() => reverify(n.id)}>{t("markChecked")}</Button>
        </li>))}</ul>
    </Card>
  );
}

export default function Admin() {
  const t = useTranslations("admin");
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} lead={t("lead")} />
      <RoleGate any={["admin"]}><StatsCard /><RolesCard /><OrgCard /><NumbersCard /></RoleGate>
    </div>
  );
}
