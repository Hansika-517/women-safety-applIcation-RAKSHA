"use client";
import { supabase } from "./supabase";
import { backendConfigured } from "./env";
import { OFFLINE_ARTICLES } from "./articles-offline";

export interface Article { slug: string; lang: string; title: string; summary: string; body_md: string; source_url: string; reviewed_on: string }
const KEY = "raksha.articles";

/** Guides are cached on the device so they can be read offline; the cached copy shows its review date. */
export async function loadArticles(): Promise<{ list: Article[]; cached: boolean }> {
  let cached: Article[] = [];
  try { cached = JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { /* ignore */ }
  if (cached.length === 0) cached = OFFLINE_ARTICLES;
  // Without a server (GitHub Pages build) the bundled guides are the only copy, not a stale one.
  if (!backendConfigured()) return { list: cached, cached: false };
  if (!navigator.onLine) return { list: cached, cached: true };
  const { data, error } = await supabase().from("articles").select("slug,lang,title,summary,body_md,source_url,reviewed_on").eq("published", true);
  if (error || !data) return { list: cached, cached: true };
  localStorage.setItem(KEY, JSON.stringify(data));
  return { list: data as Article[], cached: false };
}

export function pickLang(list: Article[], slug: string, lang: string): Article | undefined {
  return list.find((a) => a.slug === slug && a.lang === lang) ?? list.find((a) => a.slug === slug && a.lang === "en");
}
