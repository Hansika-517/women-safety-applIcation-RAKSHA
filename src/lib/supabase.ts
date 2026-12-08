"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env, backendConfigured } from "./env";

let client: SupabaseClient | null = null;

/** Browser Supabase client. Session is kept in localStorage so the app shell works offline. */
export function supabase(): SupabaseClient {
  if (!backendConfigured()) throw new Error("RAKSHA_BACKEND_NOT_CONFIGURED");
  if (!client) {
    client = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce", storageKey: "raksha.auth" },
    });
  }
  return client;
}

/** Calls a Postgres function and throws a RakshaError with the server's code. */
export class RakshaError extends Error {
  constructor(public code: string, message?: string) { super(message ?? code); }
}
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) {
    const m = /RAKSHA_[A-Z_]+/.exec(error.message);
    throw new RakshaError(m ? m[0] : error.code === "PGRST301" ? "RAKSHA_AUTH_REQUIRED" : "RAKSHA_SERVER_ERROR", error.message);
  }
  return data as T;
}

/** Fire-and-forget poke so the first alert does not wait for the next 15-second scheduler tick. */
export function pokeDispatcher() {
  if (!backendConfigured()) return;
  fetch(`${env.supabaseUrl}/functions/v1/dispatch`, {
    method: "POST", headers: { "Content-Type": "application/json", apikey: env.supabaseAnonKey },
    body: "{}", keepalive: true,
  }).catch(() => undefined);
}
