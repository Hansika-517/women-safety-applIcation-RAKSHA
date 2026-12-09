import { describe, expect, it } from "vitest";
import {
  activeSos, addDeviceContact, endSos, eraseDevice, loadDevice, removeDeviceContact, saveDevice, setupDevice, startSos,
  DEVICE_KEY, MAX_DEVICE_CONTACTS, type DeviceData,
} from "@/lib/device";

function mem() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}
const ok = (r: DeviceData | string): DeviceData => { if (typeof r === "string") throw new Error(r); return r; };

describe("device-only mode (D31)", () => {
  it("needs a name and the 18+ confirmation", () => {
    const d = loadDevice(mem());
    expect(setupDevice(d, "  ", true)).toBe("name");
    expect(setupDevice(d, "Asha", false)).toBe("adult");
    expect(ok(setupDevice(d, " Asha ", true))).toMatchObject({ name: "Asha", adult: true });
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
    saveDevice(ok(setupDevice(loadDevice(s), "Asha", true)), s);
    expect(loadDevice(s).name).toBe("Asha");
    eraseDevice(s);
    expect(loadDevice(s).adult).toBe(false);
  });
});
