import { describe, expect, it } from "vitest";
import {
  activeSos, addDeviceContact, countdownFor, endJourney, endSos, eraseDevice, extendJourney, hasSafeWord, loadDevice, removeDeviceContact,
  saveDevice, setupDevice, startJourney, startSos, updateSettings, DEFAULT_SETTINGS, DEVICE_KEY, MAX_DEVICE_CONTACTS, type DeviceData,
} from "@/lib/device";

function mem() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}
const ok = (r: DeviceData | string): DeviceData => { if (typeof r === "string") throw new Error(r); return r; };

describe("device-only mode (D31)", () => {
  it("needs a name and her mobile number, with no age gate (D38)", () => {
    const d = loadDevice(mem());
    expect(setupDevice(d, "  ", "9876543210")).toBe("name");
    expect(setupDevice(d, "Asha", "12345")).toBe("phone");
    expect(ok(setupDevice(d, " Asha ", "98765 43210"))).toMatchObject({ name: "Asha", phone: "+919876543210", ready: true });
    expect(setupDevice(d, "Asha", "9876543210", "asha@")).toBe("email");
    expect(ok(setupDevice(d, "Asha", "9876543210", " Asha@Example.com "))).toMatchObject({ email: "asha@example.com" });
    expect(ok(setupDevice(d, "Asha", "9876543210", ""))).toMatchObject({ email: "" });
  });

  it("keeps copies saved before D38 set up", () => {
    const s = mem();
    s.setItem(DEVICE_KEY, JSON.stringify({ v: 1, name: "Asha", adult: true, contacts: [], sos: [] }));
    const d = loadDevice(s);
    expect(d.ready).toBe(true); expect(d.phone).toBe(""); expect("adult" in d).toBe(false);
  });

  it("normalises Indian numbers, rejects bad and duplicate ones, and caps the list", () => {
    let d = loadDevice(mem());
    expect(addDeviceContact(d, "Mum", "12345", "a")).toBe("phone");
    expect(addDeviceContact(d, "", "9876543210", "a")).toBe("name");
    d = ok(addDeviceContact(d, "Mum", "98765 43210", "a"));
    expect(d.contacts[0].phone).toBe("+919876543210");
    expect(addDeviceContact(d, "Mum again", "+91 98765 43210", "b")).toBe("duplicate");
    for (let i = 1; i < MAX_DEVICE_CONTACTS; i++) d = ok(addDeviceContact(d, `C${i}`, `+9198765432${10 + i}`, `id${i}`));
    expect(addDeviceContact(d, "One more", "+919000000000", "z")).toBe("full");
    expect(removeDeviceContact(d, "a").contacts).toHaveLength(MAX_DEVICE_CONTACTS - 1);
  });

  it("opens one SOS at a time and records when it ended", () => {
    let d = loadDevice(mem());
    d = startSos(d, new Date("2026-12-09T10:00:00Z"));
    expect(startSos(d, new Date("2026-12-09T10:01:00Z")).sos).toHaveLength(1);
    expect(activeSos(d)?.startedAt).toBe("2026-12-09T10:00:00.000Z");
    d = endSos(d, new Date("2026-12-09T10:05:00Z"));
    expect(activeSos(d)).toBeUndefined();
    expect(d.sos[0].endedAt).toBe("2026-12-09T10:05:00.000Z");
  });

  it("stores only on the device, survives a corrupted copy and can be erased", () => {
    const s = mem();
    s.setItem(DEVICE_KEY, "{not json");
    expect(loadDevice(s).contacts).toEqual([]);
    saveDevice(ok(setupDevice(loadDevice(s), "Asha", "9876543210")), s);
    expect(loadDevice(s).name).toBe("Asha");
    eraseDevice(s);
    expect(loadDevice(s).ready).toBe(false);
  });

  it("danger starts at once, other levels wait, shake always waits at least 5 s", () => {
    const s = { ...DEFAULT_SETTINGS, countdownS: 3 as const };
    expect(countdownFor("danger", s)).toBe(0);
    expect(countdownFor("caution", s)).toBe(3);
    expect(countdownFor("danger", s, "shake")).toBe(5);
    expect(countdownFor("unsafe", { ...s, countdownS: 10 }, "shake")).toBe(10);
    expect(countdownFor("unsafe", s, "safeword")).toBe(0);
  });

  it("matches the safe word only as a whole word, in any script", () => {
    expect(hasSafeWord("please call pineapple now", "Pineapple")).toBe(true);
    expect(hasSafeWord("I like pineapples", "pineapple")).toBe(false);
    expect(hasSafeWord("anything", "")).toBe(false);
    expect(hasSafeWord("ನನಗೆ ಮಾವು ಬೇಕು", "ಮಾವು")).toBe(true);
    expect(hasSafeWord("ಮಾವುಗಳು", "ಮಾವು")).toBe(false);
  });

  it("cleans settings and keeps journeys between 5 minutes and 4 hours", () => {
    let d = loadDevice(mem());
    d = updateSettings(d, { safeWord: "  Mango ", callerName: "   " });
    expect(d.settings.safeWord).toBe("mango");
    expect(d.settings.callerName).toBe(DEFAULT_SETTINGS.callerName);
    const now = new Date("2026-12-09T10:00:00Z");
    d = startJourney(d, "Hostel", 1, now);
    expect(d.journey?.dueAt).toBe("2026-12-09T10:05:00.000Z");
    expect(new Date(extendJourney(d, 15).journey!.dueAt).getTime()).toBeGreaterThanOrEqual(new Date("2026-12-09T10:20:00Z").getTime());
    expect(endJourney(d).journey).toBeNull();
    expect(startSos(d, now, "caution").sos[0].level).toBe("caution");
  });
});

describe("calling a contact by voice", () => {
  const people = [{ id: "1", name: "Meera Sharma", phone: "+919876543210" }, { id: "2", name: "Amma", phone: "+919000000001" }];
  it("finds a contact from a loose transcript", async () => {
    const { findContactInSpeech } = await import("@/lib/device");
    expect(findContactInSpeech("call Meera", people)?.id).toBe("1");
    expect(findContactInSpeech("please call mira", people)?.id).toBe("1");
    expect(findContactInSpeech("Call amma now", people)?.id).toBe("2");
    expect(findContactInSpeech("Amma ko call karo", people)?.id).toBe("2");
    expect(findContactInSpeech("meera", people)).toBeNull();
    expect(findContactInSpeech("call 112", people)).toBeNull();
  });
});
