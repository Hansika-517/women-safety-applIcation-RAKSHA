"use client";
// Web Push subscription for this device: the owner's own device (journey prompts) or a contact's
// device from the invitation page. iOS needs RAKSHA installed to the Home Screen (iOS 16.4+).
import { env } from "./env";
import { b64uDecode } from "./b64";

export function pushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export async function subscribePush(): Promise<PushSubscriptionJSON | null> {
  if (!pushSupported() || !env.vapidPublicKey) return null;
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return null;
  const reg = await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub = existing ?? await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: b64uDecode(env.vapidPublicKey) as BufferSource,
  });
  return sub.toJSON();
}
