"use client";
// Self-defense moves on the website (D36); the same cards as the phone app.
import { useTranslations } from "next-intl";
import { PageTitle } from "@/components/ui/basic";
import { SelfDefenseSection } from "@/components/learn/SelfDefense";

export default function Page() {
  const t = useTranslations("selfDefense");
  return <><PageTitle title={t("title")} /><SelfDefenseSection /></>;
}
