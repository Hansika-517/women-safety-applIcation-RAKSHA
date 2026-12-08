"use client";
// Offline SOS outbox (M2). The intent is stored on the device before any network call and retried with
// the same idempotency key until the server confirms. Nothing here is ever shown as "sent".
import { get, set, del } from "idb-keyval";

export interface PendingSos {
  key: string;
  source: "button" | "voice" | "drill";
  device_created_at: string;
  fix: { lat: number; lng: number; accuracy_m: number | null; at: string } | null;
  attempts: number;
}
const K = "raksha.outbox.sos";

export async function putPending(p: PendingSos) { await set(K, p); }
export async function getPending(): Promise<PendingSos | undefined> { return (await get(K)) as PendingSos | undefined; }
export async function clearPending() { await del(K); }
