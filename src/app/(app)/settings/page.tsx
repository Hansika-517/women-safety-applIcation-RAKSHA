"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { PageTitle, PageHeader, Card } from "@/components/ui/basic";
import { ProfileSection, LanguageSection, SosSection, AccessibilitySection, PinSection, NotificationsSection, ViewersSection, CampusSection, DataSection } from "@/components/settings/Sections";

export default function Settings() {
  const t = useTranslations("settings");
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} />
      <ViewersSection />
      <SosSection />
      <PinSection />
      <Card><Link href="/settings/card" className="flex min-h-12 items-center justify-between font-semibold"><span>{t("cardLink")}</span><span aria-hidden>→</span></Link></Card>
      <NotificationsSection />
      <LanguageSection />
      <AccessibilitySection />
      <ProfileSection />
      <CampusSection />
      <DataSection />
    </div>
  );
}
