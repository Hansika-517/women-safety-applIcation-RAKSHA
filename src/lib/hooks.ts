"use client";
import { useEffect, useRef, useState } from "react";

export function useOnline(): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => {
    setOn(navigator.onLine);
    const up = () => setOn(true), down = () => setOn(false);
    window.addEventListener("online", up); window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);
  return on;
}

export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id); }, [ms]);
  return now;
}

/** Polls an async loader. Stops while the tab is hidden; resumes immediately when visible. */
export function usePoll<T>(load: () => Promise<T>, ms: number, deps: unknown[] = []) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const ref = useRef(load);
  useEffect(() => { ref.current = load; });
  useEffect(() => {
    let alive = true, timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      try { const d = await ref.current(); if (alive) { setData(d); setError(null); } }
      catch (e) { if (alive) setError(e); }
      finally { if (alive) { setLoading(false); timer = setTimeout(run, ms); } }
    };
    run();
    const vis = () => { if (document.visibilityState === "visible") { clearTimeout(timer); run(); } };
    document.addEventListener("visibilitychange", vis);
    return () => { alive = false; clearTimeout(timer); document.removeEventListener("visibilitychange", vis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ms, ...deps]);
  const reload = async () => { try { setData(await ref.current()); setError(null); } catch (e) { setError(e); } };
  return { data, error, loading, reload };
}

export function useAsync<T>(load: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<{ data?: T; error?: unknown; loading: boolean }>({ loading: true });
  const ref = useRef(load);
  useEffect(() => { ref.current = load; });
  const run = async () => {
    setState((s) => ({ ...s, loading: true }));
    try { setState({ data: await ref.current(), loading: false }); } catch (e) { setState({ error: e, loading: false }); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { run(); }, deps);
  return { ...state, reload: run };
}
