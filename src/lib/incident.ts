"use client";
// Shared incident service (F1, F5, M1, M2). Every SOS entry point (button, voice, drill, shortcut) calls
// startSos(). Order: write the intent to the device outbox, then call the server with an idempotency key,
// never waiting for GPS: the last known fix goes first and a fresh fix follows.
import { rpc, pokeDispatcher, RakshaError } from "./supabase";
import { lastKnown, getFix } from "./location";
import { putPending, getPending, clearPending, type PendingSos } from "./outbox";
import { backendConfigured } from "./env";

export type StartResult =
  | { ok: true; incidentId: string; sessionId: string }
  | { ok: false; reason: "offline" | "server" | "auth" };

export function newKey(): string {
  return crypto.randomUUID();
}

async function send(p: PendingSos): Promise<StartResult> {
  if (!backendConfigured()) return { ok: false, reason: "server" };
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { ok: false, reason: "offline" };
  try {
    const r = await rpc<{ incident_id: string; share_session_id: string }>("incident_create", {
      p_client_key: p.key,
      p_lat: p.fix?.lat ?? null, p_lng: p.fix?.lng ?? null, p_accuracy: p.fix?.accuracy_m ?? null, p_fix_at: p.fix?.at ?? null,
      p_device_created_at: p.device_created_at,
      p_source: p.source === "drill" ? "drill" : p.source,
      p_is_test: p.source === "drill",
    });
    await clearPending();
    pokeDispatcher();
    return { ok: true, incidentId: r.incident_id, sessionId: r.share_session_id };
  } catch (e) {
    await putPending({ ...p, attempts: p.attempts + 1 });
    if (e instanceof RakshaError && e.code === "RAKSHA_AUTH_REQUIRED") return { ok: false, reason: "auth" };
    if (e instanceof TypeError || (typeof navigator !== "undefined" && !navigator.onLine)) return { ok: false, reason: "offline" };
    return { ok: false, reason: "server" };
  }
}

export async function startSos(key: string, source: "button" | "voice" | "drill"): Promise<StartResult> {
  const p: PendingSos = { key, source, device_created_at: new Date().toISOString(), fix: lastKnown(), attempts: 0 };
  await putPending(p);
  const r = await send(p);
  if (r.ok) {
    // Fresh fix after the alert went out.
    getFix(10000).then((f) => postLocation(r.sessionId, f)).catch(() => undefined);
  }
  return r;
}

/** Retries a stored SOS intent (on reconnect or app start) with the same key. */
export async function retryPending(): Promise<StartResult | null> {
  const p = await getPending();
  if (!p) return null;
  return send(p);
}

export async function postLocation(sessionId: string, f: { lat: number; lng: number; accuracy_m: number | null; at: string }, battery?: number | null) {
  return rpc<{ ok: boolean; stopped?: boolean }>("location_post", {
    p_session: sessionId, p_lat: f.lat, p_lng: f.lng, p_accuracy: f.accuracy_m, p_captured_at: f.at, p_battery: battery ?? null,
  });
}

export async function endSos(incidentId: string, pin: string | null, reason: "safe" | "false_alarm") {
  return rpc<{ result: "resolved" | "wrong_pin" | "locked"; locked_until?: string }>("incident_end", {
    p_incident: incidentId, p_pin: pin, p_reason: reason,
  });
}

export interface IncidentView {
  id: string; status: "active" | "acknowledged" | "resolved" | "cancelled"; masked?: boolean;
  is_test: boolean; source: string; duress: boolean; started_at: string; acknowledged_at: string | null; resolved_at: string | null;
  device_created_at: string | null; escalation_level: number; next_escalation_at: string | null; share_session_id: string;
  server_now: string;
  last_fix: { lat: number; lng: number; accuracy_m: number | null; at: string } | null;
  contacts: import("./delivery").ContactDelivery[];
  events: { at: string; type: string; actor_type: string }[];
}
export const viewIncident = (id: string) => rpc<IncidentView | null>("incident_view", { p_incident: id });
export const currentIncident = () => rpc<{ id: string } | null>("incident_current");
