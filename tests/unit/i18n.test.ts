import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
// @ts-expect-error plain ESM helper script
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
