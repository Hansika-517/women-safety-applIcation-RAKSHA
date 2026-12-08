"use client";
// Infrastructure issue (M4): poor lighting, broken streetlight, etc. Location is rounded to about 100 m on the
// server, photos are re-encoded on the device to strip EXIF/GPS, and reports expire after 90 days.
// Not a "danger zone" map and never about people.
import { useState } from "react";
import { useTranslations } from "next-intl";
import { PageTitle, PageHeader, Banner, Button } from "@/components/ui/basic";
import { TextArea, Select } from "@/components/ui/forms";
import { PointPicker } from "@/components/app/PointPicker";
import { MySubmissions } from "@/components/app/MySubmissions";
import { useAuth } from "@/components/providers/Auth";
import { rpc, supabase } from "@/lib/supabase";
import { ISSUE_CATEGORIES, stripAndShrink } from "@/lib/places";

export default function Issue() {
  const t = useTranslations("places");
  const { session } = useAuth();
  const [cat, setCat] = useState<string>("poor_lighting");
  const [pt, setPt] = useState<{ lat: number; lng: number } | null>(null);
  const [details, setDetails] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "safe" | "warn"; text: string } | null>(null);
  const [n, setN] = useState(0);
  const submit = async () => {
    setBusy(true); setMsg(null);
    try {
      let path: string | null = null;
      if (file) {
        const blob = await stripAndShrink(file);
        path = `${session!.user.id}/${crypto.randomUUID()}.jpg`;
        const up = await supabase().storage.from("issue-photos").upload(path, blob, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
      }
      const r = await rpc<{ ok: boolean; reason?: string }>("issue_report", { p_category: cat, p_lat: pt!.lat, p_lng: pt!.lng, p_details: details.trim(), p_photo_path: path });
      setMsg(r.ok ? { tone: "safe", text: t("issueThanks") } : { tone: "warn", text: t("rateLimited") });
      if (r.ok) { setDetails(""); setFile(null); setN(n + 1); }
    } catch { setMsg({ tone: "warn", text: t("submitFailed") }); }
    setBusy(false);
  };
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={t("issueTitle")} />
      <PageHeader title={t("issueTitle")} lead={t("issueLead")} />
      <Banner tone="info">{t("issueNotPeople")}</Banner>
      <Select label={t("issueCategory")} value={cat} onChange={(e) => setCat(e.target.value)} options={ISSUE_CATEGORIES.map((c) => ({ value: c, label: t(`issueCat.${c}`) }))} />
      <PointPicker value={pt} onChange={setPt} />
      <p className="text-sm text-muted">{t("issueRounded")}</p>
      <TextArea label={t("details")} hint={t("detailsHint")} rows={3} maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} />
      <div className="flex flex-col gap-1">
        <label htmlFor="photo" className="font-semibold">{t("photo")}</label>
        <input id="photo" type="file" accept="image/*" aria-describedby="photo-hint" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="min-h-12" />
        <p id="photo-hint" className="text-sm text-muted">{t("photoHint")}</p>
      </div>
      {msg && <Banner tone={msg.tone} role="status">{msg.text}</Banner>}
      <Button onClick={submit} disabled={busy || !pt}>{t("submit")}</Button>
      <MySubmissions key={n} />
    </div>
  );
}
