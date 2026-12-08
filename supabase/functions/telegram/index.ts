import { rpc } from "../_shared/db.ts";
// RAKSHA Telegram bot webhook. A contact links Telegram by opening t.me/<bot>?start=<invite token>
// after accepting the invitation on the web. The "I'm responding" inline button acknowledges an alert.
// Requests are accepted only with Telegram's secret-token header.

const token = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";

const TXT = {
  en: {
    linked: "RAKSHA: you are now connected. You will receive alerts from {name} here, including TEST alerts. Nobody else is contacted by RAKSHA.",
    not_accepted: "RAKSHA: please open the invitation link and accept it first, then press Start again.",
    invalid: "RAKSHA: this invitation link is not valid or has expired. Ask her to send a new one.",
    hello: "This is the RAKSHA alert bot. It only sends alerts from people who invited you.",
    ack_ok: "Thank you. She can now see that you are responding.",
    ack_closed: "This alert is no longer active.",
  },
  kn: {
    linked: "RAKSHA: ನೀವು ಈಗ ಸಂಪರ್ಕಗೊಂಡಿದ್ದೀರಿ. {name} ಅವರಿಂದ ಎಚ್ಚರಿಕೆಗಳು (ಪರೀಕ್ಷಾ ಎಚ್ಚರಿಕೆಗಳೂ ಸೇರಿ) ಇಲ್ಲಿ ಬರುತ್ತವೆ.",
    not_accepted: "RAKSHA: ದಯವಿಟ್ಟು ಮೊದಲು ಆಹ್ವಾನ ಲಿಂಕ್ ತೆರೆದು ಒಪ್ಪಿಕೊಳ್ಳಿ, ನಂತರ ಮತ್ತೆ Start ಒತ್ತಿ.",
    invalid: "RAKSHA: ಈ ಆಹ್ವಾನ ಲಿಂಕ್ ಮಾನ್ಯವಲ್ಲ ಅಥವಾ ಅವಧಿ ಮುಗಿದಿದೆ.",
    hello: "ಇದು RAKSHA ಎಚ್ಚರಿಕೆ ಬಾಟ್.",
    ack_ok: "ಧನ್ಯವಾದಗಳು. ನೀವು ಪ್ರತಿಕ್ರಿಯಿಸುತ್ತಿದ್ದೀರಿ ಎಂದು ಅವರಿಗೆ ಈಗ ಕಾಣುತ್ತದೆ.",
    ack_closed: "ಈ ಎಚ್ಚರಿಕೆ ಈಗ ಸಕ್ರಿಯವಾಗಿಲ್ಲ.",
  },
  hi: {
    linked: "RAKSHA: अब आप जुड़ गए हैं। {name} के अलर्ट (परीक्षण अलर्ट सहित) यहाँ आएँगे।",
    not_accepted: "RAKSHA: कृपया पहले निमंत्रण लिंक खोलकर स्वीकार करें, फिर दोबारा Start दबाएँ।",
    invalid: "RAKSHA: यह निमंत्रण लिंक मान्य नहीं है या समाप्त हो गया है।",
    hello: "यह RAKSHA अलर्ट बॉट है।",
    ack_ok: "धन्यवाद। अब वह देख सकती हैं कि आप जवाब दे रहे हैं।",
    ack_closed: "यह अलर्ट अब सक्रिय नहीं है।",
  },
} as const;
type L = keyof typeof TXT;

async function tg(method: string, body: unknown) {
  await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  }).catch(() => undefined);
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET");
  if (!secret || req.headers.get("x-telegram-bot-api-secret-token") !== secret) return new Response("forbidden", { status: 403 });
  const update = await req.json().catch(() => null);
  if (!update) return new Response("ok");

  const msg = update.message;
  if (msg?.text && msg.chat?.id) {
    const m = /^\/start\s+([A-Za-z0-9_-]{20,})$/.exec(msg.text.trim());
    if (!m) {
      await tg("sendMessage", { chat_id: msg.chat.id, text: TXT.en.hello });
      return new Response("ok");
    }
    const { data } = await rpc("telegram_link", { p_token: m[1], p_chat_id: msg.chat.id });
    const lang = ((data?.language as L) in TXT ? data.language : "en") as L;
    const text = data?.ok ? TXT[lang].linked.replace("{name}", data.owner_name ?? "")
      : data?.reason === "not_accepted" ? TXT[lang].not_accepted : TXT[lang].invalid;
    await tg("sendMessage", { chat_id: msg.chat.id, text });
    return new Response("ok");
  }

  const cb = update.callback_query;
  if (cb?.data?.startsWith("ack:") && cb.message?.chat?.id) {
    const { data } = await rpc("telegram_ack", { p_share_token_id: cb.data.slice(4), p_chat_id: cb.message.chat.id });
    await tg("answerCallbackQuery", { callback_query_id: cb.id, text: data?.ok ? TXT.en.ack_ok : TXT.en.ack_closed, show_alert: true });
  }
  return new Response("ok");
});
