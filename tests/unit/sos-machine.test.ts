import { describe, expect, it } from "vitest";
import { sosReducer, secondsLeft, type SosState } from "@/lib/sos-machine";

const trig = (now = 0) => ({ t: "trigger" as const, key: "k1", now, countdownS: 5, source: "button" as const });

describe("SOS state machine", () => {
  it("starts a countdown and sends when it ends", () => {
    let s: SosState = sosReducer({ s: "idle" }, trig(1000));
    expect(s).toMatchObject({ s: "countdown", key: "k1", endsAt: 6000 });
    expect(secondsLeft(s, 1000)).toBe(5);
    s = sosReducer(s, { t: "tick", now: 5999 });
    expect(s.s).toBe("countdown");
    s = sosReducer(s, { t: "tick", now: 6000 });
    expect(s).toEqual({ s: "sending", key: "k1", source: "button" });
  });

  it("cancel during countdown sends nothing", () => {
    const s = sosReducer(sosReducer({ s: "idle" }, trig()), { t: "cancel" });
    expect(s).toEqual({ s: "idle" });
  });

  it("cannot cancel once sending (server owns it from there)", () => {
    const sending: SosState = { s: "sending", key: "k1", source: "button" };
    expect(sosReducer(sending, { t: "cancel" })).toBe(sending);
  });

  it("a double tap never creates a second countdown or key", () => {
    const a = sosReducer({ s: "idle" }, trig(0));
    const b = sosReducer(a, { ...trig(500), key: "k2" });
    expect(b).toBe(a);
  });

  it("failure shows NOT SENT and retry reuses the same idempotency key", () => {
    let s: SosState = sosReducer({ s: "sending", key: "k1", source: "voice" }, { t: "failed", reason: "offline" });
    expect(s).toEqual({ s: "not_sent", key: "k1", source: "voice", reason: "offline" });
    s = sosReducer(s, { t: "retry" });
    expect(s).toEqual({ s: "sending", key: "k1", source: "voice" });
    s = sosReducer(s, { t: "sent", incidentId: "i1" });
    expect(s).toEqual({ s: "active", incidentId: "i1" });
  });

  it("a stray 'sent' while idle is ignored", () => {
    expect(sosReducer({ s: "idle" }, { t: "sent", incidentId: "x" })).toEqual({ s: "idle" });
  });
});
