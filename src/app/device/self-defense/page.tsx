"use client";
// Self-defense moves inside the phone app (D36), opened from the Help (?) menu or the intro sheet.
import { useTranslations } from "next-intl";
import { PageTitle } from "@/components/ui/basic";
import { SelfDefenseSection } from "@/components/learn/SelfDefense";

export default function Page() {
  const t = useTranslations("selfDefense");
  return <><PageTitle title={t("title")} /><SelfDefenseSection /></>;
}
