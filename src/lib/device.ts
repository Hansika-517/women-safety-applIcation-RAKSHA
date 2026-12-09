"use client";
// Device-only mode (D31). Used when this copy of RAKSHA has no server (the GitHub Pages build). Her name,
// trusted contacts and SOS times are kept in this browser only; nothing is uploaded and nothing is sent
// automatically. During an SOS she sends the message herself from her SMS app, so RAKSHA never shows
// "sent", "delivered" or "seen" in this mode.
import { normalisePhone } from "./contacts";

export interface DeviceContact { id: string; name: string; phone: string }
export interface DeviceSos { startedAt: string; endedAt?: string }
export interface DeviceData { v: 1; name: string; adult: boolean; contacts: DeviceContact[]; sos: DeviceSos[] }

export const DEVICE_KEY = "raksha.device";
export const MAX_DEVICE_CONTACTS = 5;
const EMPTY: DeviceData = { v: 1, name: "", adult: false, contacts: [], sos: [] };

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const store = (): Store | null => (typeof localStorage === "undefined" ? null : localStorage);

export function loadDevice(s: Store | null = store()): DeviceData {
  try {
    const d = JSON.parse(s?.getItem(DEVICE_KEY) ?? "null");
    if (d && d.v === 1 && Array.isArray(d.contacts) && Array.isArray(d.sos)) return { ...EMPTY, ...d };
  } catch { /* corrupted copy: start again */ }
  return { ...EMPTY, contacts: [], sos: [] };
}
export function saveDevice(d: DeviceData, s: Store | null = store()) { s?.setItem(DEVICE_KEY, JSON.stringify(d)); }
export function eraseDevice(s: Store | null = store()) { s?.removeItem(DEVICE_KEY); }

export function setupDevice(d: DeviceData, name: string, adult: boolean): DeviceData | "name" | "adult" {
  const n = name.trim().slice(0, 60);
  if (!n) return "name";
  if (!adult) return "adult";
  return { ...d, name: n, adult: true };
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
export function startSos(d: DeviceData, now: Date): DeviceData {
  if (activeSos(d)) return d;
  return { ...d, sos: [...d.sos, { startedAt: now.toISOString() }].slice(-20) };
}
export function endSos(d: DeviceData, now: Date): DeviceData {
  if (!activeSos(d)) return d;
  return { ...d, sos: d.sos.map((s, i) => (i === d.sos.length - 1 ? { ...s, endedAt: now.toISOString() } : s)) };
}
