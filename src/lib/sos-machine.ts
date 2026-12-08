// Client side of the SOS state machine (F1). The countdown lives only on the device: a cancelled
// countdown sends nothing and stores nothing. The server creates the incident when the countdown ends.
export type SosState =
  | { s: "idle" }
  | { s: "countdown"; key: string; endsAt: number; source: "button" | "voice" | "drill" }
  | { s: "sending"; key: string; source: "button" | "voice" | "drill" }
  | { s: "not_sent"; key: string; source: "button" | "voice" | "drill"; reason: "offline" | "server" | "auth" }
  | { s: "active"; incidentId: string };

export type SosEvent =
  | { t: "trigger"; key: string; now: number; countdownS: number; source: "button" | "voice" | "drill" }
  | { t: "cancel" }
  | { t: "tick"; now: number }
  | { t: "sent"; incidentId: string }
  | { t: "failed"; reason: "offline" | "server" | "auth" }
  | { t: "retry" }
  | { t: "reset" };

export function sosReducer(state: SosState, e: SosEvent): SosState {
  switch (e.t) {
    case "trigger":
      // A second tap during countdown/sending does nothing: one press, one incident.
      if (state.s !== "idle") return state;
      return { s: "countdown", key: e.key, endsAt: e.now + e.countdownS * 1000, source: e.source };
    case "cancel":
      return state.s === "countdown" ? { s: "idle" } : state;
    case "tick":
      if (state.s === "countdown" && e.now >= state.endsAt) return { s: "sending", key: state.key, source: state.source };
      return state;
    case "sent":
      return state.s === "sending" || state.s === "not_sent" ? { s: "active", incidentId: e.incidentId } : state;
    case "failed":
      return state.s === "sending" ? { s: "not_sent", key: state.key, source: state.source, reason: e.reason } : state;
    case "retry":
      // Retrying keeps the same idempotency key, so the server never creates a duplicate.
      return state.s === "not_sent" ? { s: "sending", key: state.key, source: state.source } : state;
    case "reset":
      return { s: "idle" };
  }
}

export function secondsLeft(state: SosState, now: number): number {
  return state.s === "countdown" ? Math.max(0, Math.ceil((state.endsAt - now) / 1000)) : 0;
}
