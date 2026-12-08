"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { PublicShell } from "@/components/app/Shells";
import { Call112 } from "@/components/ui/sos";

export default function NotFound() {
  const t = useTranslations("common");
  return (
    <PublicShell>
      <div className="flex flex-col items-start gap-4 py-10">
        <h1 className="font-display text-3xl font-semibold">{t("notFoundTitle")}</h1>
        <p>{t("notFoundBody")}</p>
        <div className="flex flex-wrap gap-3"><Link href="/" className="inline-flex min-h-12 items-center font-semibold underline">{t("goHome")}</Link><Link href="/emergency" className="inline-flex min-h-12 items-center font-semibold underline">{t("emergencyNumbers")}</Link></div>
        <Call112 />
      </div>
    </PublicShell>
  );
}
