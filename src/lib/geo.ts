export interface Fix { lat: number; lng: number; accuracy_m: number | null; at: string }

export function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(m: number, locale = "en"): string {
  const nf = (n: number, d: number) => n.toLocaleString(locale === "en" ? "en-IN" : `${locale}-IN`, { maximumFractionDigits: d });
  return m < 1000 ? `${nf(Math.round(m / 10) * 10, 0)} m` : `${nf(m / 1000, 1)} km`;
}

export type Freshness = "fresh" | "aging" | "stale" | "unknown";
/** Stale positions must look stale: never animate or guess movement. */
export function freshness(at: string | null | undefined, now: number): Freshness {
  if (!at) return "unknown";
  const age = (now - new Date(at).getTime()) / 1000;
  if (age < 60) return "fresh";
  if (age < 300) return "aging";
  return "stale";
}

export function ageSeconds(at: string | null | undefined, now: number): number | null {
  return at ? Math.max(0, Math.round((now - new Date(at).getTime()) / 1000)) : null;
}

export function osmLink(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lng.toFixed(5)}#map=17/${lat.toFixed(5)}/${lng.toFixed(5)}`;
}
export function directionsLink(lat: number, lng: number): string {
  // Opens the device's maps app on Android/iOS through the geo-agnostic Google Maps URL scheme.
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/** Approximate a point to ~100 m for community issue reports. */
export function roundCoord(x: number): number { return Math.round(x * 1000) / 1000; }

/** Manual area search when location is denied (Bengaluru localities; centroids are approximate). */
export const AREAS: { id: string; name: string; lat: number; lng: number }[] = [
  { id: "rr-nagar", name: "Rajarajeshwari Nagar", lat: 12.9274, lng: 77.5155 },
  { id: "kengeri", name: "Kengeri", lat: 12.9177, lng: 77.4838 },
  { id: "jayanagar", name: "Jayanagar", lat: 12.925, lng: 77.5938 },
  { id: "majestic", name: "Majestic (Kempegowda Bus Station)", lat: 12.9767, lng: 77.5713 },
  { id: "mg-road", name: "MG Road", lat: 12.9755, lng: 77.6066 },
  { id: "koramangala", name: "Koramangala", lat: 12.9352, lng: 77.6245 },
  { id: "whitefield", name: "Whitefield", lat: 12.9698, lng: 77.75 },
  { id: "yelahanka", name: "Yelahanka", lat: 13.1007, lng: 77.5963 },
  { id: "electronic-city", name: "Electronic City", lat: 12.8452, lng: 77.6602 },
  { id: "malleshwaram", name: "Malleshwaram", lat: 13.0031, lng: 77.5643 },
];
