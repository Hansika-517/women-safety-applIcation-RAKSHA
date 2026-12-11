"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { PageTitle, PageHeader } from "@/components/ui/basic";
import { useAuth } from "@/components/providers/Auth";

export default function More() {
  const t = useTranslations("more");
  const { roles } = useAuth();
  const groups: { title: string; items: { href: string; key: string }[] }[] = [
    { title: t("safety"), items: [{ href: "/share", key: "share" }, { href: "/messages", key: "messages" }, { href: "/readiness", key: "readiness" }, { href: "/history", key: "history" }, { href: "/discreet", key: "discreet" }] },
    { title: t("community"), items: [{ href: "/places/suggest", key: "suggest" }, { href: "/places/issue", key: "issue" }, { href: "/partner/apply", key: "partnerApply" }] },
    { title: t("info"), items: [{ href: "/emergency", key: "emergency" }, { href: "/learn", key: "learn" }, { href: "/self-defense", key: "selfDefense" }, { href: "/how-it-works", key: "howItWorks" }, { href: "/privacy", key: "privacy" }, { href: "/about", key: "about" }] },
    { title: t("account"), items: [{ href: "/settings", key: "settings" }, { href: "/settings/card", key: "card" }] },
  ];
  const roleItems = [
    roles.includes("partner") && { href: "/partner/places", key: "partnerPlaces" },
    roles.includes("campus_officer") && { href: "/campus", key: "campus" },
    (roles.includes("moderator") || roles.includes("admin")) && { href: "/moderate", key: "moderate" },
    roles.includes("admin") && { href: "/admin", key: "admin" },
  ].filter(Boolean) as { href: string; key: string }[];
  if (roleItems.length) groups.push({ title: t("roles"), items: roleItems });
  return (
    <div className="flex flex-col gap-5">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} />
      {groups.map((g) => (
        <nav key={g.title} aria-label={g.title}>
          <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted">{g.title}</h2>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {g.items.map((i) => <li key={i.href}><Link href={i.href} className="flex min-h-14 items-center justify-between px-4 font-semibold hover:bg-surface-2"><span>{t(`items.${i.key}`)}</span><span aria-hidden>→</span></Link></li>)}
          </ul>
        </nav>
      ))}
    </div>
  );
}
