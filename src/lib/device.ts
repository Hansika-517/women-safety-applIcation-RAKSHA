"use client";
// Device-only mode (D31). Used when this copy of RAKSHA has no server (the GitHub Pages build). Her name,
// trusted contacts and SOS times are kept in this browser only; nothing is uploaded and nothing is sent
// automatically. During an SOS she sends the message herself from her SMS app, so RAKSHA never shows
// "sent", "delivered" or "seen" in this mode.
import { normalisePhone } from "./contacts";

export interface DeviceContact { id: string; name: string; phone: string }
/** Emergency levels: unsafe and caution wait for the cancellation countdown; danger starts at once. */
export type Level = "unsafe" | "caution" | "danger";
export const LEVELS: Level[] = ["unsafe", "caution", "danger"];
export interface DeviceSos { startedAt: string; endedAt?: string; level?: Level }
export type Countdown = 0 | 3 | 5 | 10;
export interface DeviceSettings {
  countdownS: Countdown; shake: boolean; safeWord: string; textSize: "small" | "standard" | "large";
  highContrast: boolean; voiceGuidance: boolean; callerName: string; level: Level;
}
export interface DeviceJourney { dest: string; startedAt: string; dueAt: string }
export interface DeviceData {
  /** `ready`: the first screen is done. `phone`: her own mobile number (E.164), added to her messages.
   *  `email`: optional, kept on this phone only (used when she moves to an account). */
  v: 1; name: string; phone: string; email: string; ready: boolean; contacts: DeviceContact[]; sos: DeviceSos[];
  settings: DeviceSettings; journey: DeviceJourney | null;
}
export const DEFAULT_SETTINGS: DeviceSettings = {
  countdownS: 5, shake: false, safeWord: "", textSize: "standard", highContrast: false, voiceGuidance: false, callerName: "Amma", level: "danger",
};

export const DEVICE_KEY = "raksha.device";
export const MAX_DEVICE_CONTACTS = 5;
const EMPTY: DeviceData = { v: 1, name: "", phone: "", email: "", ready: false, contacts: [], sos: [], settings: DEFAULT_SETTINGS, journey: null };

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const store = (): Store | null => (typeof localStorage === "undefined" ? null : localStorage);

export function loadDevice(s: Store | null = store()): DeviceData {
  try {
    const d = JSON.parse(s?.getItem(DEVICE_KEY) ?? "null");
    if (d && d.v === 1 && Array.isArray(d.contacts) && Array.isArray(d.sos)) {
      // Copies saved before D38 marked setup with `adult: true` and had no phone number.
      const { adult, ...rest } = d as DeviceData & { adult?: boolean };
      return { ...EMPTY, ...rest, ready: rest.ready ?? !!adult, settings: { ...DEFAULT_SETTINGS, ...rest.settings } };
    }
  } catch { /* corrupted copy: start again */ }
  return { ...EMPTY, contacts: [], sos: [] };
}
export function saveDevice(d: DeviceData, s: Store | null = store()) { s?.setItem(DEVICE_KEY, JSON.stringify(d)); }
export function eraseDevice(s: Store | null = store()) { s?.removeItem(DEVICE_KEY); }

export type ProfileError = "name" | "phone" | "email";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function setupDevice(d: DeviceData, name: string, phone: string, email = ""): DeviceData | ProfileError {
  const n = name.trim().slice(0, 60);
  if (!n) return "name";
  const p = normalisePhone(phone);
  if (!p) return "phone";
  const e = email.trim().toLowerCase().slice(0, 120);
  if (e && !EMAIL.test(e)) return "email";
  return { ...d, name: n, phone: p, email: e, ready: true };
}
/** Profile edits in Settings: the same rules as setup. */
export function updateProfile(d: DeviceData, name: string, phone: string, email = ""): DeviceData | ProfileError {
  const r = setupDevice(d, name, phone, email);
  return typeof r === "string" ? r : { ...r, ready: d.ready };
}

export type AddError = "name" | "phone" | "duplicate" | "full";
export function addDeviceContact(d: DeviceData, name: string, phone: string, id: string): DeviceData | AddError {
  if (d.contacts.length >= MAX_DEVICE_CONTACTS) return "full";
  const n = name.trim().slice(0, 60);
  if (!n) return "name";
  const p = normalisePhone(phone);
  if (!p) return "phone";
  if (d.contacts.some((c) => c.phone === p)) return "duplicate";
  return { ...d, contacts: [...d.contacts, { id, name: n, phone: p }] };
}
export function removeDeviceContact(d: DeviceData, id: string): DeviceData {
  return { ...d, contacts: d.contacts.filter((c) => c.id !== id) };
}

/** The open SOS, if any. Only the 20 most recent SOS times are kept. */
export function activeSos(d: DeviceData): DeviceSos | undefined { const l = d.sos[d.sos.length - 1]; return l && !l.endedAt ? l : undefined; }
export function startSos(d: DeviceData, now: Date, level: Level = "danger"): DeviceData {
  if (activeSos(d)) return d;
  return { ...d, sos: [...d.sos, { startedAt: now.toISOString(), level }].slice(-20) };
}
export function endSos(d: DeviceData, now: Date): DeviceData {
  if (!activeSos(d)) return d;
  return { ...d, sos: d.sos.map((s, i) => (i === d.sos.length - 1 ? { ...s, endedAt: now.toISOString() } : s)) };
}

/** Seconds to wait before an SOS starts: danger never waits; shake always waits at least 5 s (accidents). */
export function countdownFor(level: Level, s: DeviceSettings, source: "button" | "voice" | "shake" | "journey" | "safeword" = "button"): number {
  if (source === "safeword") return 0;
  if (source === "shake") return Math.max(5, s.countdownS);
  return level === "danger" ? 0 : s.countdownS;
}

export function updateSettings(d: DeviceData, patch: Partial<DeviceSettings>): DeviceData {
  const next = { ...d.settings, ...patch };
  next.safeWord = next.safeWord.trim().toLowerCase().slice(0, 40);
  next.callerName = next.callerName.trim().slice(0, 30) || DEFAULT_SETTINGS.callerName;
  return { ...d, settings: next };
}

/** A safe word matches only as whole words, so "red" does not fire on "bored". */
export function hasSafeWord(transcript: string, word: string): boolean {
  const w = word.trim().toLowerCase();
  if (!w) return false;
  const esc = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{M}\\p{N}])${esc}($|[^\\p{L}\\p{M}\\p{N}])`, "u").test(transcript.toLowerCase());
}

export function startJourney(d: DeviceData, dest: string, minutes: number, now: Date): DeviceData {
  const m = Math.min(Math.max(Math.round(minutes), 5), 240);
  return { ...d, journey: { dest: dest.trim().slice(0, 80), startedAt: now.toISOString(), dueAt: new Date(now.getTime() + m * 60000).toISOString() } };
}
export function extendJourney(d: DeviceData, minutes: number): DeviceData {
  if (!d.journey) return d;
  const base = Math.max(Date.now(), new Date(d.journey.dueAt).getTime());
  return { ...d, journey: { ...d.journey, dueAt: new Date(base + minutes * 60000).toISOString() } };
}
export function endJourney(d: DeviceData): DeviceData { return { ...d, journey: null }; }

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length]![b.length]!;
}
const CALL_WORDS = ["call", "ring", "phone", "dial", "ಕರೆ", "ಫೋನ್", "कॉल", "फ़ोन", "फोन", "मिलाओ", "लगाओ"];
const words = (s: string) => s.toLowerCase().normalize("NFC").split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

/**
 * "Call Meera" → Meera. Speech engines spell names loosely ("Mira", "meera sharma"), so any word of a
 * contact's name counts, with one or two letters' difference allowed. Needs a call word and exactly one match.
 */
export function findContactInSpeech(transcript: string, contacts: DeviceContact[]): DeviceContact | null {
  const said = words(transcript);
  if (!said.some((w) => CALL_WORDS.some((c) => w === c || w.startsWith(c)))) return null;
  const hits = contacts.filter((c) => words(c.name).some((n) => n.length >= 2 && said.some((w) =>
    w === n || (n.length >= 4 && w.length >= 3 && editDistance(w, n) <= (n.length >= 5 ? 2 : 1)))));
  return hits.length === 1 ? hits[0]! : null;
}
