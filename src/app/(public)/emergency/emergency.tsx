"use client";
// M6b Quick emergency dial. Works offline: the India list ships with the app and is replaced by the
// admin-managed directory when online. RAKSHA never claims that a call was made.
import { useTranslations, useFormatter } from "next-intl";
import { useEffect, useState } from "react";
import { PageHeader, Banner } from "@/components/ui/basic";
import { useLang } from "@/components/providers/I18n";
import { backendConfigured } from "@/lib/env";
import { supabase } from "@/lib/supabase";
import { OFFLINE_NUMBERS, type EmergencyNumber } from "@/lib/numbers";

export function DialList({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("emergency");
  const f = useFormatter();
  const { lang } = useLang();
  const [region, setRegion] = useState("IN");
  const [nums, setNums] = useState<EmergencyNumber[]>(OFFLINE_NUMBERS);
  const [source, setSource] = useState<"cached" | "live">("cached");
  useEffect(() => {
    try { const c = localStorage.getItem("raksha.numbers"); if (c) setNums(JSON.parse(c)); } catch { /* ignore */ }
    if (!backendConfigured() || !navigator.onLine) return;
    supabase().from("emergency_numbers").select("*").order("sort").then(({ data }) => {
      if (data && data.length) { setNums(data as EmergencyNumber[]); setSource("live"); localStorage.setItem("raksha.numbers", JSON.stringify(data)); }
    }, () => undefined);
  }, []);
  const regions = [...new Set(nums.map((n) => n.region_code))];
  const list = nums.filter((n) => n.region_code === region || (region !== "IN" && n.region_code === "IN"));
  return (
    <div className="flex flex-col gap-3">
      {!compact && regions.length > 1 && (
        <label className="flex flex-col gap-1 font-semibold">{t("region")}
          <select value={region} onChange={(e) => setRegion(e.target.value)} className="min-h-12 rounded-xl border-2 border-line bg-surface px-2">
            {regions.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
      )}
      <ul className="flex flex-col gap-3">
        {list.map((n) => (
          <li key={n.region_code + n.number}>
            <a href={`tel:${n.number}`} className={`flex min-h-16 items-center gap-4 rounded-2xl border-2 p-3 ${n.number === "112" ? "border-alert bg-alert-soft" : "border-line bg-surface"}`}>
              <span className={`font-display text-3xl font-bold ${n.number === "112" ? "text-alert-text" : ""}`}>{n.number}</span>
              <span className="min-w-0">
                <span className="block font-semibold">{n.label[lang] ?? n.label.en}</span>
                {!compact && <span className="block text-sm text-muted">{n.description?.[lang] ?? n.description?.en}</span>}
              </span>
            </a>
            {!compact && <p className="mt-1 px-1 text-xs text-muted">{t("source", { date: f.dateTime(new Date(n.verified_on), { dateStyle: "medium" }) })} <a className="underline" href={n.source_url} target="_blank" rel="noopener noreferrer">{new URL(n.source_url).hostname}</a></p>}
          </li>
        ))}
      </ul>
      {!compact && <p className="text-xs text-muted">{source === "live" ? t("live") : t("cached")}</p>}
    </div>
  );
}

export default function Emergency() {
  const t = useTranslations("emergency");
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title={t("title")} lead={t("lead")} />
      <DialList />
      <div className="mt-6"><Banner tone="info">{t("dialerNote")}</Banner></div>
    </div>
  );
}
