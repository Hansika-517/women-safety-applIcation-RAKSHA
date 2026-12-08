"use client";
import { useTranslations } from "next-intl";
import { PageTitle, PageHeader } from "@/components/ui/basic";
import { PlacesBrowser } from "@/components/app/PlacesBrowser";

export default function Nearby() {
  const t = useTranslations("places");
  return (<div><PageTitle title={t("nearbyTitle")} /><PageHeader title={t("nearbyTitle")} lead={t("lead")} /><PlacesBrowser /></div>);
}
