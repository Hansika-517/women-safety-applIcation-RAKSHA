"use client";
import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { backendConfigured } from "@/lib/env";
import { forgetLocation } from "@/lib/location";

export interface Profile { user_id: string; display_name: string; phone_e164: string | null; language: "en" | "kn" | "hi"; age_confirmed_18: boolean; onboarded_at: string | null }
export interface Prefs {
  trigger_style: "tap" | "hold"; countdown_s: number; discreet_default: boolean; accessibility_mode: boolean; high_contrast: boolean;
  reduced_motion: boolean; voice_enabled: boolean; ack_timeout_s: number; retention_days: number; share_card_during_sos: boolean;
}
interface AuthState {
  ready: boolean; configured: boolean; session: Session | null; profile: Profile | null; prefs: Prefs | null; roles: string[];
  refresh: () => Promise<void>; signOut: () => Promise<void>;
}
const Ctx = createContext<AuthState>({ ready: false, configured: false, session: null, profile: null, prefs: null, roles: [],
  refresh: async () => undefined, signOut: async () => undefined });
export const useAuth = () => useContext(Ctx);

const PREFS_CACHE = "raksha.prefs"; // non-personal display settings only, so accessibility works offline

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = backendConfigured();
  const [ready, setReady] = useState(!configured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [roles, setRoles] = useState<string[]>([]);

  const load = useCallback(async (s: Session | null) => {
    if (!s) { setProfile(null); setPrefs(null); setRoles([]); return; }
    const sb = supabase();
    const [p, pr, r] = await Promise.all([
      sb.from("profiles").select("*").eq("user_id", s.user.id).maybeSingle(),
      sb.from("preferences").select("*").eq("user_id", s.user.id).maybeSingle(),
      sb.from("user_roles").select("role").eq("user_id", s.user.id),
    ]);
    if (p.data) setProfile(p.data as Profile);
    if (pr.data) {
      setPrefs(pr.data as Prefs);
      try { localStorage.setItem(PREFS_CACHE, JSON.stringify({ a: pr.data.accessibility_mode, c: pr.data.high_contrast, m: pr.data.reduced_motion })); } catch { /* ignore */ }
    }
    if (r.data) setRoles(r.data.map((x: { role: string }) => x.role));
  }, []);

  useEffect(() => {
    if (!configured) return;
    const sb = supabase();
    sb.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await load(data.session).catch(() => undefined);
      setReady(true);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      load(s).catch(() => undefined);
    });
    return () => sub.subscription.unsubscribe();
  }, [configured, load]);

  const refresh = useCallback(async () => { await load(session); }, [load, session]);
  const signOut = useCallback(async () => {
    forgetLocation();
    await supabase().auth.signOut();
  }, []);

  return <Ctx.Provider value={{ ready, configured, session, profile, prefs, roles, refresh, signOut }}>{children}</Ctx.Provider>;
}
