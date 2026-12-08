import { describe, expect, it } from "vitest";
import { matchIntent } from "@/lib/voice";

describe("voice intents", () => {
  it("matches fixed English commands", () => {
    expect(matchIntent("Send SOS", "en")).toEqual({ kind: "match", match: { intent: "start_sos" } });
    expect(matchIntent("call 112", "en")).toEqual({ kind: "match", match: { intent: "call_112" } });
    expect(matchIntent("stop sharing location", "en")).toEqual({ kind: "match", match: { intent: "stop_sharing" } });
    expect(matchIntent("I'm safe", "en")).toEqual({ kind: "match", match: { intent: "i_am_safe" } });
  });
  it("calls only known contacts", () => {
    expect(matchIntent("call Asha", "en", ["Asha", "Ravi"])).toEqual({ kind: "match", match: { intent: "call_contact", contact: "Asha" } });
    expect(matchIntent("call Meena", "en", ["Asha"])).toEqual({ kind: "none" });
  });
  it("does not trigger SOS from words containing 'sos'", () => {
    expect(matchIntent("sauce osso buco", "en").kind).toBe("none");
  });
  it("ambiguous input never acts", () => {
    const r = matchIntent("start journey and share location", "en");
    expect(r.kind).toBe("ambiguous");
  });
  it("Hindi and Kannada", () => {
    expect(matchIntent("मैं सुरक्षित हूँ", "hi")).toEqual({ kind: "match", match: { intent: "i_am_safe" } });
    expect(matchIntent("ಹಂಚಿಕೆ ನಿಲ್ಲಿಸಿ", "kn")).toEqual({ kind: "match", match: { intent: "stop_sharing" } });
  });
});
