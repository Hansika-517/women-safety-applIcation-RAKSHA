"use client";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useAsync } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { Loading } from "@/components/ui/basic";

/** Choose verified contacts. Only selected contacts receive a link (M5). */
export function RecipientPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const t = useTranslations("share");
  const { data, loading } = useAsync(async () => (await supabase().from("trusted_contacts").select("id,name,relationship").eq("status", "verified").order("priority")).data ?? []);
  if (loading) return <Loading />;
  if (!data?.length) return <p className="font-semibold">{t("noVerified")} <Link className="underline" href="/contacts">{t("addContacts")}</Link></p>;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-semibold">{t("recipients")}</legend>
      {data.map((c) => (
        <label key={c.id} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 p-3 ${value.includes(c.id) ? "border-ink bg-surface-2" : "border-line"}`}>
          <input type="checkbox" className="h-6 w-6 accent-[var(--ink)]" checked={value.includes(c.id)}
            onChange={(e) => onChange(e.target.checked ? [...value, c.id] : value.filter((x) => x !== c.id))} />
          <span className="font-semibold">{c.name}</span>{c.relationship && <span className="text-sm text-muted">{c.relationship}</span>}
        </label>
      ))}
    </fieldset>
  );
}
