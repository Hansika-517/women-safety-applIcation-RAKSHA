"use client";
// MapView (MapLibre GL + OpenFreeMap tiles). Every map has a text list equivalent on the same screen, so
// if the map fails to load the page still works. Markers never animate between positions.
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { env } from "@/lib/env";

export interface MapMarker { id: string; lat: number; lng: number; label: string; tone?: "ink" | "alert" | "teal" | "muted"; radiusM?: number | null }

export function MapView({ center, zoom = 14, markers, trail, className = "h-64", ariaLabel }:
  { center: { lat: number; lng: number }; zoom?: number; markers: MapMarker[]; trail?: { lat: number; lng: number }[]; className?: string; ariaLabel: string }) {
  const t = useTranslations("map");
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const markerRefs = useRef<import("maplibre-gl").Marker[]>([]);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const maplibre = await import("maplibre-gl");
        await import("maplibre-gl/dist/maplibre-gl.css");
        if (cancelled || !el.current) return;
        const map = new maplibre.Map({ container: el.current, style: env.mapStyleUrl, center: [center.lng, center.lat], zoom,
          attributionControl: { compact: true }, cooperativeGestures: true });
        map.on("error", () => setFailed((f) => f || !map.isStyleLoaded()));
        map.on("load", () => setReady(true));
        mapRef.current = map;
        setTimeout(() => { if (!cancelled && !map.isStyleLoaded()) setFailed(true); }, 12000);
      } catch { setFailed(true); }
    })();
    return () => { cancelled = true; mapRef.current?.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (async () => {
      const maplibre = await import("maplibre-gl");
      markerRefs.current.forEach((m) => m.remove());
      markerRefs.current = markers.map((m) => {
        const dot = document.createElement("div");
        const color = { ink: "#1F1B3A", alert: "#C62828", teal: "#146C63", muted: "#8a86a0" }[m.tone ?? "ink"];
        dot.style.cssText = `width:18px;height:18px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 0 0 1px ${color}`;
        dot.setAttribute("aria-hidden", "true");
        return new maplibre.Marker({ element: dot }).setLngLat([m.lng, m.lat]).setPopup(new maplibre.Popup({ offset: 12 }).setText(m.label)).addTo(map);
      });
      const accuracy = markers.find((m) => m.radiusM);
      const circle = accuracy ? circlePolygon(accuracy.lat, accuracy.lng, accuracy.radiusM!) : null;
      const src = map.getSource("acc") as import("maplibre-gl").GeoJSONSource | undefined;
      const data = { type: "FeatureCollection", features: [
        ...(circle ? [{ type: "Feature", properties: { k: "acc" }, geometry: { type: "Polygon", coordinates: [circle] } }] : []),
        ...(trail && trail.length > 1 ? [{ type: "Feature", properties: { k: "trail" }, geometry: { type: "LineString", coordinates: trail.map((p) => [p.lng, p.lat]) } }] : []),
      ] } as GeoJSON.FeatureCollection;
      if (src) src.setData(data);
      else {
        map.addSource("acc", { type: "geojson", data });
        map.addLayer({ id: "acc-fill", type: "fill", source: "acc", filter: ["==", ["get", "k"], "acc"], paint: { "fill-color": "#C62828", "fill-opacity": 0.12 } });
        map.addLayer({ id: "trail", type: "line", source: "acc", filter: ["==", ["get", "k"], "trail"], paint: { "line-color": "#1F1B3A", "line-width": 3, "line-dasharray": [2, 1] } });
      }
      map.jumpTo({ center: [center.lng, center.lat] });
    })();
  }, [markers, trail, center.lat, center.lng, ready]);

  if (failed) return <div className={`${className} flex items-center justify-center rounded-xl border-2 border-dashed border-line p-4 text-center text-muted`}>{t("failed")}</div>;
  return <div ref={el} role="region" aria-label={ariaLabel} className={`${className} overflow-hidden rounded-xl border border-line`} />;
}

function circlePolygon(lat: number, lng: number, r: number): number[][] {
  const pts: number[][] = [];
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * 2 * Math.PI;
    pts.push([lng + (r / (111320 * Math.cos((lat * Math.PI) / 180))) * Math.cos(a), lat + (r / 110540) * Math.sin(a)]);
  }
  return pts;
}
