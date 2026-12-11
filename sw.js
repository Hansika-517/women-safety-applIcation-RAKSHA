/* RAKSHA service worker (hand-written, see docs/DECISIONS.md D12).
 * - Offline: the emergency page, the app shell and static assets are cached. HTML is network-first,
 *   so an online user always gets the latest version; offline falls back to the cached copy.
 * - Push: shows the alert and confirms receipt to the server ("delivered" evidence, ARCHITECTURE §5).
 * - Never caches API responses, tracking pages (/t/) or invitations (/invite/): they are personal.
 */
const VERSION = "raksha-v2";
const DEV = new URL(self.location.href).searchParams.has("dev");
// Path prefix when served from a sub-folder (GitHub Pages build, D30); empty on a normal deployment.
const BASE = new URL(self.location.href).pathname.replace(/\/sw\.js$/, "");
const P = (path) => BASE + path;
// The static (GitHub Pages) build serves pages as folder/index.html, so page URLs end in "/".
const PAGE = (path) => P(path) + (BASE ? "/" : "");
const PRECACHE = [PAGE("/emergency"), ...["/offline.html", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/favicon.svg"].map(P)];
// Pages kept for offline use together with every script and style they load (D36: self-defense cards).
const WARM = ["/device", "/device/self-defense", "/self-defense"].map(PAGE);
const NEVER = [/^\/t\//, /^\/invite\//, /^\/api\//, /^\/auth\//, /^\/sign-in/];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  if (DEV) return;
  e.waitUntil(caches.open(VERSION).then((c) => Promise.all([
    ...PRECACHE.map((u) => c.add(u).catch(() => undefined)),
    ...WARM.map((u) => warm(c, u)),
  ])));
});

async function warm(cache, url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return;
    const html = await res.clone().text();
    await cache.put(url, res);
    const assets = [...new Set(html.match(/[^"'\s()]*\/_next\/static\/[^"'\s()]+/g) || [])];
    await Promise.all(assets.map((a) => cache.add(new URL(a.replace(/\\/g, ""), self.location.href).href).catch(() => undefined)));
  } catch { /* offline during install: cached on the next visit */ }
}

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  if (DEV) return;
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, map tiles: never cached here
  const path = url.pathname.startsWith(BASE) ? url.pathname.slice(BASE.length) : url.pathname;
  if (NEVER.some((r) => r.test(path))) return;

  if (path.startsWith("/_next/static/") || path.startsWith("/icons/") || /\.(woff2?|css)$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  if (req.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok && !res.headers.get("cache-control")?.includes("no-store")) {
          const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      } catch {
        return (await caches.match(req)) || (await caches.match(PAGE("/emergency"))) || (await caches.match(P("/offline.html"))) ||
          new Response("Offline. In an emergency call 112.", { headers: { "content-type": "text/plain; charset=utf-8" } });
      }
    })());
  }
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "RAKSHA", body: e.data ? e.data.text() : "" }; }
  const show = self.registration.showNotification(d.title || "RAKSHA", {
    body: d.body || "",
    tag: d.tag || "raksha",
    renotify: true,
    requireInteraction: !!d.urgent,
    icon: P("/icons/icon-192.png"),
    badge: P("/icons/badge-96.png"),
    vibrate: d.urgent ? [300, 100, 300, 100, 300] : undefined,
    data: { url: d.url || P("/") },
  });
  // Delivery receipt: the push reached this device. Signed per notification so it cannot be forged.
  const receipt = d.receipt && d.nid && d.sig
    ? fetch(d.receipt.url, {
        method: "POST",
        headers: { "content-type": "application/json", apikey: d.receipt.apikey, authorization: `Bearer ${d.receipt.apikey}` },
        body: JSON.stringify({ p_notification: d.nid, p_sig: d.sig }),
      }).catch(() => undefined)
    : Promise.resolve();
  e.waitUntil(Promise.all([show, receipt]));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || P("/");
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) if (c.url === target && "focus" in c) return c.focus();
    return self.clients.openWindow(target);
  })());
});
