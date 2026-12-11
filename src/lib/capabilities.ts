// Single source of truth for capability status (shown on /how-it-works, mirrored in docs/SPEC.md §2).
export type Cls = "WEB" | "NATIVE" | "EXTERNAL" | "DEMO";
export type Status = "live" | "needs_key" | "demo" | "native" | "not_built";
export interface Capability { id: string; cls: Cls[]; status: Status }

export const CAPABILITIES: Capability[] = [
  { id: "sos", cls: ["WEB"], status: "live" },
  { id: "call112", cls: ["WEB"], status: "live" },
  { id: "push", cls: ["WEB", "EXTERNAL"], status: "live" },
  { id: "telegram", cls: ["EXTERNAL"], status: "live" },
  { id: "email", cls: ["EXTERNAL"], status: "needs_key" },
  { id: "smsAuto", cls: ["EXTERNAL", "NATIVE"], status: "not_built" },
  { id: "smsDevice", cls: ["WEB"], status: "live" },
  { id: "deviceMode", cls: ["WEB"], status: "live" },
  { id: "tracking", cls: ["WEB"], status: "live" },
  { id: "background", cls: ["NATIVE"], status: "native" },
  { id: "escalation", cls: ["WEB", "EXTERNAL"], status: "live" },
  { id: "offline", cls: ["WEB"], status: "live" },
  { id: "journey", cls: ["WEB"], status: "live" },
  { id: "nearby", cls: ["WEB", "EXTERNAL"], status: "live" },
  { id: "safePlaces", cls: ["WEB"], status: "live" },
  { id: "voice", cls: ["WEB", "DEMO"], status: "demo" },
  { id: "sharing", cls: ["WEB"], status: "live" },
  { id: "card", cls: ["WEB"], status: "live" },
  { id: "dial", cls: ["WEB"], status: "live" },
  { id: "messages", cls: ["WEB", "EXTERNAL"], status: "live" },
  { id: "battery", cls: ["WEB", "DEMO"], status: "demo" },
  { id: "a11y", cls: ["WEB"], status: "live" },
  { id: "widgets", cls: ["NATIVE"], status: "native" },
  { id: "shortcut", cls: ["WEB"], status: "live" },
  { id: "selfDefense", cls: ["WEB"], status: "live" },
  { id: "police", cls: ["EXTERNAL"], status: "not_built" },
  { id: "mock", cls: ["DEMO"], status: "demo" },
];
