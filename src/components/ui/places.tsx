"use client";
import { useTranslations, useFormatter } from "next-intl";
import { formatDistance, directionsLink } from "@/lib/geo";
import { isOpenNow } from "@/lib/hours";
import { telHref } from "@/lib/contacts";
import { useLang } from "@/components/providers/I18n";

export type Tier = "public_listing" | "community_suggestion" | "verified" | "partner";
export interface Place {
  id: string; kind: string; name: string; address: string | null; phone: string | null; hours: string | null; offers: string[];
  tier: Tier; source: string; verified_until: string | null; last_refreshed_at: string; last_verified: { method: string; at: string } | null;
  lat: number; lng: number; distance_m: number;
}

/** Tier label. Unverified entries are always labelled; a listing never guarantees safety. */
export function VerificationBadge({ tier }: { tier: Tier }) {
  const t = useTranslations("places.tier");
  const cls = {
    partner: "border-teal bg-teal text-white dark:text-paper",
    verified: "border-teal text-teal",
    public_listing: "border-line text-muted",
    community_suggestion: "border-marigold-deep text-marigold-deep",
  }[tier];
  return <span className={`inline-flex items-center gap-1 rounded-full border-2 px-2 py-0.5 text-xs font-semibold ${cls}`}>
    {(tier === "verified" || tier === "partner") && <span aria-hidden>✓</span>}{t(tier)}</span>;
}

export function PlaceItem({ p, onReport }: { p: Place; onReport?: (p: Place) => void }) {
  const t = useTranslations("places");
  const f = useFormatter();
  const { lang } = useLang();
  const open = isOpenNow(p.hours, new Date());
  return (
    <li className="rounded-xl border border-line bg-surface p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{p.name}</p>
          <p className="text-sm text-muted">{t(`kind.${p.kind}`)} · {formatDistance(p.distance_m, lang)}
            {open !== "unknown" && <> · <span className={open === "open" ? "font-semibold text-teal" : ""}>{t(open === "open" ? "openNow" : "closedNow")}</span></>}
          </p>
        </div>
        <VerificationBadge tier={p.tier} />
      </div>
      {p.address && <p className="mt-1 text-sm">{p.address}</p>}
      {p.offers.length > 0 && <p className="mt-1 text-sm">{t("offers")}: {p.offers.map((o) => t(`offer.${o}`)).join(", ")}</p>}
      <p className="mt-1 text-xs text-muted">
        {p.last_verified ? t("lastVerified", { date: f.dateTime(new Date(p.last_verified.at), { dateStyle: "medium" }), method: t(`method.${p.last_verified.method}`) })
          : p.source === "osm" ? t("osmSource", { date: f.dateTime(new Date(p.last_refreshed_at), { dateStyle: "medium" }) })
          : t("notVerified")}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {p.phone && <a href={telHref(p.phone)} className="inline-flex min-h-12 items-center rounded-xl bg-ink px-4 font-semibold text-on-ink">{t("call")}</a>}
        <a href={directionsLink(p.lat, p.lng)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center rounded-xl border-2 border-ink px-4 font-semibold">{t("directions")}</a>
        {onReport && <button type="button" onClick={() => onReport(p)} className="inline-flex min-h-12 items-center px-2 font-semibold underline underline-offset-4">{t("report")}</button>}
      </div>
    </li>
  );
}
