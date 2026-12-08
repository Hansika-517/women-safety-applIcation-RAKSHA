// Readiness checklist (F5): concrete checks with fixes, never a made-up safety score.
export interface ReadinessData {
  verified_contacts: number; pending_contacts: number; contacts_with_live_channel: number; failing_channels: number;
  has_pin: boolean; own_push: boolean; last_drill_at: string | null; phone_set: boolean; dispatcher_last_run: string | null; server_now: string;
}
export interface Check { id: string; ok: boolean; fix: string; severity: "critical" | "important" | "nice" }

export function readinessChecks(d: ReadinessData, env: { location: PermissionState | "unsupported"; online: boolean; push: boolean }): Check[] {
  const drillAge = d.last_drill_at ? (new Date(d.server_now).getTime() - new Date(d.last_drill_at).getTime()) / 86400000 : Infinity;
  const dispatcherAge = d.dispatcher_last_run ? (new Date(d.server_now).getTime() - new Date(d.dispatcher_last_run).getTime()) / 1000 : Infinity;
  return [
    { id: "contacts", ok: d.verified_contacts > 0, fix: "/contacts", severity: "critical" },
    { id: "channels", ok: d.contacts_with_live_channel > 0, fix: "/contacts", severity: "critical" },
    { id: "failing", ok: d.failing_channels === 0, fix: "/contacts", severity: "important" },
    { id: "location", ok: env.location === "granted", fix: "/readiness#location", severity: "important" },
    { id: "connectivity", ok: env.online, fix: "/emergency", severity: "important" },
    { id: "server", ok: dispatcherAge < 120, fix: "/how-it-works", severity: "important" },
    { id: "pin", ok: d.has_pin, fix: "/settings#pin", severity: "important" },
    { id: "notifications", ok: d.own_push || !env.push, fix: "/settings#notifications", severity: "nice" },
    { id: "phone", ok: d.phone_set, fix: "/settings#profile", severity: "nice" },
    { id: "drill", ok: drillAge < 90, fix: "/readiness#drill", severity: "nice" },
  ];
}
