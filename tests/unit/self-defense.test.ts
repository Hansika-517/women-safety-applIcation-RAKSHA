import { describe, expect, it } from "vitest";
import { DAY_MS, introDue, introLater, introWatched, STEPS, TECHNIQUES } from "@/lib/self-defense";
import en from "@/messages/en.json";

describe("self-defense intro sheet", () => {
  const now = Date.UTC(2026, 11, 11, 10);
  const opened = { firstOpenAt: now - 60_000 };
  it("never shows on the very first open, then shows", () => {
    expect(introDue({}, now)).toBe(false);
    expect(introDue(opened, now)).toBe(true);
  });
  it("Later asks again the following day, not before", () => {
    const s = introLater(opened, now, false);
    expect(introDue(s, now + DAY_MS - 1)).toBe(false);
    expect(introDue(s, now + DAY_MS)).toBe(true);
  });
  it("Don't show again stops it for good", () => {
    const s = introLater(opened, now, true);
    expect(introDue(s, now + 10 * DAY_MS)).toBe(false);
    expect(introLater(s, now, false).dontShow).toBe(true);
  });
  it("Watch now stops it", () => expect(introDue(introWatched({ ...opened, remindAt: 0 }), now)).toBe(false));
});

describe("self-defense cards", () => {
  it("has Palm Strike, Wrist Escape and Knee Strike, each with 2–3 steps and text", () => {
    expect(TECHNIQUES).toEqual(["palm", "wrist", "knee"]);
    const sd = en.selfDefense as unknown as Record<string, Record<string, string>>;
    for (const id of TECHNIQUES) {
      expect(STEPS[id]).toBeGreaterThanOrEqual(2); expect(STEPS[id]).toBeLessThanOrEqual(3);
      expect(sd[id].title).toBeTruthy(); expect(sd[id].alt).toBeTruthy();
      for (let s = 1; s <= STEPS[id]; s++) expect(sd[id][`s${s}`]).toBeTruthy();
    }
  });
});
