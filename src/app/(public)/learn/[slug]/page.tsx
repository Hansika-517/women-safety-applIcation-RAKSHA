"use client";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useTranslations, useFormatter } from "next-intl";
import { marked } from "marked";
import { PageTitle, Loading, EmptyState, Banner } from "@/components/ui/basic";
import { useAsync } from "@/lib/hooks";
import { loadArticles, pickLang } from "@/lib/articles";
import { useLang } from "@/components/providers/I18n";

export default function Article() {
  const { slug } = useParams<{ slug: string }>();
  const t = useTranslations("learn");
  const f = useFormatter();
  const { lang } = useLang();
  const { data, loading } = useAsync(loadArticles);
  const a = data ? pickLang(data.list, slug, lang) : undefined;
  if (loading) return <Loading />;
  if (!a) return <EmptyState title={t("notFound")} action={<Link href="/learn" className="font-semibold underline">{t("back")}</Link>} />;
  // Article bodies are written by admins; marked output is rendered without raw HTML passthrough.
  const html = marked.parse(a.body_md.replace(/</g, "&lt;"), { async: false }) as string;
  return (
    <article className="max-w-prose">
      <PageTitle title={a.title} />
      <Link href="/learn" className="inline-flex min-h-12 items-center font-semibold underline underline-offset-4">← {t("back")}</Link>
      <h1 className="font-display text-[1.75rem] font-semibold leading-tight">{a.title}</h1>
      {a.lang !== lang && <div className="mt-3"><Banner tone="info">{t("englishOnly")}</Banner></div>}
      <div className="prose-raksha mt-4" dangerouslySetInnerHTML={{ __html: html }} />
      <p className="mt-6 text-sm text-muted">{t("reviewed", { date: f.dateTime(new Date(a.reviewed_on), { dateStyle: "medium" }) })} · {t("sourceLabel")} <a href={a.source_url} target="_blank" rel="noopener noreferrer" className="underline">{new URL(a.source_url).hostname}</a></p>
      {data?.cached && <p className="text-sm text-muted">{t("cached")}</p>}
    </article>
  );
}
