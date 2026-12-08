"use client";
// Brand-neutral screen: looks like a plain notes page. Holding "Sync" for 2 s starts the normal SOS flow
// (with the user's countdown). After sending it shows only a neutral status. Emergency call stays one tap away.
import { Suspense, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useSos } from "@/components/app/SosController";
import { PageTitle } from "@/components/ui/basic";
import { usePoll } from "@/lib/hooks";
import { viewIncident } from "@/lib/incident";
import { anyAcknowledged } from "@/lib/delivery";

function Inner() {
  const t = useTranslations("discreet");
  const { trigger } = useSos();
  const id = useSearchParams().get("i");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [holding, setHolding] = useState(false);
  const [note, setNote] = useState("");
  const v = usePoll(async () => (id ? viewIncident(id) : null), 5000, [id]);
  const start = () => { setHolding(true); timer.current = setTimeout(() => { setHolding(false); trigger("button"); }, 2000); };
  const stop = () => { setHolding(false); if (timer.current) clearTimeout(timer.current); };
  const status = !v.data ? null : v.data.masked || v.data.status === "resolved" || v.data.status === "cancelled" ? t("statusDone")
    : anyAcknowledged(v.data.contacts) ? t("statusSeen") : t("statusSent");
  return (
    <div className="min-h-dvh bg-[#f4f4f4] p-4 text-[#333]">
      <PageTitle title={t("title")} neutral />
      <header className="mb-3 flex items-center justify-between">
        <h1 className="text-xl">{t("title")}</h1>
        <a href="tel:112" className="inline-flex min-h-12 items-center rounded-lg border border-[#999] bg-white px-3">{t("call")}</a>
      </header>
      <label htmlFor="n" className="sr-only">{t("noteLabel")}</label>
      <textarea id="n" value={note} onChange={(e) => setNote(e.target.value)} rows={10} className="w-full rounded-lg border border-[#bbb] bg-white p-3" placeholder={t("placeholder")} />
      <button type="button" onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) start(); }} onKeyUp={stop}
        className={`mt-3 min-h-14 w-full rounded-lg border border-[#999] text-lg ${holding ? "bg-[#ddd]" : "bg-white"}`} aria-describedby="sync-hint">{t("sync")}</button>
      <p id="sync-hint" className="mt-1 text-sm text-[#555]">{t("syncHint")}</p>
      {status && <p role="status" className="mt-4 rounded-lg bg-white p-3">{status}</p>}
      <Link href="/home" className="mt-6 inline-flex min-h-12 items-center text-sm underline">{t("exit")}</Link>
    </div>
  );
}
export default function Discreet() { return <Suspense><Inner /></Suspense>; }
