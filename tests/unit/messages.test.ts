import { describe, expect, it } from "vitest";
import { compose, type Job } from "../../supabase/functions/_shared/messages";

const job = (p: Partial<Job>): Job => ({
  id: "n1", kind: "sos", channel: "telegram", attempt: 0, round: 0, is_test: false, receipt_sig: "s", link: "https://raksha.example/t/abc",
  share_token_id: "st1", owner: { name: "Priya", phone: null, language: "en" },
  contact: { name: "Asha", language: "en", telegram_chat_id: 1, email: null, phone: null }, push_subscriptions: [],
  incident: { duress: false, source: "button", started_at: "2026-12-08T10:00:00Z", device_created_at: null, escalation_level: 0, has_location: true, last_fix_at: null },
  journey: null, share: null, message: null, ...p,
});

describe("alert message composition", () => {
  it("SOS: name, link, call-112 advice, a respond button, and no coordinates", () => {
    const m = compose(job({}));
    expect(m.text).toContain("Priya started an SOS alert");
    expect(m.text).toContain("call 112");
    expect(m.text).not.toMatch(/\d+\.\d{4,}/);
    expect(m.link).toBe("https://raksha.example/t/abc");
    expect(m.respondLabel).toBe("I'm responding");
    expect(m.urgent).toBe(true);
  });
  it("never claims authorities were contacted", () => {
    for (const kind of ["sos", "sos_escalation", "journey_overdue", "sos_resolved", "test"]) {
      expect(compose(job({ kind })).text).not.toMatch(/police (were|have been) (notified|contacted)/i);
    }
  });
  it("drills are prefixed TEST in the contact's language", () => {
    expect(compose(job({ is_test: true })).text.startsWith("[TEST]")).toBe(true);
    const kn = compose(job({ is_test: true, contact: { name: "A", language: "kn", telegram_chat_id: 1, email: null, phone: null } }));
    expect(kn.text.startsWith("[ಪರೀಕ್ಷೆ]")).toBe(true);
  });
  it("escalation after a duress PIN uses the duress text", () => {
    const m = compose(job({ kind: "sos_escalation", incident: { duress: true, source: "button", started_at: "", device_created_at: null, escalation_level: 1, has_location: true, last_fix_at: null } }));
    expect(m.text).toContain("duress code");
  });
  it("says when no location was available", () => {
    const m = compose(job({ incident: { duress: false, source: "button", started_at: "", device_created_at: null, escalation_level: 0, has_location: false, last_fix_at: null } }));
    expect(m.text).toContain("location was not available");
  });
  it("only a chosen quick message carries coordinates", () => {
    const m = compose(job({ kind: "message", message: { body: "Call me", include_location: true, lat: 12.9274, lng: 77.5155 } }));
    expect(m.text).toContain("Message from Priya: Call me");
    expect(m.text).toContain("mlat=12.92740");
    expect(m.urgent).toBe(false);
  });
});
