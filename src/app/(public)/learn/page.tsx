"use client";
import Link from "next/link";
import { useTranslations, useFormatter } from "next-intl";
import { PageTitle, PageHeader, Loading, EmptyState, Banner } from "@/components/ui/basic";
import { useAsync } from "@/lib/hooks";
import { loadArticles, pickLang } from "@/lib/articles";
import { useLang } from "@/components/providers/I18n";

export default function Learn() {
  const t = useTranslations("learn");
  const f = useFormatter();
  const { lang } = useLang();
  const { data, loading } = useAsync(loadArticles);
  const slugs = [...new Set((data?.list ?? []).map((a) => a.slug))];
  return (
    <div className="max-w-3xl">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} lead={t("lead")} />
      {data?.cached && slugs.length > 0 && <div className="mb-4"><Banner tone="info">{t("cached")}</Banner></div>}
      {loading ? <Loading /> : slugs.length === 0 ? <EmptyState title={t("emptyTitle")} body={t("emptyBody")} /> : (
        <ul className="grid gap-3">
          {slugs.map((s) => { const a = pickLang(data!.list, s, lang)!; return (
            <li key={s}><Link href={`/learn/${s}`} className="block rounded-xl border border-line bg-surface p-4 hover:border-ink">
              <p className="font-display text-lg font-semibold">{a.title}</p><p className="text-[0.95rem]">{a.summary}</p>
              <p className="mt-1 text-xs text-muted">{t("reviewed", { date: f.dateTime(new Date(a.reviewed_on), { dateStyle: "medium" }) })}{a.lang !== lang ? ` · ${t("englishOnly")}` : ""}</p>
            </Link></li>); })}
        </ul>
      )}
    </div>
  );
}
