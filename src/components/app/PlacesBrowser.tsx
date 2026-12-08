"use client";
// Help nearby (F4) and the Safe Places network (F7, M3). The list always works, even when the map does not.
import Link from "next/link";
import { useTranslations, useFormatter } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Banner, Button, EmptyState, Loading, ErrorState } from "@/components/ui/basic";
import { PlaceItem, type Place } from "@/components/ui/places";
import { MapView } from "@/components/ui/map";
import { BottomSheet } from "@/components/ui/dialogs";
import { Checkbox, Select, TextArea } from "@/components/ui/forms";
import { AREAS } from "@/lib/geo";
import { getFix } from "@/lib/location";
import { rpc, RakshaError } from "@/lib/supabase";
import { backendConfigured } from "@/lib/env";
import { useAuth } from "@/components/providers/Auth";

const KINDS = ["police", "hospital", "pharmacy", "safe_place", "campus_security", "shop", "ngo"] as const;
type Filter = "all" | "safe" | (typeof KINDS)[number];

export function PlacesBrowser({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("places");
  const f = useFormatter();
  const { session } = useAuth();
  const [origin, setOrigin] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [locState, setLocState] = useState<"idle" | "locating" | "denied" | "unavailable">("idle");
  const [filter, setFilter] = useState<Filter>("all");
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [error, setError] = useState(false);
  const [view, setView] = useState<"list" | "map">("list");
  const [report, setReport] = useState<Place | null>(null);
  const [issues, setIssues] = useState<{ id: string; category: string; details: string | null; created_at: string }[]>([]);

  const locate = useCallback(async () => {
    setLocState("locating");
    try { const fix = await getFix(10000); setOrigin({ lat: fix.lat, lng: fix.lng, label: t("yourLocation") }); setLocState("idle"); }
    catch (e) { setLocState(e === "denied" ? "denied" : "unavailable"); }
  }, [t]);

  useEffect(() => {
    if (!origin || !backendConfigured()) return;
    setPlaces(null); setError(false);
    const kinds = filter === "all" ? null : filter === "safe" ? null : [filter];
    rpc<Place[]>("places_nearby", { p_lat: origin.lat, p_lng: origin.lng, p_radius_m: 10000, p_kinds: kinds, p_limit: 60 })
      .then((d) => setPlaces(filter === "safe" ? d.filter((p) => p.tier === "verified" || p.tier === "partner") : d))
      .catch(() => setError(true));
    rpc<typeof issues>("issues_nearby", { p_lat: origin.lat, p_lng: origin.lng, p_radius_m: 3000 }).then(setIssues).catch(() => setIssues([]));
  }, [origin, filter]);

  const markers = useMemo(() => [
    ...(origin ? [{ id: "me", lat: origin.lat, lng: origin.lng, label: origin.label, tone: "alert" as const }] : []),
    ...(places ?? []).map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, label: `${p.name} (${t(`tier.${p.tier}`)})`, tone: (p.tier === "verified" || p.tier === "partner" ? "teal" : "ink") as "teal" | "ink" })),
  ], [origin, places, t]);

  return (
    <div className="flex flex-col gap-4">
      <Banner tone="info">{t("noGuarantee")}</Banner>
      <div className="flex flex-wrap items-end gap-2">
        <Button onClick={locate} disabled={locState === "locating"}>{locState === "locating" ? t("locating") : t("useLocation")}</Button>
        <label className="flex flex-col text-sm font-semibold">{t("orArea")}
          <select className="min-h-12 rounded-xl border-2 border-line bg-surface px-2 text-base" value=""
            onChange={(e) => { const a = AREAS.find((x) => x.id === e.target.value); if (a) setOrigin({ lat: a.lat, lng: a.lng, label: a.name }); }}>
            <option value="">{t("chooseArea")}</option>
            {AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
      </div>
      {locState === "denied" && <Banner tone="warn" title={t("deniedTitle")}>{t("deniedBody")}</Banner>}
      {locState === "unavailable" && <Banner tone="warn">{t("unavailable")}</Banner>}
      {!backendConfigured() && <Banner tone="warn">{t("noBackend")}</Banner>}
      {origin && (
        <>
          <p className="text-sm">{t("near", { place: origin.label })}</p>
          <div role="group" aria-label={t("filter")} className="flex flex-wrap gap-2">
            {(["all", "safe", ...KINDS] as Filter[]).map((k) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
                className={`min-h-12 rounded-full border-2 px-3 text-sm font-semibold ${filter === k ? "border-ink bg-ink text-on-ink" : "border-line"}`}>
                {k === "all" ? t("filterAll") : k === "safe" ? t("filterSafe") : t(`kind.${k}`)}
              </button>
            ))}
          </div>
          <div role="group" aria-label={t("viewAs")} className="flex gap-2">
            {(["list", "map"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                className={`min-h-12 flex-1 rounded-xl border-2 font-semibold ${view === v ? "border-ink bg-surface-2" : "border-line"}`}>{t(`view.${v}`)}</button>
            ))}
          </div>
          {view === "map" && <MapView center={origin} markers={markers} className="h-80" ariaLabel={t("mapAria")} />}
          {error ? <ErrorState /> : places === null ? <Loading /> : places.length === 0 ? (
            <EmptyState title={t("emptyTitle")} body={filter === "safe" ? t("emptySafe") : t("emptyBody")} />
          ) : (
            <ul className="flex flex-col gap-3" aria-label={t("listAria")}>
              {places.map((p) => <PlaceItem key={p.id} p={p} onReport={session ? setReport : undefined} />)}
            </ul>
          )}
          {issues.length > 0 && !compact && (
            <section aria-labelledby="issues-h" className="mt-2">
              <h2 id="issues-h" className="font-display text-lg font-semibold">{t("issuesTitle")}</h2>
              <p className="text-sm text-muted">{t("issuesNote")}</p>
              <ul className="mt-2 flex flex-col gap-2">{issues.map((i) => (
                <li key={i.id} className="rounded-xl border border-line p-3 text-sm"><span className="font-semibold">{t(`issue.${i.category}`)}</span> · {f.dateTime(new Date(i.created_at), { dateStyle: "medium" })}{i.details ? `: ${i.details}` : ""}</li>
              ))}</ul>
            </section>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-3 text-sm font-semibold">
        {session ? (
          <>
            <Link href="/places/suggest" className="inline-flex min-h-12 items-center underline underline-offset-4">{t("suggest")}</Link>
            <Link href="/places/issue" className="inline-flex min-h-12 items-center underline underline-offset-4">{t("reportIssue")}</Link>
          </>
        ) : <Link href="/sign-in" className="inline-flex min-h-12 items-center underline underline-offset-4">{t("signInToSuggest")}</Link>}
        <Link href="/partner/apply" className="inline-flex min-h-12 items-center underline underline-offset-4">{t("partnerApply")}</Link>
      </div>
      <p className="text-xs text-muted">{t("attribution")}</p>
      <ReportSheet place={report} onClose={() => setReport(null)} />
    </div>
  );
}

function ReportSheet({ place, onClose }: { place: Place | null; onClose: () => void }) {
  const t = useTranslations("places");
  const [category, setCategory] = useState("wrong_info");
  const [details, setDetails] = useState("");
  const [serious, setSerious] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error" | "limited">("idle");
  useEffect(() => { setState("idle"); setDetails(""); setSerious(false); }, [place]);
  const submit = async () => {
    if (!place) return;
    setState("busy");
    try {
      const r = await rpc<{ ok: boolean; reason?: string }>("place_report", { p_place: place.id, p_category: category, p_details: details, p_serious: serious });
      setState(r.ok ? "done" : r.reason === "rate_limited" ? "limited" : "error");
    } catch (e) { setState(e instanceof RakshaError ? "error" : "error"); }
  };
  return (
    <BottomSheet open={!!place} onOpenChange={(o) => !o && onClose()} title={t("reportTitle", { name: place?.name ?? "" })}>
      {state === "done" ? <Banner tone="safe" role="status" title={t("reportThanks")}>{serious ? t("reportHidden") : t("reportQueued")}</Banner> : (
        <div className="flex flex-col gap-3">
          <Select label={t("reportCategory")} value={category} onChange={(e) => setCategory(e.target.value)}
            options={["closed", "wrong_info", "unsafe", "refused_help", "other"].map((v) => ({ value: v, label: t(`reportCat.${v}`) }))} />
          <TextArea label={t("reportDetails")} hint={t("reportDetailsHint")} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
          <Checkbox label={t("reportSerious")} hint={t("reportSeriousHint")} checked={serious} onChange={(e) => setSerious(e.target.checked)} />
          {state === "error" && <p role="alert" className="font-semibold text-alert-text">{t("reportError")}</p>}
          {state === "limited" && <p role="alert" className="font-semibold text-alert-text">{t("rateLimited")}</p>}
          <Button onClick={submit} disabled={state === "busy"}>{t("reportSend")}</Button>
        </div>
      )}
    </BottomSheet>
  );
}
