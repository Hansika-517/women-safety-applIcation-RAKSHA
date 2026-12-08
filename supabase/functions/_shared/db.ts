// Minimal PostgREST RPC client for Edge Functions (service role). No npm dependencies.
export async function rpc<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<{ data: T | null; error: string | null }> {
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(15000),
    });
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;
    if (!res.ok) return { data: null, error: body?.message ?? `http_${res.status}` };
    return { data: body as T, error: null };
  } catch (e) {
    return { data: null, error: (e as Error).message };
  }
}
