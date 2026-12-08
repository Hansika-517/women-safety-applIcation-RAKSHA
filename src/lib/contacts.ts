// Shared contact helpers (F3). Device links (sms:, tel:, share) are user-initiated and never marked as
// sent by RAKSHA.
export function inviteUrl(token: string): string {
  return `${window.location.origin}/invite/${token}`;
}
export function telHref(num: string): string {
  return `tel:${num.replace(/[^\d+]/g, "")}`;
}
/** sms: link with several recipients. Android uses ',' and iOS accepts ','; body via ?body= (&body= on old iOS). */
export function smsHref(numbers: string[], body: string): string {
  const to = numbers.map((n) => n.replace(/[^\d+]/g, "")).join(",");
  return `sms:${to}?body=${encodeURIComponent(body)}`;
}
export function normalisePhone(input: string): string | null {
  const d = input.replace(/[^\d+]/g, "");
  if (/^\+[1-9]\d{6,14}$/.test(d)) return d;
  if (/^[6-9]\d{9}$/.test(d)) return `+91${d}`; // Indian mobile without country code
  if (/^0[6-9]\d{9}$/.test(d)) return `+91${d.slice(1)}`;
  return null;
}
