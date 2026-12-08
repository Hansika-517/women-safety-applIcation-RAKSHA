import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { collectKeys } from "../../scripts/i18n-keys.mjs";

type Tree = Record<string, unknown>;
const load = (l: string) => JSON.parse(readFileSync(`src/messages/${l}.json`, "utf8")) as Tree;
const get = (o: Tree, k: string) => k.split(".").reduce<unknown>((a, p) => (a && typeof a === "object" ? (a as Tree)[p] : undefined), o);
const leaves = (o: Tree, pre = ""): [string, string][] => Object.entries(o).flatMap(([k, v]) =>
  v && typeof v === "object" ? leaves(v as Tree, `${pre}${k}.`) : [[`${pre}${k}`, String(v)] as [string, string]]);
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)[,}]/g)].map((m) => m[1]).sort();

describe("translations", () => {
  const en = load("en");
  it("every static key used in the source exists in en.json", () => {
    const { stat } = collectKeys("src") as { stat: string[] };
    const missing = stat.filter((k) => typeof get(en, k) !== "string");
    expect(missing).toEqual([]);
  });
  for (const l of ["kn", "hi"]) {
    it(`${l}.json only contains keys that exist in English, with the same placeholders`, () => {
      const tr = load(l);
      for (const [k, v] of leaves(tr)) {
        if (k.startsWith("_meta")) continue;
        const base = get(en, k);
        expect(typeof base, `${l}: ${k} not in en`).toBe("string");
        expect(placeholders(v), `${l}: ${k}`).toEqual(placeholders(base as string));
      }
    });
    it(`${l}.json is marked pending native-speaker review`, () => {
      expect((load(l)._meta as Tree).status).toBe("pending native-speaker review");
    });
  }
  it("no user-facing English text claims police or authorities were contacted", () => {
    for (const [k, v] of leaves(en)) {
      expect(/police (were|have been|has been) (notified|contacted|alerted)/i.test(v), k).toBe(false);
    }
  });
});

// Keys built from data rather than literals: enumerate them so a missing string fails here, not in production.
import { CAPABILITIES } from "@/lib/capabilities";
import { readinessChecks } from "@/lib/readiness";
import { STEPS } from "@/lib/delivery";

describe("enumerated translation keys", () => {
  const en = load("en");
  const need: string[] = [
    ...["howItWorks", "emergency", "places", "learn", "about", "home", "journey", "contacts", "more"].map((k) => `nav.${k}`),
    ...["live", "needs_key", "demo", "native", "not_built"].map((k) => `status.${k}`),
    ...["verified", "pending", "declined", "removed"].map((k) => `contacts.status.${k}`),
    ...["public_listing", "community_suggestion", "verified", "partner"].map((k) => `places.tier.${k}`),
    ...CAPABILITIES.flatMap((c) => [`how.cap.${c.id}.name`, `how.cap.${c.id}.limit`]),
    ...readinessChecks({ verified_contacts: 0, pending_contacts: 0, contacts_with_live_channel: 0, failing_channels: 0, has_pin: false, own_push: false,
      last_drill_at: null, phone_set: false, dispatcher_last_run: null, server_now: new Date().toISOString() }, { location: "prompt", online: true, push: true })
      .flatMap((c) => [`readiness.checks.${c.id}.title`, `readiness.checks.${c.id}.ok`, `readiness.checks.${c.id}.fix`]),
    ...STEPS.flatMap((s) => [`delivery.step.${s}`, `delivery.summary.${s}`]),
    ...["accepted", "delivered", "failed", "skipped", "queued"].map((s) => `delivery.channelState.${s}`),
    ...["offline", "server", "auth"].map((r) => `sos.notSentReason.${r}`),
  ];
  it("all exist in en.json", () => {
    expect(need.filter((k) => typeof get(en, k) !== "string")).toEqual([]);
  });
});
