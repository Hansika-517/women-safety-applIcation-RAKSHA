"use client";
import { useTranslations } from "next-intl";
import { Banner } from "@/components/ui/basic";
import { useAuth } from "@/components/providers/Auth";

/** UI convenience only. Every role check that matters is enforced again in RLS and SECURITY DEFINER functions. */
export function RoleGate({ any, children }: { any: string[]; children: React.ReactNode }) {
  const t = useTranslations("common");
  const { roles } = useAuth();
  if (!any.some((r) => roles.includes(r))) return <Banner tone="warn" title={t("forbiddenTitle")}>{t("forbiddenBody")}</Banner>;
  return <>{children}</>;
}
