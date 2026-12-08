import { rpc } from "../_shared/db.ts";
// RAKSHA dispatcher. Claims due notifications (FOR UPDATE SKIP LOCKED in Postgres), sends them through
// the configured provider and reports the outcome. Called by pg_cron every 15 s and poked by clients
// right after an SOS so the first alert does not wait for the next tick. Idempotent and safe to run
// concurrently: a claimed row is locked for 60 s and every attempt has a unique (notification, attempt_no).
import { providers } from "../_shared/providers.ts";
import type { Job } from "../_shared/messages.ts";


const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

let lastPoke = 0;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const fromCron = req.headers.get("x-dispatch-secret") === Deno.env.get("DISPATCH_SECRET") && Deno.env.get("DISPATCH_SECRET");
  // Anyone may poke the dispatcher (it only sends what is already due), but client pokes are throttled per worker.
  if (!fromCron) {
    const now = Date.now();
    if (now - lastPoke < 1000) return json({ ok: true, throttled: true });
    lastPoke = now;
  } else {
    await rpc("dispatch_tick");
  }

  let total = 0;
  const summary: Record<string, number> = {};
  for (let round = 0; round < 4; round++) {
    const { data, error } = await rpc("dispatch_claim", { p_limit: 25 });
    if (error) return json({ ok: false, error }, 500);
    const jobs = (data ?? []) as Job[];
    if (jobs.length === 0) break;
    await Promise.all(jobs.map(async (job) => {
      const p = providers[job.channel];
      let r;
      if (!p) r = { result: "skipped" as const, provider: job.channel, error: "unknown_channel" };
      else if (!p.configured()) r = { result: "skipped" as const, provider: p.name, error: "provider_not_configured" };
      else r = await p.send(job);
      summary[`${job.channel}:${r.result}`] = (summary[`${job.channel}:${r.result}`] ?? 0) + 1;
      await rpc("dispatch_report", {
        p_notification: job.id, p_attempt: job.attempt, p_result: r.result, p_provider: r.provider,
        p_provider_ref: "ref" in r ? r.ref ?? null : null,
        p_error: "error" in r ? r.error : null,
        p_retryable: "retryable" in r ? r.retryable : false,
        p_dead_subscription: "deadSubscription" in r ? r.deadSubscription ?? null : null,
      });
    }));
    total += jobs.length;
  }
  return json({ ok: true, processed: total, summary });
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
