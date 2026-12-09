// Light / dark / follow-the-device theme (D34). The choice is stored on this device and applied to <html>.
export type ThemeChoice = "light" | "dark" | "system";
const KEY = "raksha.theme";
const EVT = "raksha-theme";

export function getThemeChoice(): ThemeChoice {
  try { const v = localStorage.getItem(KEY); return v === "light" || v === "dark" ? v : "system"; } catch { return "system"; }
}
export function resolvedTheme(choice = getThemeChoice()): "light" | "dark" {
  if (choice !== "system") return choice;
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
export function applyTheme() {
  const t = resolvedTheme();
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]:not([media])')?.setAttribute("content", t === "dark" ? "#12100e" : "#faf7f2");
}
export function setThemeChoice(choice: ThemeChoice) {
  try { if (choice === "system") localStorage.removeItem(KEY); else localStorage.setItem(KEY, choice); } catch { /* private mode */ }
  applyTheme();
  window.dispatchEvent(new Event(EVT));
}
export function onThemeChange(fn: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const sys = () => { if (getThemeChoice() === "system") { applyTheme(); fn(); } };
  window.addEventListener(EVT, fn); mq.addEventListener("change", sys);
  return () => { window.removeEventListener(EVT, fn); mq.removeEventListener("change", sys); };
}
/** Runs before first paint (inline in <head>) so the page never flashes the wrong theme. */
export const THEME_BOOT = `try{var c=localStorage.getItem("${KEY}");var d=c?c==="dark":matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}`;
