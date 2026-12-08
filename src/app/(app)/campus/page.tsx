"use client";
// Campus security console: ONLY active alerts of members who opted in (consent recorded). Acknowledging is logged.
import { useTranslations, useFormatter } from "next-intl";
import { PageTitle, PageHeader, Card, Button, Banner, EmptyState, Loading, Badge } from "@/components/ui/basic";
import { MapView } from "@/components/ui/map";
import { RoleGate } from "@/components/app/RoleGate";
import { usePoll, useNow } from "@/lib/hooks";
import { rpc } from "@/lib/supabase";
import { telHref } from "@/lib/contacts";
import { freshness, ageSeconds, directionsLink } from "@/lib/geo";

interface A { incident_id: string; org: string; name: string; phone: string | null; status: string; started_at: string; last_fix_at: string | null; accuracy_m: number | null; lat: number | null; lng: number | null }

export default function Campus() {
  const t = useTranslations("campus");
  const f = useFormatter();
  const now = useNow(5000);
  const q = usePoll(() => rpc<A[]>("campus_active_alerts"), 5000);
  const ack = async (id: string) => { await rpc("campus_acknowledge", { p_incident: id }); q.reload(); };
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} lead={t("lead")} />
      <RoleGate any={["campus_officer"]}>
        <Banner tone="info">{t("scope")}</Banner>
        {q.loading && !q.data ? <Loading /> : !q.data?.length ? <EmptyState title={t("none")} body={t("noneBody")} /> : q.data.map((a) => {
          const fr = freshness(a.last_fix_at, now); const age = ageSeconds(a.last_fix_at, now);
          return (
            <Card key={a.incident_id} className="flex flex-col gap-2 border-2 border-alert">
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-xl font-semibold">{a.name}</h2><Badge tone={a.status === "active" ? "alert" : "warn"}>{t(`status.${a.status}`)}</Badge></div>
              <p className="text-sm">{a.org} · {t("since", { time: f.dateTime(new Date(a.started_at), { timeStyle: "short" }) })}</p>
              {a.lat != null && a.lng != null ? (
                <>
                  <MapView center={{ lat: a.lat, lng: a.lng }} markers={[{ id: a.incident_id, lat: a.lat, lng: a.lng, label: a.name, tone: "alert", radiusM: a.accuracy_m }]} ariaLabel={t("mapAria", { name: a.name })} />
                  <p className={`text-sm font-semibold ${fr === "stale" ? "text-alert-text" : ""}`}>{t("fixAge", { s: age ?? 0 })}{a.accuracy_m ? ` · ${t("accuracy", { m: Math.round(a.accuracy_m) })}` : ""}</p>
                  <a className="font-semibold underline" href={directionsLink(a.lat, a.lng)} target="_blank" rel="noopener noreferrer">{t("directions")}</a>
                </>
              ) : <p className="font-semibold">{t("noLocation")}</p>}
              <div className="flex flex-wrap gap-2">
                {a.phone && <a href={telHref(a.phone)} className="inline-flex min-h-12 items-center rounded-xl bg-ink px-4 font-semibold text-on-ink">{t("call", { name: a.name })}</a>}
                <Button variant="secondary" onClick={() => ack(a.incident_id)}>{t("ack")}</Button>
              </div>
            </Card>
          );
        })}
      </RoleGate>
    </div>
  );
}
