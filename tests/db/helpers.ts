// Test harness for the database: runs SQL as a real Supabase role (anon / authenticated with JWT claims /
// service_role), exactly as PostgREST does. Requires `npx supabase start`.
import pg from "pg";

export const DB_URL = process.env.RAKSHA_TEST_DB ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
export const pool = new pg.Pool({ connectionString: DB_URL, max: 4 });

export async function dbAvailable(): Promise<boolean> {
  try { await pool.query("select 1"); return true; } catch { return false; }
}

export async function su<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await pool.query(sql, params)).rows as T[];
}

export type Who = { role: "anon" } | { role: "service_role" } | { role: "authenticated"; uid: string };

/** Runs one statement as the given role inside a transaction, like a PostgREST request. */
export async function as<T = Record<string, unknown>>(who: Who, sql: string, params: unknown[] = []): Promise<T[]> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const claims = who.role === "authenticated" ? { sub: who.uid, role: "authenticated" } : { role: who.role };
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    await c.query(`set local role ${who.role}`);
    const r = await c.query(sql, params);
    await c.query("commit");
    return r.rows as T[];
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    throw e;
  } finally { c.release(); }
}

/** Calls an RPC and returns its single jsonb value. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function rpc<T = any>(who: Who, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const names = Object.keys(args);
  const sql = `select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(", ")}) as r`;
  const rows = await as<{ r: T }>(who, sql, names.map((n) => args[n]));
  return rows[0]?.r as T;
}

export const user = (uid: string): Who => ({ role: "authenticated", uid });
export const anon: Who = { role: "anon" };
export const service: Who = { role: "service_role" };

const created: string[] = [];
/** Creates an auth user (the trigger creates profile + preferences) and marks them onboarded. */
export async function makeUser(name: string): Promise<string> {
  const [{ id }] = await su<{ id: string }>(
    `insert into auth.users(id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
     values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $1, '', now(), '{}', '{}', now(), now()) returning id`,
    [`${name.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}@test.raksha.invalid`]);
  await su("update public.profiles set display_name = $2, onboarded_at = now(), age_confirmed_18 = true where user_id = $1", [id, name]);
  created.push(id);
  return id;
}

/** Removes the users this test file created (cascades to all their rows). */
export async function cleanup() {
  if (created.length) await su("delete from auth.users where id = any($1::uuid[])", [created]);
  created.length = 0;
}

/** A verified contact with a working (simulated) channel. Needs demo_mode on. */
export async function verifiedContact(owner: string, name: string, tier: "immediate" | "escalation" = "immediate") {
  const r = await rpc(user(owner), "contact_create", { p_name: name, p_relationship: "", p_language: "en", p_priority: 1, p_tier: tier, p_phone: "+919000000001", p_email: "" });
  const acc = await rpc(anon, "invite_respond", { p_token: r.invite_token, p_accept: true });
  return { id: r.contact_id as string, invite: r.invite_token as string, accepted: acc };
}

/** Link token for a contact's share token, computed the same way the dispatcher does. */
export async function linkToken(shareTokenId: string): Promise<string> {
  const [{ t }] = await su<{ t: string }>("select private.link_token($1) as t", [shareTokenId]);
  return t;
}
