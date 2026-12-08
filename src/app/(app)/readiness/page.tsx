"use client";
// Readiness checklist (F5): concrete checks with a fix each. Never a made-up safety score.
import Link from "next/link";
import { useTranslations, useFormatter } from "next-intl";
import { PageTitle, PageHeader, Card, Button, Loading, ErrorState, Badge, Banner } from "@/components/ui/basic";
import { useSos } from "@/components/app/SosController";
import { useAsync } from "@/lib/hooks";
import { rpc } from "@/lib/supabase";
import { readinessChecks, type ReadinessData } from "@/lib/readiness";
import { getFix, permissionState } from "@/lib/location";
import { pushSupported } from "@/lib/push";

export default function Readiness() {
  const t = useTranslations("readiness");
  const f = useFormatter();
  const { trigger } = useSos();
  const r = useAsync(async () => {
    const d = await rpc<ReadinessData>("readiness");
    return { d, checks: readinessChecks(d, { location: await permissionState(), online: navigator.onLine, push: pushSupported() }) };
  });
  if (r.loading && !r.data) return <Loading />;
  if (r.error || !r.data) return <ErrorState onRetry={r.reload} />;
  const { d, checks } = r.data;
  const done = checks.filter((c) => c.ok).length;
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} lead={t("lead")} />
      <p className="font-semibold" aria-live="polite">{t("summary", { done, total: checks.length })}</p>
      <ul className="flex flex-col gap-2">
        {checks.map((c) => (
          <li key={c.id}>
            <Card className="flex items-start gap-3">
              <span aria-hidden className={`mt-1 inline-block h-4 w-4 shrink-0 rounded-full ${c.ok ? "bg-safe" : c.severity === "critical" ? "bg-alert" : "bg-marigold"}`} />
              <div className="flex-1">
                <p className="font-semibold">{t(`checks.${c.id}.title`)} <span className="sr-only">{c.ok ? t("ok") : t("notOk")}</span></p>
                <p className="text-sm text-muted">{c.ok ? t(`checks.${c.id}.ok`) : t(`checks.${c.id}.fix`)}</p>
                {!c.ok && c.id === "location" ? (
                  <Button variant="secondary" className="mt-2" onClick={() => getFix(10000).then(r.reload, r.reload)}>{t("allowLocation")}</Button>
                ) : !c.ok && c.id !== "drill" && c.id !== "connectivity" && c.id !== "server" ? (
                  <Link href={c.fix} className="mt-1 inline-flex min-h-11 items-center font-semibold underline">{t("fixIt")}</Link>
                ) : null}
              </div>
              {!c.ok && <Badge tone={c.severity === "critical" ? "alert" : "warn"}>{t(`severity.${c.severity}`)}</Badge>}
            </Card>
          </li>
        ))}
      </ul>
      <section id="drill" className="flex flex-col gap-2">
        <h2 className="font-display text-xl font-semibold">{t("drillTitle")}</h2>
        <p>{t("drillBody")}</p>
        {d.last_drill_at && <p className="text-sm text-muted">{t("lastDrill", { when: f.dateTime(new Date(d.last_drill_at), { dateStyle: "medium", timeStyle: "short" }) })}</p>}
        <Banner tone="info">{t("drillNote")}</Banner>
        <Button variant="secondary" disabled={d.verified_contacts === 0} onClick={() => trigger("drill")}>{t("runDrill")}</Button>
      </section>
    </div>
  );
}
