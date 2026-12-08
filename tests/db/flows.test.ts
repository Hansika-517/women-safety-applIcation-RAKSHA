// End-to-end database tests: RLS, permissions per role, and the server-side state machines
// (SOS, duress, escalation, journey dead-man switch, sharing, tokens). Run against local Supabase.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anon, as, cleanup, dbAvailable, linkToken, makeUser, rpc, service, su, user, verifiedContact } from "./helpers";

const up = await dbAvailable();
const d = up ? describe : describe.skip;
if (!up) console.warn("DB tests skipped: local Supabase is not running (npx supabase start)");

let demoBefore = "false";
beforeAll(async () => {
  if (!up) return;
  demoBefore = (await su<{ value: string }>("select value from public.app_config where key = 'demo_mode'"))[0].value;
  await su("update public.app_config set value = 'true' where key = 'demo_mode'"); // simulated channel for tests
});
afterAll(async () => {
  if (!up) return;
  await cleanup();
  await su("update public.app_config set value = $1 where key = 'demo_mode'", [demoBefore]);
});

const sos = (uid: string, key = crypto.randomUUID(), extra: Record<string, unknown> = {}) =>
  rpc(user(uid), "incident_create", { p_client_key: key, p_lat: 12.9274, p_lng: 77.5155, p_accuracy: 20, p_fix_at: new Date().toISOString(), ...extra });

async function tokenFor(sessionId: string, contactId: string) {
  const [r] = await su<{ id: string }>("select id from public.share_tokens where session_id = $1 and contact_id = $2", [sessionId, contactId]);
  return linkToken(r.id);
}

d("row-level security", () => {
  it("anon cannot read any personal table", async () => {
    for (const t of ["profiles", "trusted_contacts", "incidents", "location_points", "share_sessions", "share_tokens", "notifications", "emergency_cards", "journeys", "push_subscriptions", "audit_log"]) {
      const rows = await as(anon, `select * from public.${t} limit 1`).catch((e) => e);
      expect(Array.isArray(rows) ? rows.length : "denied", t).toSatisfy((v: unknown) => v === 0 || v === "denied");
    }
  });

  it("a user cannot see another user's contacts, incidents or location", async () => {
    const a = await makeUser("Priya"), b = await makeUser("Meera");
    const c = await verifiedContact(a, "Asha");
    const r = await sos(a);
    expect(r.created).toBe(true);
    expect(await as(user(b), "select * from public.trusted_contacts where id = $1", [c.id])).toHaveLength(0);
    expect(await as(user(b), "select * from public.location_points where session_id = $1", [r.share_session_id])).toHaveLength(0);
    expect(await rpc(user(b), "incident_view", { p_incident: r.incident_id })).toBeNull();
    await expect(rpc(user(b), "incident_end", { p_incident: r.incident_id, p_pin: null })).rejects.toThrow(/RAKSHA_NOT_FOUND/);
  });

  it("incidents are read through RPCs only, never the table directly", async () => {
    const a = await makeUser("Kavya");
    await verifiedContact(a, "Ravi");
    await sos(a);
    expect(await as(user(a), "select * from public.incidents")).toHaveLength(0);
    expect(await rpc(user(a), "incident_current")).not.toBeNull();
  });

  it("service-only functions are not callable by users or anon", async () => {
    const a = await makeUser("Divya");
    for (const who of [anon, user(a)]) {
      await expect(rpc(who, "dispatch_claim", { p_limit: 1 })).rejects.toThrow(/permission denied/);
      await expect(rpc(who, "dispatch_tick")).rejects.toThrow(/permission denied/);
    }
  });

  it("emergency card is encrypted at rest", async () => {
    const a = await makeUser("Lata");
    await rpc(user(a), "card_save", { p_blood: "O+", p_allergies: "penicillin", p_conditions: "", p_medicines: "", p_notes: "", p_share: true });
    const [raw] = await su<{ allergies_enc: Buffer }>("select allergies_enc from public.emergency_cards where user_id = $1", [a]);
    expect(raw.allergies_enc.toString("latin1")).not.toContain("penicillin");
    expect((await rpc(user(a), "card_get")).allergies).toBe("penicillin");
  });
});

d("contacts and invitations", () => {
  it("contacts receive nothing until they accept", async () => {
    const a = await makeUser("Anu");
    const r = await rpc(user(a), "contact_create", { p_name: "Pending", p_relationship: "", p_language: "en", p_priority: 1, p_tier: "immediate", p_phone: "", p_email: "" });
    const inc = await sos(a);
    expect(inc.queued).toBe(0);
    const v = await rpc(user(a), "incident_view", { p_incident: inc.incident_id });
    expect(v.contacts.map((x: { contact_id: string }) => x.contact_id)).not.toContain(r.contact_id);
  });

  it("an invitation link works for anon, and a wrong token reveals nothing", async () => {
    const a = await makeUser("Sita");
    const r = await rpc(user(a), "contact_create", { p_name: "Bhavna", p_relationship: "", p_language: "kn", p_priority: 1, p_tier: "immediate", p_phone: "", p_email: "" });
    const g = await rpc(anon, "invite_get", { p_token: r.invite_token });
    expect(g).toMatchObject({ valid: true, owner_name: "Sita", contact_name: "Bhavna", language: "kn" });
    expect(await rpc(anon, "invite_get", { p_token: "x".repeat(43) })).toEqual({ valid: false });
    // A new invitation link replaces the old one.
    await rpc(user(a), "contact_reinvite", { p_contact: r.contact_id });
    expect((await rpc(anon, "invite_get", { p_token: r.invite_token })).valid).toBe(false);
  });

  it("at most 5 contacts", async () => {
    const a = await makeUser("Max");
    for (let i = 0; i < 5; i++) await rpc(user(a), "contact_create", { p_name: `C${i}`, p_relationship: "", p_language: "en", p_priority: i + 1, p_tier: "immediate", p_phone: "", p_email: "" });
    await expect(rpc(user(a), "contact_create", { p_name: "C6", p_relationship: "", p_language: "en", p_priority: 6, p_tier: "immediate", p_phone: "", p_email: "" })).rejects.toThrow();
  });
});

d("SOS", () => {
  it("a double tap or retry with the same key creates exactly one incident", async () => {
    const a = await makeUser("Rekha");
    await verifiedContact(a, "Asha");
    const key = crypto.randomUUID();
    const [r1, r2] = await Promise.all([sos(a, key), sos(a, key)]);
    expect(r1.incident_id).toBe(r2.incident_id);
    expect([r1.created, r2.created].filter(Boolean)).toHaveLength(1);
    const again = await sos(a, crypto.randomUUID()); // a different key while one is open returns the open one
    expect(again).toMatchObject({ incident_id: r1.incident_id, created: false });
    const [{ n }] = await su<{ n: number }>("select count(*)::int n from public.incidents where user_id = $1", [a]);
    expect(n).toBe(1);
  });

  it("queues one notification per live channel and never duplicates on re-queue", async () => {
    const a = await makeUser("Nisha");
    await verifiedContact(a, "Asha");
    const r = await sos(a);
    expect(r.queued).toBe(1);
    await su("select private.queue_incident($1, 'sos', 0, 'immediate')", [r.incident_id]);
    const [{ n }] = await su<{ n: number }>("select count(*)::int n from public.notifications where incident_id = $1 and kind = 'sos'", [r.incident_id]);
    expect(n).toBe(1);
  });

  it("the tracking link works for the contact and stops working after revoke", async () => {
    const a = await makeUser("Gita");
    const c = await verifiedContact(a, "Asha");
    const r = await sos(a);
    const tok = await tokenFor(r.share_session_id, c.id);
    const t = await rpc(anon, "track_get", { p_token: tok });
    expect(t).toMatchObject({ valid: true, purpose: "sos", owner_name: "Gita", live: true });
    expect(t.incident.status).toBe("active");
    const [{ id }] = await su<{ id: string }>("select id from public.share_tokens where session_id = $1 and contact_id = $2", [r.share_session_id, c.id]);
    await rpc(user(a), "revoke_viewer", { p_token_id: id });
    expect((await rpc(anon, "track_get", { p_token: tok })).valid).toBe(false);
  });

  it("expired tokens are invalid", async () => {
    const a = await makeUser("Usha");
    const c = await verifiedContact(a, "Asha");
    const r = await sos(a);
    const tok = await tokenFor(r.share_session_id, c.id);
    await su("update public.share_tokens set expires_at = now() - interval '1 second' where session_id = $1", [r.share_session_id]);
    expect((await rpc(anon, "track_get", { p_token: tok })).valid).toBe(false);
  });

  it("'I've seen this' acknowledges the alert for the owner", async () => {
    const a = await makeUser("Hema");
    const c = await verifiedContact(a, "Asha");
    const r = await sos(a);
    const tok = await tokenFor(r.share_session_id, c.id);
    await rpc(anon, "track_opened", { p_token: tok });
    let v = await rpc(user(a), "incident_view", { p_incident: r.incident_id });
    expect(v.contacts[0].opened_at).not.toBeNull();
    expect(v.contacts[0].acknowledged_at).toBeNull(); // opening is not acknowledging
    await rpc(anon, "track_ack", { p_token: tok });
    v = await rpc(user(a), "incident_view", { p_incident: r.incident_id });
    expect(v.status).toBe("acknowledged");
    expect(v.contacts[0].acknowledged_at).not.toBeNull();
  });

  it("ending needs the right PIN; wrong PINs lock", async () => {
    const a = await makeUser("Pooja");
    await verifiedContact(a, "Asha");
    await rpc(user(a), "pin_set", { p_new_pin: "4821" });
    const r = await sos(a);
    expect((await rpc(user(a), "incident_end", { p_incident: r.incident_id, p_pin: "0000" })).result).toBe("wrong_pin");
    for (let i = 0; i < 6; i++) await rpc(user(a), "incident_end", { p_incident: r.incident_id, p_pin: "0000" });
    expect((await rpc(user(a), "incident_end", { p_incident: r.incident_id, p_pin: "4821" })).result).toBe("locked");
    await su("update private.pins set locked_until = null, failed_attempts = 0 where user_id = $1", [a]);
    expect((await rpc(user(a), "incident_end", { p_incident: r.incident_id, p_pin: "4821" })).result).toBe("resolved");
    const [inc] = await su<{ status: string }>("select status from public.incidents where id = $1", [r.incident_id]);
    expect(inc.status).toBe("resolved");
  });

  it("duress PIN: looks ended to her, stays active for contacts, hidden from 'who can see me'", async () => {
    const a = await makeUser("Shanti");
    const c = await verifiedContact(a, "Asha");
    await rpc(user(a), "pin_set", { p_new_pin: "4821", p_duress_pin: "9137" });
    const r = await sos(a);
    expect((await rpc(user(a), "my_viewers")).length).toBe(1);
    expect((await rpc(user(a), "incident_end", { p_incident: r.incident_id, p_pin: "9137" })).result).toBe("resolved");
    expect(await rpc(user(a), "incident_view", { p_incident: r.incident_id })).toEqual({ id: r.incident_id, status: "resolved", masked: true });
    expect(await rpc(user(a), "incident_current")).toBeNull();
    expect(await rpc(user(a), "my_viewers")).toEqual([]);
    expect((await rpc(user(a), "incident_history")).find((h: { id: string }) => h.id === r.incident_id)).toBeUndefined();
    const t = await rpc(anon, "track_get", { p_token: await tokenFor(r.share_session_id, c.id) });
    expect(t.incident).toMatchObject({ status: "active", duress: true });
    const [{ n }] = await su<{ n: number }>("select count(*)::int n from public.notifications where incident_id = $1 and kind = 'sos_escalation'", [r.incident_id]);
    expect(n).toBeGreaterThan(0);
  });

  it("false alarm within 30 s cancels and tells contacts", async () => {
    const a = await makeUser("Jaya");
    await verifiedContact(a, "Asha");
    const r = await sos(a);
    expect((await rpc(user(a), "incident_end", { p_incident: r.incident_id, p_pin: null, p_reason: "false_alarm" })).result).toBe("resolved");
    const [inc] = await su<{ status: string }>("select status from public.incidents where id = $1", [r.incident_id]);
    expect(inc.status).toBe("cancelled");
    const [{ n }] = await su<{ n: number }>("select count(*)::int n from public.notifications where incident_id = $1 and kind = 'sos_cancelled'", [r.incident_id]);
    expect(n).toBe(1);
  });
});

d("server scheduler", () => {
  it("escalates unacknowledged alerts, including escalation-tier contacts, and a duplicate tick does not double-send", async () => {
    const a = await makeUser("Radha");
    await verifiedContact(a, "First");
    await verifiedContact(a, "Backup", "escalation");
    const r = await sos(a);
    expect(r.queued).toBe(1); // escalation-tier contact is not alerted immediately
    await su("update public.incidents set next_escalation_at = now() - interval '1 second' where id = $1", [r.incident_id]);
    await Promise.all([su("select public.dispatch_tick()"), su("select public.dispatch_tick()")]);
    const [inc] = await su<{ escalation_level: number }>("select escalation_level from public.incidents where id = $1", [r.incident_id]);
    expect(inc.escalation_level).toBe(1);
    const rows = await su<{ name: string; n: number }>(
      `select c.name, count(*)::int n from public.notifications n join public.trusted_contacts c on c.id = n.contact_id
       where n.incident_id = $1 and n.kind = 'sos_escalation' group by c.name order by c.name`, [r.incident_id]);
    expect(rows).toEqual([{ name: "Backup", n: 1 }, { name: "First", n: 1 }]);
  });

  it("acknowledged alerts do not escalate", async () => {
    const a = await makeUser("Mala");
    const c = await verifiedContact(a, "Asha");
    const r = await sos(a);
    await rpc(anon, "track_ack", { p_token: await tokenFor(r.share_session_id, c.id) });
    await su("update public.incidents set next_escalation_at = now() - interval '1 second' where id = $1", [r.incident_id]);
    await su("select public.dispatch_tick()");
    const [inc] = await su<{ escalation_level: number }>("select escalation_level from public.incidents where id = $1", [r.incident_id]);
    expect(inc.escalation_level).toBe(0);
  });

  it("two dispatchers never claim the same notification", async () => {
    const a = await makeUser("Tara");
    await verifiedContact(a, "Asha");
    const r = await sos(a);
    const [x, y] = await Promise.all([rpc(service, "dispatch_claim", { p_limit: 50 }), rpc(service, "dispatch_claim", { p_limit: 50 })]);
    const ids = [...(x ?? []), ...(y ?? [])].map((j: { id: string }) => j.id);
    expect(new Set(ids).size).toBe(ids.length);
    const mine = await su<{ id: string }>("select id from public.notifications where incident_id = $1", [r.incident_id]);
    for (const m of mine) expect(ids.filter((i) => i === m.id).length).toBeLessThanOrEqual(1);
  });

  it("retries with backoff, then fails after 5 attempts", async () => {
    const a = await makeUser("Vani");
    await verifiedContact(a, "Asha");
    const r = await sos(a);
    const [n] = await su<{ id: string }>("select id from public.notifications where incident_id = $1", [r.incident_id]);
    for (let attempt = 1; attempt <= 5; attempt++) {
      await su("update public.notifications set attempts = attempts + 1, status = 'sending' where id = $1", [n.id]); // what dispatch_claim does
      await rpc(service, "dispatch_report", { p_notification: n.id, p_attempt: attempt, p_result: "failed", p_provider: "mock", p_error: "simulated", p_retryable: true });
    }
    const [row] = await su<{ status: string; attempts: number }>("select status, attempts from public.notifications where id = $1", [n.id]);
    expect(row).toEqual({ status: "failed", attempts: 5 });
    const [{ c }] = await su<{ c: number }>("select count(*)::int c from public.delivery_attempts where notification_id = $1", [n.id]);
    expect(c).toBe(5);
  });

  it("journey dead-man switch: overdue, then grace, then alert with last known location", async () => {
    const a = await makeUser("Leela");
    const c = await verifiedContact(a, "Asha");
    const j = await rpc(user(a), "journey_start", { p_destination: "Hostel", p_lat: null, p_lng: null, p_due_at: new Date(Date.now() + 5 * 60000).toISOString(), p_grace_s: 120, p_contact_ids: [c.id], p_share: true });
    await rpc(user(a), "location_post", { p_session: j.share_session_id, p_lat: 12.92, p_lng: 77.51, p_accuracy: 15, p_captured_at: new Date().toISOString() });
    await su("update public.journeys set due_at = now() - interval '1 second' where id = $1", [j.journey_id]);
    await su("select public.dispatch_tick()");
    let [row] = await su<{ status: string; incident_id: string | null }>("select status, incident_id from public.journeys where id = $1", [j.journey_id]);
    expect(row.status).toBe("overdue");
    await su("update public.journeys set grace_until = now() - interval '1 second' where id = $1", [j.journey_id]);
    await su("select public.dispatch_tick()");
    [row] = await su("select status, incident_id from public.journeys where id = $1", [j.journey_id]);
    expect(row.status).toBe("alerted");
    const v = await rpc(user(a), "incident_view", { p_incident: row.incident_id });
    expect(v.source).toBe("journey");
    expect(v.last_fix).not.toBeNull();
    // Checking in after the alert does not silently cancel it.
    expect(await rpc(user(a), "journey_checkin", { p_journey: j.journey_id })).toMatchObject({ ok: false, reason: "alert_sent" });
  });

  it("checking in on time stops sharing and sends nothing", async () => {
    const a = await makeUser("Indu");
    const c = await verifiedContact(a, "Asha");
    const j = await rpc(user(a), "journey_start", { p_destination: null, p_lat: null, p_lng: null, p_due_at: new Date(Date.now() + 600000).toISOString(), p_grace_s: 300, p_contact_ids: [c.id], p_share: false });
    expect(await rpc(user(a), "journey_checkin", { p_journey: j.journey_id })).toEqual({ ok: true });
    const [row] = await su<{ status: string }>("select status from public.journeys where id = $1", [j.journey_id]);
    expect(row.status).toBe("completed");
  });

  it("stopping a share revokes access immediately", async () => {
    const a = await makeUser("Ritu");
    const c = await verifiedContact(a, "Asha");
    const s = await rpc(user(a), "share_start", { p_contact_ids: [c.id], p_minutes: 30 });
    const [{ id }] = await su<{ id: string }>("select id from public.share_tokens where session_id = $1", [s.share_session_id ?? s.session_id]);
    const tok = await linkToken(id);
    expect((await rpc(anon, "track_get", { p_token: tok })).valid).toBe(true);
    await rpc(user(a), "share_stop", { p_session: s.share_session_id ?? s.session_id });
    const t = await rpc(anon, "track_get", { p_token: tok });
    expect(t.valid === false || t.live === false).toBe(true);
  });

  it("retention deletes location points older than the user's setting", async () => {
    const a = await makeUser("Old");
    await verifiedContact(a, "Asha");
    const r = await sos(a);
    await su("update public.location_points set captured_at = now() - interval '40 days', received_at = now() - interval '40 days' where session_id = $1", [r.share_session_id]);
    await su("select public.retention_run()");
    const [{ n }] = await su<{ n: number }>("select count(*)::int n from public.location_points where session_id = $1", [r.share_session_id]);
    expect(n).toBe(0);
  });
});

d("roles", () => {
  it("normal users cannot moderate or administer; admins cannot grant themselves", async () => {
    const u = await makeUser("Normal"), adm = await makeUser("Admin");
    await expect(rpc(user(u), "moderation_queue")).rejects.toThrow(/RAKSHA_FORBIDDEN|permission/);
    await expect(rpc(user(u), "admin_stats")).rejects.toThrow(/RAKSHA_FORBIDDEN|permission/);
    await su("insert into public.user_roles(user_id, role, reason) values ($1, 'admin', 'test bootstrap')", [adm]);
    const [{ email }] = await su<{ email: string }>("select email from auth.users where id = $1", [adm]);
    await expect(rpc(user(adm), "admin_grant_role", { p_email: email, p_role: "moderator", p_org: null, p_reason: "self" })).rejects.toThrow(/RAKSHA_SELF_GRANT/);
    const stats = await rpc(user(adm), "admin_stats");
    expect(stats).toHaveProperty("users");
    expect(JSON.stringify(stats)).not.toMatch(/@|\+91/); // aggregates only
  });

  it("a user cannot grant themselves a role by writing the table", async () => {
    const u = await makeUser("Sneaky");
    await expect(as(user(u), "insert into public.user_roles(user_id, role, reason) values ($1, 'admin', 'x')", [u])).rejects.toThrow();
  });

  it("campus officers see only opted-in members' active alerts", async () => {
    const adm = await makeUser("CampusAdmin"), off = await makeUser("Officer"), inMember = await makeUser("OptedIn"), outMember = await makeUser("NotOptedIn");
    await su("insert into public.user_roles(user_id, role, reason) values ($1, 'admin', 'test')", [adm]);
    const org = await rpc(user(adm), "admin_org_create", { p_name: "RNSIT Test Campus", p_kind: "campus", p_verified_method: "visit", p_website: null, p_phone: null, p_services: null });
    const [{ email }] = await su<{ email: string }>("select email from auth.users where id = $1", [off]);
    await rpc(user(adm), "admin_grant_role", { p_email: email, p_role: "campus_officer", p_org: org.org_id, p_reason: "test" });
    for (const m of [inMember, outMember]) {
      expect((await rpc(user(m), "org_join", { p_code: org.join_code })).ok).toBe(true);
      await verifiedContact(m, "Asha");
      await sos(m);
    }
    await rpc(user(inMember), "org_set_opt_in", { p_org: org.org_id, p_opt_in: true });
    const alerts = await rpc(user(off), "campus_active_alerts");
    expect(alerts.map((x: { name: string }) => x.name)).toEqual(["OptedIn"]);
    await expect(rpc(user(inMember), "campus_active_alerts")).rejects.toThrow();
    await su("delete from public.organisations where id = $1", [org.org_id]);
  });

  it("a serious place report hides the place until review", async () => {
    const u = await makeUser("Reporter");
    const [p] = await su<{ id: string }>("insert into public.places(kind, name, point, source, tier) values ('shop', 'Test Shop', 'SRID=4326;POINT(77.5 12.9)', 'seed', 'verified') returning id");
    expect((await rpc(user(u), "place_report", { p_place: p.id, p_category: "unsafe", p_details: "", p_serious: true })).hidden).toBe(true);
    const [row] = await su<{ hidden: boolean }>("select hidden from public.places where id = $1", [p.id]);
    expect(row.hidden).toBe(true);
    await su("delete from public.places where id = $1", [p.id]);
  });

  it("issue reports are rounded to ~100 m", async () => {
    const u = await makeUser("Civic");
    await rpc(user(u), "issue_report", { p_category: "poor_lighting", p_lat: 12.927449, p_lng: 77.515561, p_details: "", p_photo_path: null });
    const [r] = await su<{ lat: number; lng: number }>("select st_y(approx_point::geometry) lat, st_x(approx_point::geometry) lng from public.issue_reports where reporter_id = $1", [u]);
    expect(r).toEqual({ lat: 12.927, lng: 77.516 });
  });
});
