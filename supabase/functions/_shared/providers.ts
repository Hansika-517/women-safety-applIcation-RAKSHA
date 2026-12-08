// NotificationProvider adapters. Each returns "accepted" only when the provider accepted the message.
// None of them can report that a human read a message; only "I'm responding" does that.
import { sendWebPush } from "./webpush.ts";
import { compose, type Job } from "./messages.ts";

export type SendResult =
  | { result: "accepted"; provider: string; ref?: string }
  | { result: "failed"; provider: string; error: string; retryable: boolean; deadSubscription?: string }
  | { result: "skipped"; provider: string; error: string };

export interface NotificationProvider {
  name: string;
  configured(): boolean;
  send(job: Job): Promise<SendResult>;
}

const env = (k: string) => Deno.env.get(k) ?? "";

export const telegram: NotificationProvider = {
  name: "telegram",
  configured: () => env("TELEGRAM_BOT_TOKEN") !== "",
  async send(job) {
    const chat = job.contact?.telegram_chat_id;
    if (!chat) return { result: "skipped", provider: "telegram", error: "no_chat" };
    const m = compose(job);
    const buttons: unknown[][] = [];
    // Telegram URL buttons need https; on localhost the link is in the text instead.
    if (m.link?.startsWith("https://")) buttons.push([{ text: m.linkLabel, url: m.link }]);
    if (m.respondLabel) buttons.push([{ text: m.respondLabel, callback_data: `ack:${job.share_token_id}` }]);
    const text = m.link && !m.link.startsWith("https://") ? `${m.text}\n${m.link}` : m.text;
    try {
      const res = await fetch(`https://api.telegram.org/bot${env("TELEGRAM_BOT_TOKEN")}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true,
          reply_markup: buttons.length ? { inline_keyboard: buttons } : undefined }),
        signal: AbortSignal.timeout(8000),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.ok) return { result: "accepted", provider: "telegram", ref: String(body.result?.message_id ?? "") };
      // 403: the contact blocked the bot or never pressed Start.
      return { result: "failed", provider: "telegram", error: `http_${res.status}`, retryable: res.status === 429 || res.status >= 500 };
    } catch (e) {
      return { result: "failed", provider: "telegram", error: `network:${(e as Error).name}`, retryable: true };
    }
  },
};

export const push: NotificationProvider = {
  name: "webpush",
  configured: () => env("VAPID_PUBLIC_KEY") !== "" && env("VAPID_PRIVATE_KEY") !== "",
  async send(job) {
    const vapid = { publicKey: env("VAPID_PUBLIC_KEY"), privateKey: env("VAPID_PRIVATE_KEY"),
      subject: env("VAPID_SUBJECT") || "mailto:raksha@example.invalid" };
    const subs = job.push_subscriptions ?? [];
    if (subs.length === 0) return { result: "skipped", provider: "webpush", error: "no_subscription" };
    const m = compose(job);
    const payload = JSON.stringify({
      title: m.title, body: m.text, url: m.link ?? "/", urgent: m.urgent, kind: job.kind, tag: `raksha-${job.kind}`,
      nid: job.id, sig: job.receipt_sig,
      receipt: { url: `${env("PUBLIC_SUPABASE_URL") || env("SUPABASE_URL")}/rest/v1/rpc/push_receipt`, apikey: env("PUBLIC_ANON_KEY") },
    });
    let lastErr = "";
    let dead: string | undefined;
    for (const s of subs) {
      try {
        const { status } = await sendWebPush(s, payload, vapid, { ttl: m.urgent ? 3600 : 86400, urgency: m.urgent ? "high" : "normal" });
        if (status >= 200 && status < 300) return { result: "accepted", provider: "webpush" };
        lastErr = `http_${status}`;
        if (status === 404 || status === 410) dead = s.id;
      } catch (e) {
        lastErr = `network:${(e as Error).name}`;
      }
    }
    const retryable = !dead && (lastErr.startsWith("network") || lastErr === "http_429" || lastErr.startsWith("http_5"));
    return { result: "failed", provider: "webpush", error: lastErr, retryable, deadSubscription: dead };
  },
};

// Email via the Resend HTTP API. Needs key and, usually, a verified sending domain.
export const email: NotificationProvider = {
  name: "email",
  configured: () => env("RESEND_API_KEY") !== "" && env("EMAIL_FROM") !== "",
  async send(job) {
    const to = job.contact?.email;
    if (!to) return { result: "skipped", provider: "email", error: "no_email" };
    const m = compose(job);
    const html = `<p>${escapeHtml(m.text)}</p>${m.link ? `<p><a href="${m.link}">${escapeHtml(m.linkLabel)}</a></p>` : ""}`;
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: env("EMAIL_FROM"), to, subject: m.title, text: m.link ? `${m.text}\n${m.link}` : m.text, html }),
        signal: AbortSignal.timeout(8000),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) return { result: "accepted", provider: "email", ref: body.id };
      return { result: "failed", provider: "email", error: `http_${res.status}`, retryable: res.status === 429 || res.status >= 500 };
    } catch (e) {
      return { result: "failed", provider: "email", error: `network:${(e as Error).name}`, retryable: true };
    }
  },
};

// Automated SMS is not built: in India it requires DLT registration of the sender and templates.
export const smsGateway: NotificationProvider = {
  name: "sms_gateway",
  configured: () => false,
  send: () => Promise.resolve({ result: "skipped", provider: "sms_gateway", error: "not_built_dlt_required" }),
};

// MockProvider: development and demo only. Refuses to run when RAKSHA_ENV=production.
export const mock: NotificationProvider = {
  name: "mock",
  configured: () => env("RAKSHA_ENV") !== "production" && env("RAKSHA_DEMO_MODE") === "true",
  send: (job) => {
    const m = compose(job);
    console.log(`[DEMO mock] ${job.kind} -> contact ${job.contact?.name ? "(set)" : "(owner)"}: ${m.text.length} chars`);
    return Promise.resolve({ result: "accepted", provider: "mock", ref: "DEMO" });
  },
};

export const providers: Record<string, NotificationProvider> = {
  push, telegram, email, sms_gateway: smsGateway, mock,
};

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
