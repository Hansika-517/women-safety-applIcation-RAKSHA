"use client";
import { useTranslations } from "next-intl";
import { PageTitle, PageHeader } from "@/components/ui/basic";
import { PlacesBrowser } from "@/components/app/PlacesBrowser";

export default function Places() {
  const t = useTranslations("places");
  return (<div><PageTitle title={t("title")} /><PageHeader title={t("title")} lead={t("lead")} /><PlacesBrowser /></div>);
}
