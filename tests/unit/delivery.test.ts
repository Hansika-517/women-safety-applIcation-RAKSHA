import { describe, expect, it } from "vitest";
import { channelStep, contactStep, anyAcknowledged, channelReportsDelivery, type Delivery, type ContactDelivery } from "@/lib/delivery";

const d = (p: Partial<Delivery>): Delivery => ({ channel: "push", kind: "sos", round: 0, status: "queued", attempts: 0,
  accepted_at: null, delivered_at: null, failed_at: null, last_error: null, ...p });
const c = (p: Partial<ContactDelivery>): ContactDelivery => ({ contact_id: "c", name: "A", priority: 1, tier: "immediate",
  opened_at: null, acknowledged_at: null, deliveries: [], no_live_channel: false, ...p });

describe("delivery evidence", () => {
  it("'delivered' needs a delivery timestamp", () => {
    expect(channelStep(d({ status: "delivered", delivered_at: "2026-12-08T10:00:00Z" }))).toBe("delivered");
    expect(channelStep(d({ status: "delivered", delivered_at: null }))).toBe("accepted");
  });
  it("Telegram can never claim delivery", () => {
    expect(channelReportsDelivery("telegram")).toBe(false);
    expect(channelReportsDelivery("push")).toBe(true);
  });
  it("retry and sending are still queued, not sent", () => {
    expect(channelStep(d({ status: "retry" }))).toBe("queued");
    expect(channelStep(d({ status: "sending" }))).toBe("queued");
  });
  it("opened is not acknowledged (link previews open links too)", () => {
    const x = c({ opened_at: "t", deliveries: [d({ status: "accepted" })] });
    expect(contactStep(x)).toBe("opened");
    expect(anyAcknowledged([x])).toBe(false);
  });
  it("only an explicit response counts as seen", () => {
    expect(anyAcknowledged([c({ acknowledged_at: "t" })])).toBe(true);
    expect(contactStep(c({ acknowledged_at: "t" }))).toBe("acknowledged");
  });
  it("best channel wins; all failed is failed; nothing is none", () => {
    expect(contactStep(c({ deliveries: [d({ status: "failed" }), d({ channel: "telegram", status: "accepted" })] }))).toBe("accepted");
    expect(contactStep(c({ deliveries: [d({ status: "failed" }), d({ status: "skipped" })] }))).toBe("failed");
    expect(contactStep(c({}))).toBe("none");
  });
});
