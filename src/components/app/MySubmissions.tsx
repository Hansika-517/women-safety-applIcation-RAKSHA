"use client";
import { useTranslations, useFormatter } from "next-intl";
import { Badge } from "@/components/ui/basic";
import { useAsync } from "@/lib/hooks";
import { rpc } from "@/lib/supabase";

interface S { applications: { id: string; kind: string; name: string; status: string; moderator_note: string | null; created_at: string }[]; reports: { id: string; place: string; category: string; status: string; created_at: string }[]; issues: { id: string; category: string; status: string; created_at: string; expires_at: string }[] }

export function MySubmissions() {
  const t = useTranslations("places");
  const f = useFormatter();
  const q = useAsync(() => rpc<S>("my_submissions"));
  const d = q.data;
  if (!d || (!d.applications.length && !d.reports.length && !d.issues.length)) return null;
  const row = (k: string, title: string, status: string, at: string, note?: string | null) => (
    <li key={k} className="flex items-start justify-between gap-2 py-2">
      <div><p className="font-semibold">{title}</p><p className="text-xs text-muted">{f.dateTime(new Date(at), { dateStyle: "medium" })}{note ? ` · ${note}` : ""}</p></div>
      <Badge tone={status === "approved" ? "safe" : status === "rejected" ? "alert" : "warn"}>{t(`modStatus.${status}`)}</Badge>
    </li>
  );
  return (
    <section>
      <h2 className="mb-1 font-display text-xl font-semibold">{t("mySubmissions")}</h2>
      <ul className="divide-y divide-line">
        {d.applications.map((a) => row(a.id, a.name, a.status, a.created_at, a.moderator_note))}
        {d.reports.map((r) => row(r.id, t("reportOn", { place: r.place }), r.status, r.created_at))}
        {d.issues.map((i) => row(i.id, t(`issueCat.${i.category}`), i.status, i.created_at))}
      </ul>
    </section>
  );
}
