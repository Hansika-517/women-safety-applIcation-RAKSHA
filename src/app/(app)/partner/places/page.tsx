"use client";
import { useState } from "react";
import { useTranslations, useFormatter } from "next-intl";
import { PageTitle, PageHeader, Card, Button, Loading, ErrorState, EmptyState, Badge } from "@/components/ui/basic";
import { TextField } from "@/components/ui/forms";
import { VerificationBadge, type Tier } from "@/components/ui/places";
import { RoleGate } from "@/components/app/RoleGate";
import { useAsync } from "@/lib/hooks";
import { rpc } from "@/lib/supabase";

interface P { id: string; name: string; kind: string; tier: Tier; hours: string | null; phone: string | null; offers: string[]; hidden: boolean; verified_until: string | null; open_reports: number }

function Editor({ p, onSaved }: { p: P; onSaved: () => void }) {
  const t = useTranslations("partner");
  const tp = useTranslations("places");
  const f = useFormatter();
  const [hours, setHours] = useState(p.hours ?? "");
  const [phone, setPhone] = useState(p.phone ?? "");
  const [ok, setOk] = useState(false);
  const save = async () => { await rpc("partner_update_place", { p_id: p.id, p_hours: hours, p_phone: phone, p_offers: p.offers }); setOk(true); onSaved(); };
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{p.name}</h2><VerificationBadge tier={p.tier} />{p.hidden && <Badge tone="alert">{t("hidden")}</Badge>}</div>
      {p.verified_until && <p className="text-sm text-muted">{t("verifiedUntil", { date: f.dateTime(new Date(p.verified_until), { dateStyle: "medium" }) })}</p>}
      {p.open_reports > 0 && <p className="text-sm font-semibold text-alert-text">{t("openReports", { n: p.open_reports })}</p>}
      <TextField label={tp("hours")} value={hours} maxLength={80} onChange={(e) => { setHours(e.target.value); setOk(false); }} />
      <TextField label={t("phone")} type="tel" value={phone} onChange={(e) => { setPhone(e.target.value); setOk(false); }} />
      <Button variant="secondary" onClick={save}>{t("save")}</Button>
      {ok && <p role="status" className="font-semibold text-safe-text">{t("saved")}</p>}
    </Card>
  );
}

export default function PartnerPlaces() {
  const t = useTranslations("partner");
  const q = useAsync(() => rpc<P[]>("partner_places"));
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("placesTitle")} />
      <PageHeader title={t("placesTitle")} lead={t("placesLead")} />
      <RoleGate any={["partner", "admin"]}>
        {q.loading ? <Loading /> : q.error ? <ErrorState onRetry={q.reload} /> : !q.data?.length ? <EmptyState title={t("noPlaces")} /> :
          q.data.map((p) => <Editor key={p.id} p={p} onSaved={q.reload} />)}
      </RoleGate>
    </div>
  );
}
