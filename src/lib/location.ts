"use client";
// Location service (F2, M5). Never blocks an alert: callers get the last known fix immediately and a fresh
// fix later. Location is only collected during an SOS, a journey or a share the user started.
import type { Fix } from "./geo";

let last: Fix | null = null;
const LS = "raksha.lastfix";

export function lastKnown(): Fix | null {
  if (last) return last;
  try { const s = sessionStorage.getItem(LS); if (s) last = JSON.parse(s); } catch { /* ignore */ }
  return last;
}
function remember(f: Fix) {
  last = f;
  try { sessionStorage.setItem(LS, JSON.stringify(f)); } catch { /* ignore */ }
}
export function forgetLocation() { last = null; try { sessionStorage.removeItem(LS); } catch { /* ignore */ } }

export type GeoError = "unsupported" | "denied" | "unavailable" | "timeout";

export function getFix(timeoutMs = 8000): Promise<Fix> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return reject("unsupported" as GeoError);
    navigator.geolocation.getCurrentPosition(
      (p) => { const f = toFix(p); remember(f); resolve(f); },
      (e) => reject((e.code === 1 ? "denied" : e.code === 3 ? "timeout" : "unavailable") as GeoError),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 15000 },
    );
  });
}

export function watch(onFix: (f: Fix) => void, onError: (e: GeoError) => void): () => void {
  if (typeof navigator === "undefined" || !navigator.geolocation) { onError("unsupported"); return () => undefined; }
  const id = navigator.geolocation.watchPosition(
    (p) => { const f = toFix(p); remember(f); onFix(f); },
    (e) => onError(e.code === 1 ? "denied" : e.code === 3 ? "timeout" : "unavailable"),
    { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

function toFix(p: GeolocationPosition): Fix {
  return { lat: p.coords.latitude, lng: p.coords.longitude, accuracy_m: Math.round(p.coords.accuracy), at: new Date(p.timestamp).toISOString() };
}

export async function permissionState(): Promise<PermissionState | "unsupported"> {
  try {
    if (!navigator.permissions) return "unsupported";
    const s = await navigator.permissions.query({ name: "geolocation" as PermissionName });
    return s.state;
  } catch { return "unsupported"; }
}

// Screen wake lock keeps live sharing going while the screen stays on (browsers stop GPS when locked).
type WakeLockSentinelLike = { release: () => Promise<void> };
export async function keepAwake(): Promise<(() => void) | null> {
  try {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<WakeLockSentinelLike> } }).wakeLock;
    if (!wl) return null;
    const s = await wl.request("screen");
    return () => { s.release().catch(() => undefined); };
  } catch { return null; }
}

// Battery Status API: Chromium only. Returns null when unsupported (never pretends to monitor).
export async function batteryLevel(): Promise<number | null> {
  try {
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number }> };
    if (!nav.getBattery) return null;
    const b = await nav.getBattery();
    return Math.round(b.level * 100);
  } catch { return null; }
}
export function batterySupported(): boolean {
  return typeof navigator !== "undefined" && "getBattery" in navigator;
}
