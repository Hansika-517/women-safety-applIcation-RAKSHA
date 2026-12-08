// Fixed-intent voice commands (F8, M4). Push-to-talk only; no free-form advice. Matching is deliberately
// strict: ambiguous input never triggers an emergency action, it shows touch buttons instead.
export type Intent = "start_sos" | "call_112" | "call_contact" | "share_location" | "stop_sharing" | "i_am_safe" | "find_help" | "start_journey";
export interface Match { intent: Intent; contact?: string }
export type MatchResult = { kind: "match"; match: Match } | { kind: "ambiguous"; candidates: Intent[] } | { kind: "none" };

const PHRASES: Record<"en" | "kn" | "hi", Record<Intent, string[]>> = {
  en: {
    start_sos: ["start sos", "send sos", "sos", "emergency alert", "help me", "send alert", "start alert"],
    call_112: ["call 112", "call one one two", "call police", "call emergency"],
    call_contact: ["call "],
    share_location: ["share my location", "share location", "send my location"],
    stop_sharing: ["stop sharing", "stop location", "stop sharing location"],
    i_am_safe: ["i am safe", "i'm safe", "im safe", "end alert", "stop alert"],
    find_help: ["find help", "help nearby", "nearest police", "nearest hospital", "find police", "find hospital"],
    start_journey: ["start journey", "start a journey", "start trip"],
  },
  kn: {
    start_sos: ["ಎಸ್ಒಎಸ್", "sos", "ತುರ್ತು ಎಚ್ಚರಿಕೆ", "ಸಹಾಯ ಮಾಡಿ", "ಎಚ್ಚರಿಕೆ ಕಳುಹಿಸಿ"],
    call_112: ["112", "ನೂರ ಹನ್ನೆರಡು", "ಪೊಲೀಸ್ ಗೆ ಕರೆ", "ಪೊಲೀಸರಿಗೆ ಕರೆ"],
    call_contact: ["ಗೆ ಕರೆ ಮಾಡಿ", "ಕರೆ ಮಾಡಿ "],
    share_location: ["ನನ್ನ ಸ್ಥಳ ಹಂಚಿಕೊಳ್ಳಿ", "ಸ್ಥಳ ಹಂಚಿಕೊಳ್ಳಿ", "ಲೊಕೇಶನ್ ಕಳುಹಿಸಿ"],
    stop_sharing: ["ಹಂಚಿಕೆ ನಿಲ್ಲಿಸಿ", "ಸ್ಥಳ ಹಂಚಿಕೆ ನಿಲ್ಲಿಸಿ"],
    i_am_safe: ["ನಾನು ಸುರಕ್ಷಿತ", "ನಾನು ಸುರಕ್ಷಿತವಾಗಿದ್ದೇನೆ", "ಎಚ್ಚರಿಕೆ ನಿಲ್ಲಿಸಿ"],
    find_help: ["ಹತ್ತಿರದ ಸಹಾಯ", "ಹತ್ತಿರದ ಪೊಲೀಸ್", "ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆ", "ಸಹಾಯ ಹುಡುಕಿ"],
    start_journey: ["ಪ್ರಯಾಣ ಆರಂಭಿಸಿ", "ಪ್ರಯಾಣ ಶುರು"],
  },
  hi: {
    start_sos: ["एसओएस", "sos", "आपातकालीन अलर्ट", "मदद करो", "अलर्ट भेजो", "बचाओ"],
    call_112: ["112", "एक सौ बारह", "पुलिस को कॉल", "पुलिस को फ़ोन"],
    call_contact: ["को कॉल करो", "को फ़ोन करो", "कॉल करो "],
    share_location: ["मेरी लोकेशन शेयर", "लोकेशन शेयर करो", "लोकेशन भेजो"],
    stop_sharing: ["शेयर करना बंद", "लोकेशन बंद करो", "शेयरिंग बंद"],
    i_am_safe: ["मैं सुरक्षित हूँ", "मैं सुरक्षित हूं", "मैं ठीक हूँ", "अलर्ट बंद करो"],
    find_help: ["नज़दीकी मदद", "पास में मदद", "नज़दीकी पुलिस", "नज़दीकी अस्पताल", "मदद ढूंढो"],
    start_journey: ["यात्रा शुरू", "सफ़र शुरू"],
  },
};

function norm(s: string): string {
  return s.toLowerCase().normalize("NFC").replace(/[.,!?।]/g, " ").replace(/\s+/g, " ").trim();
}

export function matchIntent(transcript: string, lang: "en" | "kn" | "hi", contactNames: string[] = []): MatchResult {
  const t = norm(transcript);
  if (!t) return { kind: "none" };
  const table = PHRASES[lang] ?? PHRASES.en;
  // "call <name>" first: only a known contact name counts; "call 112" is handled separately.
  const hits = new Set<Intent>();
  for (const [intent, phrases] of Object.entries(table) as [Intent, string[]][]) {
    if (intent === "call_contact") continue;
    if (phrases.some((p) => (p === "sos" || p === "112") ? new RegExp(`(^|\\s)${p}(\\s|$)`).test(t) : t.includes(norm(p)))) hits.add(intent);
  }
  const named = contactNames.find((n) => n && t.includes(norm(n)));
  if (named && table.call_contact.some((p) => t.includes(norm(p).trim())) && !hits.has("call_112")) {
    return { kind: "match", match: { intent: "call_contact", contact: named } };
  }
  // "stop sharing" contains "stop", "i am safe" may contain "stop alert": resolve the known overlaps.
  if (hits.has("stop_sharing")) hits.delete("share_location");
  if (hits.has("i_am_safe") && hits.has("start_sos")) hits.delete("start_sos");
  if (hits.size === 1) return { kind: "match", match: { intent: [...hits][0] } };
  if (hits.size > 1) return { kind: "ambiguous", candidates: [...hits] };
  return { kind: "none" };
}

export const SPEECH_LANG: Record<"en" | "kn" | "hi", string> = { en: "en-IN", kn: "kn-IN", hi: "hi-IN" };
