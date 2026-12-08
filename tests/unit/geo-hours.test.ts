import { describe, expect, it } from "vitest";
import { haversineM, freshness, ageSeconds, roundCoord, formatDistance, directionsLink } from "@/lib/geo";
import { isOpenNow } from "@/lib/hours";

describe("geo", () => {
  it("haversine is about right for Bengaluru distances", () => {
    const m = haversineM({ lat: 12.9274, lng: 77.5155 }, { lat: 12.9767, lng: 77.5713 });
    expect(m).toBeGreaterThan(8000);
    expect(m).toBeLessThan(8500);
  });
  it("freshness thresholds: <60 s fresh, <5 min aging, else stale", () => {
    const now = Date.parse("2026-12-08T10:00:00Z");
    expect(freshness("2026-12-08T09:59:30Z", now)).toBe("fresh");
    expect(freshness("2026-12-08T09:57:00Z", now)).toBe("aging");
    expect(freshness("2026-12-08T09:50:00Z", now)).toBe("stale");
    expect(freshness(null, now)).toBe("unknown");
    expect(ageSeconds("2026-12-08T09:59:00Z", now)).toBe(60);
  });
  it("issue reports are rounded to 3 decimals (~100 m)", () => {
    expect(roundCoord(12.927449)).toBe(12.927);
  });
  it("formats distance", () => {
    expect(formatDistance(234)).toBe("230 m");
    expect(formatDistance(2345)).toBe("2.3 km");
    expect(directionsLink(12.9, 77.5)).toContain("destination=12.900000,77.500000");
  });
});

describe("opening hours (India time)", () => {
  // 2026-12-08 is a Tuesday. 06:30 UTC = 12:00 IST.
  const noonTue = new Date("2026-12-08T06:30:00Z");
  const lateTue = new Date("2026-12-08T18:30:00Z"); // 00:00 Wed IST
  it("handles 24/7, ranges, off and unknown", () => {
    expect(isOpenNow("24/7", noonTue)).toBe("open");
    expect(isOpenNow("Mo-Fr 09:00-18:00", noonTue)).toBe("open");
    expect(isOpenNow("Mo-Fr 13:00-18:00", noonTue)).toBe("closed");
    expect(isOpenNow("Tu off", noonTue)).toBe("closed");
    expect(isOpenNow("sometimes", noonTue)).toBe("unknown");
    expect(isOpenNow(null, noonTue)).toBe("unknown");
  });
  it("handles spans past midnight", () => {
    expect(isOpenNow("Mo-Su 22:00-06:00", lateTue)).toBe("open");
  });
});
