"use client";
// Applies theme, accessibility mode, contrast and motion preferences to <html>. Works offline from the
// locally stored copy of these display settings (M6e).
import { useEffect } from "react";
import { useAuth } from "./Auth";

export function DisplaySettings() {
  const { prefs } = useAuth();
  useEffect(() => {
    const el = document.documentElement;
    let a = false, c = false, m = false;
    try { const s = JSON.parse(localStorage.getItem("raksha.prefs") ?? "{}"); a = !!s.a; c = !!s.c; m = !!s.m; } catch { /* ignore */ }
    if (prefs) { a = prefs.accessibility_mode; c = prefs.high_contrast; m = prefs.reduced_motion; }
    el.dataset.a11y = a ? "on" : "off";
    el.dataset.contrast = c ? "high" : "normal";
    el.dataset.motion = m ? "reduced" : "auto";
    const theme = localStorage.getItem("raksha.theme");
    const dark = theme ? theme === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    el.dataset.theme = dark ? "dark" : "light";
  }, [prefs]);
  return null;
}

export function useOnline(): boolean {
  // Lightweight hook re-exported here so every screen reports connectivity the same way.
  return typeof navigator === "undefined" ? true : navigator.onLine;
}
