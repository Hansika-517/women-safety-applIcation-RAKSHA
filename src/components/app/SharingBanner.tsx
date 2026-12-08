"use client";
// Persistent "Sharing now" indicator (F8, M5) with the list of who can see her, linked to /settings.
import Link from "next/link";
import { useTranslations } from "next-intl";
import { usePoll } from "@/lib/hooks";
import { rpc } from "@/lib/supabase";

export interface Viewer { token_id: string; contact_name: string; purpose: string; since: string; expires_at: string | null; session_id: string; opened: boolean }

export function SharingBanner() {
  const t = useTranslations("sharing");
  const { data } = usePoll(() => rpc<Viewer[]>("my_viewers"), 20000);
  if (!data || data.length === 0) return null;
  const names = [...new Set(data.map((v) => v.contact_name))];
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 bg-teal px-4 py-2 text-sm font-semibold text-white dark:text-paper">
      <span><span aria-hidden>● </span>{t("banner", { count: names.length, names: names.join(", ") })}</span>
      <Link href="/settings#who-can-see-me" className="inline-flex min-h-12 items-center underline underline-offset-4">{t("manage")}</Link>
    </div>
  );
}
