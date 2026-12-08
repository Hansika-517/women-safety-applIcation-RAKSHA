"use client";
import { useTranslations } from "next-intl";
import { PageTitle, PageHeader, StatusBadge, Banner } from "@/components/ui/basic";
import { CAPABILITIES } from "@/lib/capabilities";

export default function HowItWorks() {
  const t = useTranslations("how");
  return (
    <div>
      <PageTitle title="How RAKSHA works" />
      <PageHeader title={t("title")} lead={t("lead")} />
      <Banner tone="warn" title={t("pwaTitle")}>{t("pwaBody")}</Banner>
      <section className="mt-6" aria-labelledby="legend">
        <h2 id="legend" className="font-display text-xl font-semibold">{t("legendTitle")}</h2>
        <dl className="mt-2 grid gap-2 sm:grid-cols-2">
          {(["live", "needs_key", "demo", "native", "not_built"] as const).map((s) => (
            <div key={s} className="flex items-start gap-2"><dt><StatusBadge status={s} /></dt><dd className="text-sm">{t(`legend.${s}`)}</dd></div>
          ))}
        </dl>
      </section>
      <section className="mt-6" aria-labelledby="caps">
        <h2 id="caps" className="font-display text-xl font-semibold">{t("tableTitle")}</h2>
        <div className="mt-2 overflow-x-auto" role="region" aria-labelledby="caps" tabIndex={0}>
          <table className="w-full min-w-[36rem] border-collapse text-left text-[0.95rem]">
            <thead><tr className="border-b-2 border-ink"><th scope="col" className="py-2 pr-3">{t("col.capability")}</th><th scope="col" className="py-2 pr-3">{t("col.status")}</th><th scope="col" className="py-2 pr-3">{t("col.class")}</th><th scope="col" className="py-2">{t("col.limits")}</th></tr></thead>
            <tbody>
              {CAPABILITIES.map((c) => (
                <tr key={c.id} className="border-b border-line align-top">
                  <th scope="row" className="py-2 pr-3 font-semibold">{t(`cap.${c.id}.name`)}</th>
                  <td className="py-2 pr-3"><StatusBadge status={c.status} /></td>
                  <td className="py-2 pr-3 text-sm">{c.cls.join(", ")}</td>
                  <td className="py-2 text-sm">{t(`cap.${c.id}.limit`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="mt-8" aria-labelledby="browser">
        <h2 id="browser" className="font-display text-xl font-semibold">{t("browserTitle")}</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">{["b1", "b2", "b3", "b4", "b5", "b6"].map((k) => <li key={k}>{t(`browser.${k}`)}</li>)}</ul>
      </section>
      <section className="mt-8" aria-labelledby="hosting">
        <h2 id="hosting" className="font-display text-xl font-semibold">{t("hostingTitle")}</h2>
        <p className="mt-2 max-w-prose">{t("hostingBody")}</p>
      </section>
    </div>
  );
}
