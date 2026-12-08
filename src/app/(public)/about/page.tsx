"use client";
import { useTranslations } from "next-intl";
import { PageTitle, PageHeader, Card } from "@/components/ui/basic";
import { Lockup } from "@/components/brand/Logo";

export default function About() {
  const t = useTranslations("about");
  return (
    <div className="max-w-3xl">
      <PageTitle title="About" />
      <PageHeader title={t("title")} lead={t("lead")} />
      <Lockup layout="stacked" size={40} tagline />
      <section className="mt-6"><h2 className="font-display text-xl font-semibold">{t("projectTitle")}</h2><p className="mt-2">{t("projectBody")}</p></section>
      <section className="mt-6"><h2 className="font-display text-xl font-semibold">{t("pwaTitle")}</h2><p className="mt-2">{t("pwaBody")}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">{["n1", "n2", "n3", "n4", "n5"].map((k) => <li key={k}>{t(`native.${k}`)}</li>)}</ul></section>
      <section className="mt-6"><h2 className="font-display text-xl font-semibold">{t("refuseTitle")}</h2>
        <ul className="mt-2 grid gap-3">{["heatmaps", "suspects", "strangers", "recording", "ai"].map((k) => (
          <Card key={k} as="div"><p className="font-semibold">{t(`refuse.${k}.what`)}</p><p className="text-[0.95rem]">{t(`refuse.${k}.why`)}</p></Card>
        ))}</ul></section>
      <section className="mt-6"><h2 className="font-display text-xl font-semibold">{t("logoTitle")}</h2><p className="mt-2">{t("logoBody")}</p></section>
      <section className="mt-6"><h2 className="font-display text-xl font-semibold">{t("creditsTitle")}</h2><p className="mt-2">{t("creditsBody")}</p></section>
    </div>
  );
}
