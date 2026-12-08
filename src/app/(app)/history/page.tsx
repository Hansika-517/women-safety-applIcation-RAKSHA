"use client";
import Link from "next/link";
import { useTranslations, useFormatter } from "next-intl";
import { PageTitle, PageHeader, Card, Loading, ErrorState, EmptyState, Badge } from "@/components/ui/basic";
import { useAsync } from "@/lib/hooks";
import { rpc } from "@/lib/supabase";

interface Row { id: string; status: string; is_test: boolean; source: string; started_at: string; resolved_at: string | null; notes: string | null }

export default function History() {
  const t = useTranslations("history");
  const f = useFormatter();
  const h = useAsync(() => rpc<Row[]>("incident_history"));
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} lead={t("lead")} />
      {h.loading ? <Loading /> : h.error ? <ErrorState onRetry={h.reload} /> : !h.data?.length ? <EmptyState title={t("empty")} body={t("emptyBody")} /> : (
        <ul className="flex flex-col gap-2">
          {h.data.map((r) => (
            <li key={r.id}>
              <Link href={`/history/${r.id}`} className="block rounded-2xl focus-visible:outline-none">
                <Card className="flex items-center justify-between gap-3 hover:bg-surface-2">
                  <div>
                    <p className="font-semibold">{f.dateTime(new Date(r.started_at), { dateStyle: "medium", timeStyle: "short" })}</p>
                    <p className="text-sm text-muted">{t(`source.${r.source}`)}{r.notes ? ` · ${t("hasNotes")}` : ""}</p>
                  </div>
                  <div className="flex gap-1">{r.is_test && <Badge>{t("drill")}</Badge>}<Badge tone={r.status === "active" ? "alert" : r.status === "acknowledged" ? "warn" : "safe"}>{t(`status.${r.status}`)}</Badge></div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
