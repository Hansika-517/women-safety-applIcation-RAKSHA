"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/basic";
import { Select } from "@/components/ui/forms";
import { getFix } from "@/lib/location";
import { AREAS } from "@/lib/geo";

/** Location for a submission: current GPS or a named area. Coordinates are never shown or logged. */
export function PointPicker({ value, onChange }: { value: { lat: number; lng: number } | null; onChange: (p: { lat: number; lng: number } | null) => void }) {
  const t = useTranslations("places");
  const [src, setSrc] = useState<"gps" | string>("");
  const [err, setErr] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <Button variant="secondary" onClick={() => { setErr(false); getFix(10000).then((f) => { setSrc("gps"); onChange({ lat: f.lat, lng: f.lng }); }, () => setErr(true)); }}>{t("useMyLocation")}</Button>
      <Select label={t("orArea")} value={src === "gps" ? "" : src} onChange={(e) => { const a = AREAS.find((x) => x.id === e.target.value); setSrc(e.target.value); onChange(a ? { lat: a.lat, lng: a.lng } : null); }}
        options={[{ value: "", label: t("chooseArea") }, ...AREAS.map((a) => ({ value: a.id, label: a.name }))]} />
      {err && <p role="alert" className="font-semibold text-alert-text">{t("noFix")}</p>}
      <p className="text-sm" aria-live="polite">{value ? (src === "gps" ? t("locationSetGps") : t("locationSetArea")) : t("locationNotSet")}</p>
    </div>
  );
}
