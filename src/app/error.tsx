"use client";
import { useTranslations } from "next-intl";
import { Call112 } from "@/components/ui/sos";
import { Button } from "@/components/ui/basic";
import { withBase } from "@/lib/base-path";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("common");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 p-6">
      <h1 className="font-display text-2xl font-semibold">{t("errorTitle")}</h1>
      <p>{t("errorBody")}</p>
      <Button onClick={reset}>{t("retry")}</Button>
      <Call112 />
      <a href={withBase("/emergency")} className="inline-flex min-h-12 items-center font-semibold underline">{t("emergencyNumbers")}</a>
    </main>
  );
}
