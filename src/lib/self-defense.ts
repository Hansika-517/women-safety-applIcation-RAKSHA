// Self-defense learning (D36): the three techniques and the first-time intro sheet's state.
// Everything is bundled in the app, so it works offline once RAKSHA has loaded.
export const TECHNIQUES = ["palm", "wrist", "knee"] as const;
export type Technique = (typeof TECHNIQUES)[number];
export const STEPS: Record<Technique, number> = { palm: 3, wrist: 3, knee: 3 };

export const INTRO_KEY = "raksha.selfDefenseIntro";
export const DAY_MS = 24 * 60 * 60 * 1000;
export type IntroState = { done?: boolean; dontShow?: boolean; remindAt?: number; firstOpenAt?: number };

/** Show the intro from the second time Home opens (never straight after setup), unless she watched it,
 *  opted out, or chose "Later" less than a day ago. */
export function introDue(s: IntroState, now: number): boolean {
  if (s.done || s.dontShow || s.firstOpenAt === undefined || now <= s.firstOpenAt) return false;
  return s.remindAt === undefined || now >= s.remindAt;
}
/** "Later" (or closing the sheet): ask again the following day, unless "Don't show again" is ticked. */
export function introLater(s: IntroState, now: number, dontShow: boolean): IntroState {
  return { ...s, dontShow: s.dontShow || dontShow, remindAt: now + DAY_MS };
}
export function introWatched(s: IntroState): IntroState {
  return { ...s, done: true };
}

export function loadIntro(): IntroState {
  try { return JSON.parse(localStorage.getItem(INTRO_KEY) || "{}") as IntroState; } catch { return {}; }
}
export function saveIntro(s: IntroState) {
  try { localStorage.setItem(INTRO_KEY, JSON.stringify(s)); } catch { /* private mode: the sheet may show again */ }
}
