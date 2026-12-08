// RAKSHA alert texts in each contact's language. Messages carry the minimum data: her name, what
// happened and an expiring link. Coordinates are never included except in a predefined message (M6c)
// where she chose "include my location" and previewed exactly what is sent.
// Kannada and Hindi are pending native-speaker review.

export type Lang = "en" | "kn" | "hi";

export interface Job {
  id: string;
  kind: string;
  channel: string;
  attempt: number;
  round: number;
  is_test: boolean;
  receipt_sig: string;
  link: string | null;
  share_token_id: string | null;
  owner: { name: string; phone: string | null; language: Lang } | null;
  contact: { name: string; language: Lang; telegram_chat_id: number | null; email: string | null; phone: string | null } | null;
  push_subscriptions: { id: string; endpoint: string; p256dh: string; auth: string }[];
  incident: { duress: boolean; source: string; started_at: string; device_created_at: string | null; escalation_level: number; has_location: boolean; last_fix_at: string | null } | null;
  journey: { destination: string | null; due_at: string } | null;
  share: { expires_at: string | null; battery_pct: number | null } | null;
  message: { body: string; include_location: boolean; lat: number | null; lng: number | null } | null;
}

type Dict = Record<string, string>;
const T: Record<Lang, Dict> = {
  en: {
    test: "TEST",
    sos: "{name} started an SOS alert in RAKSHA.",
    sos_escalation: "Still no response: {name}'s SOS alert is active. Please open the link now.",
    duress: "{name} entered her duress code. Treat this as a real emergency: the alert is still active.",
    sos_resolved: "{name} marked herself safe. The alert has ended.",
    sos_cancelled: "{name} cancelled the alert as a false alarm.",
    journey_overdue: "{name} did not check in from her journey{dest}. Her last known location is on the link.",
    journey_prompt: "You have not checked in. Open RAKSHA to check in or extend, or your contacts will be alerted.",
    share_started: "{name} is sharing her live location with you{until}.",
    share_stopped: "{name} stopped sharing her location.",
    test_msg: "This is a TEST alert from {name} in RAKSHA. No action is needed.",
    message: "Message from {name}: {body}",
    battery_low: "{name}'s phone battery is at {pct}%. Her location may stop updating.",
    open: "Open live location",
    responding: "I'm responding",
    call112: "If you think she is in danger, call 112.",
    location: "Location shared by her",
    no_location: "Her location was not available when this was sent.",
  },
  kn: {
    test: "ಪರೀಕ್ಷೆ",
    sos: "{name} RAKSHA ಯಲ್ಲಿ SOS ಎಚ್ಚರಿಕೆ ಆರಂಭಿಸಿದ್ದಾರೆ.",
    sos_escalation: "ಇನ್ನೂ ಪ್ರತಿಕ್ರಿಯೆ ಇಲ್ಲ: {name} ಅವರ SOS ಸಕ್ರಿಯವಾಗಿದೆ. ದಯವಿಟ್ಟು ಈಗಲೇ ಲಿಂಕ್ ತೆರೆಯಿರಿ.",
    duress: "{name} ಒತ್ತಡದ ಕೋಡ್ ನಮೂದಿಸಿದ್ದಾರೆ. ಇದನ್ನು ನಿಜವಾದ ತುರ್ತು ಪರಿಸ್ಥಿತಿ ಎಂದು ಪರಿಗಣಿಸಿ: ಎಚ್ಚರಿಕೆ ಇನ್ನೂ ಸಕ್ರಿಯವಾಗಿದೆ.",
    sos_resolved: "{name} ತಾವು ಸುರಕ್ಷಿತ ಎಂದು ಗುರುತಿಸಿದ್ದಾರೆ. ಎಚ್ಚರಿಕೆ ಮುಗಿದಿದೆ.",
    sos_cancelled: "{name} ಎಚ್ಚರಿಕೆಯನ್ನು ತಪ್ಪು ಎಚ್ಚರಿಕೆ ಎಂದು ರದ್ದುಗೊಳಿಸಿದ್ದಾರೆ.",
    journey_overdue: "{name} ತಮ್ಮ ಪ್ರಯಾಣದಿಂದ{dest} ಚೆಕ್-ಇನ್ ಮಾಡಿಲ್ಲ. ಕೊನೆಯ ತಿಳಿದ ಸ್ಥಳ ಲಿಂಕ್‌ನಲ್ಲಿದೆ.",
    journey_prompt: "ನೀವು ಚೆಕ್-ಇನ್ ಮಾಡಿಲ್ಲ. RAKSHA ತೆರೆದು ಚೆಕ್-ಇನ್ ಮಾಡಿ ಅಥವಾ ಸಮಯ ವಿಸ್ತರಿಸಿ, ಇಲ್ಲದಿದ್ದರೆ ನಿಮ್ಮ ಸಂಪರ್ಕಗಳಿಗೆ ಎಚ್ಚರಿಕೆ ಹೋಗುತ್ತದೆ.",
    share_started: "{name} ತಮ್ಮ ಲೈವ್ ಸ್ಥಳವನ್ನು ನಿಮ್ಮೊಂದಿಗೆ ಹಂಚಿಕೊಳ್ಳುತ್ತಿದ್ದಾರೆ{until}.",
    share_stopped: "{name} ಸ್ಥಳ ಹಂಚಿಕೆಯನ್ನು ನಿಲ್ಲಿಸಿದ್ದಾರೆ.",
    test_msg: "ಇದು RAKSHA ಯಲ್ಲಿ {name} ಅವರಿಂದ ಪರೀಕ್ಷಾ ಎಚ್ಚರಿಕೆ. ಯಾವುದೇ ಕ್ರಮ ಅಗತ್ಯವಿಲ್ಲ.",
    message: "{name} ಅವರಿಂದ ಸಂದೇಶ: {body}",
    battery_low: "{name} ಅವರ ಫೋನ್ ಬ್ಯಾಟರಿ {pct}% ಇದೆ. ಸ್ಥಳ ನವೀಕರಣ ನಿಲ್ಲಬಹುದು.",
    open: "ಲೈವ್ ಸ್ಥಳ ತೆರೆಯಿರಿ",
    responding: "ನಾನು ಪ್ರತಿಕ್ರಿಯಿಸುತ್ತಿದ್ದೇನೆ",
    call112: "ಅವರು ಅಪಾಯದಲ್ಲಿದ್ದಾರೆ ಎಂದು ಅನಿಸಿದರೆ 112 ಗೆ ಕರೆ ಮಾಡಿ.",
    location: "ಅವರು ಹಂಚಿಕೊಂಡ ಸ್ಥಳ",
    no_location: "ಇದನ್ನು ಕಳುಹಿಸಿದಾಗ ಅವರ ಸ್ಥಳ ಲಭ್ಯವಿರಲಿಲ್ಲ.",
  },
  hi: {
    test: "परीक्षण",
    sos: "{name} ने RAKSHA में SOS अलर्ट शुरू किया है।",
    sos_escalation: "अब तक कोई जवाब नहीं: {name} का SOS अलर्ट सक्रिय है। कृपया अभी लिंक खोलें।",
    duress: "{name} ने दबाव वाला कोड डाला है। इसे असली आपातकाल मानें: अलर्ट अभी भी सक्रिय है।",
    sos_resolved: "{name} ने खुद को सुरक्षित बताया है। अलर्ट समाप्त हो गया है।",
    sos_cancelled: "{name} ने अलर्ट को गलत अलार्म बताकर रद्द कर दिया है।",
    journey_overdue: "{name} ने अपनी यात्रा{dest} से चेक-इन नहीं किया। उनकी आख़िरी ज्ञात लोकेशन लिंक पर है।",
    journey_prompt: "आपने चेक-इन नहीं किया है। RAKSHA खोलकर चेक-इन करें या समय बढ़ाएँ, वरना आपके संपर्कों को अलर्ट भेजा जाएगा।",
    share_started: "{name} अपनी लाइव लोकेशन आपके साथ साझा कर रही हैं{until}।",
    share_stopped: "{name} ने लोकेशन साझा करना बंद कर दिया है।",
    test_msg: "यह RAKSHA में {name} की ओर से एक परीक्षण अलर्ट है। कोई कार्रवाई ज़रूरी नहीं है।",
    message: "{name} का संदेश: {body}",
    battery_low: "{name} के फ़ोन की बैटरी {pct}% है। उनकी लोकेशन अपडेट होना बंद हो सकता है।",
    open: "लाइव लोकेशन खोलें",
    responding: "मैं जवाब दे रहा/रही हूँ",
    call112: "अगर आपको लगता है कि वह ख़तरे में हैं, तो 112 पर कॉल करें।",
    location: "उनके द्वारा साझा की गई लोकेशन",
    no_location: "यह भेजते समय उनकी लोकेशन उपलब्ध नहीं थी।",
  },
};

function fill(s: string, v: Record<string, string>): string {
  return s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");
}

export interface Composed {
  title: string;
  text: string;
  link: string | null;
  linkLabel: string;
  respondLabel: string | null;
  urgent: boolean;
}

export function compose(job: Job): Composed {
  const lang: Lang = (job.contact?.language ?? job.owner?.language ?? "en") as Lang;
  const d = T[lang] ?? T.en;
  const name = job.owner?.name?.trim() || "RAKSHA user";
  const vars: Record<string, string> = { name };
  let key = job.kind;
  if (job.kind === "test") key = "test_msg";
  if (job.kind === "sos_escalation" && job.incident?.duress) key = "duress";
  if (job.journey?.destination) vars.dest = ` (${job.journey.destination})`;
  if (job.share?.expires_at) {
    const until = new Date(job.share.expires_at).toLocaleTimeString(lang === "en" ? "en-IN" : `${lang}-IN`, {
      hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata",
    });
    vars.until = lang === "en" ? ` until ${until}` : ` (${until})`;
  }
  if (job.kind === "message" && job.message) vars.body = job.message.body;
  if (job.kind === "battery_low") vars.pct = String(job.share?.battery_pct ?? "");
  let text = fill(d[key] ?? d.sos, vars);
  const urgent = ["sos", "sos_escalation", "journey_overdue"].includes(job.kind);
  if (urgent) {
    if (job.incident && !job.incident.has_location) text += " " + d.no_location;
    text += " " + d.call112;
  }
  if (job.kind === "message" && job.message?.include_location && job.message.lat != null && job.message.lng != null) {
    text += `\n${d.location}: https://www.openstreetmap.org/?mlat=${job.message.lat.toFixed(5)}&mlon=${job.message.lng.toFixed(5)}#map=17/${job.message.lat.toFixed(5)}/${job.message.lng.toFixed(5)}`;
  }
  const isTest = job.is_test || job.kind === "test";
  const prefix = isTest ? `[${d.test}] ` : "";
  return {
    title: `${prefix}RAKSHA`,
    text: prefix + text,
    link: job.kind === "share_stopped" || job.kind === "test" ? null : job.link,
    linkLabel: d.open,
    respondLabel: ["sos", "sos_escalation", "journey_overdue"].includes(job.kind) && job.share_token_id ? d.responding : null,
    urgent,
  };
}
