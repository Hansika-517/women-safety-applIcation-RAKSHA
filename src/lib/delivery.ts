// Delivery evidence (F5, ARCHITECTURE §5). A state is shown only when there is evidence for that exact
// state. "Link opened" may be a link-preview bot, so it is never treated as acknowledgement.
export type NotifStatus = "queued" | "retry" | "sending" | "accepted" | "delivered" | "failed" | "skipped";
export type Channel = "push" | "telegram" | "email" | "sms_gateway" | "mock";

export interface Delivery {
  channel: Channel; kind: string; round: number; status: NotifStatus; attempts: number;
  accepted_at: string | null; delivered_at: string | null; failed_at: string | null; last_error: string | null;
}
export interface ContactDelivery {
  contact_id: string; name: string; priority: number; tier: string;
  opened_at: string | null; acknowledged_at: string | null; deliveries: Delivery[]; no_live_channel: boolean;
}

export type Step = "queued" | "accepted" | "delivered" | "opened" | "acknowledged";
export const STEPS: Step[] = ["queued", "accepted", "delivered", "opened", "acknowledged"];

/** Can this channel ever report "delivered"? Telegram bots get no delivery receipts. */
export function channelReportsDelivery(c: Channel): boolean {
  return c === "push" || c === "email" || c === "sms_gateway";
}

export function channelStep(d: Delivery): Step | "failed" | "skipped" {
  if (d.status === "delivered" && d.delivered_at) return "delivered";
  if (d.status === "accepted" || (d.status === "delivered" && !d.delivered_at)) return "accepted";
  if (d.status === "failed") return "failed";
  if (d.status === "skipped") return "skipped";
  return "queued";
}

/** Highest evidenced step for a contact, across channels. */
export function contactStep(c: ContactDelivery): Step | "failed" | "none" {
  if (c.acknowledged_at) return "acknowledged";
  if (c.opened_at) return "opened";
  const steps = c.deliveries.map(channelStep);
  if (steps.includes("delivered")) return "delivered";
  if (steps.includes("accepted")) return "accepted";
  if (steps.some((s) => s === "queued")) return "queued";
  if (steps.length > 0 && steps.every((s) => s === "failed" || s === "skipped")) return "failed";
  return "none";
}

export function stepIndex(s: Step): number { return STEPS.indexOf(s); }

/** Anyone has acknowledged? Only a human pressing "I'm responding" counts. */
export function anyAcknowledged(cs: ContactDelivery[]): boolean {
  return cs.some((c) => !!c.acknowledged_at);
}
