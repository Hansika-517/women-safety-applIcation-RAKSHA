"use client";
import { useTranslations } from "next-intl";
import { PageTitle, PageHeader, Banner } from "@/components/ui/basic";

export default function Privacy() {
  const t = useTranslations("privacy");
  const sections = ["collect", "when", "who", "retention", "rights", "never", "security", "children", "contact"];
  return (
    <div className="max-w-3xl">
      <PageTitle title="Privacy" />
      <PageHeader title={t("title")} />
      <Banner tone="warn" title={t("draftTitle")}>{t("draftBody")}</Banner>
      {sections.map((s) => (
        <section key={s} className="mt-6"><h2 className="font-display text-xl font-semibold">{t(`${s}.title`)}</h2><p className="mt-2 whitespace-pre-line">{t(`${s}.body`)}</p></section>
      ))}
    </div>
  );
}
