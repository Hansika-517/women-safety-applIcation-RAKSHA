// Imports public map listings (police, hospitals, pharmacies) for an area from OpenStreetMap via Overpass.
// They are stored with tier "public_listing" and shown as "Public map listing (not checked by RAKSHA)".
// Run where Overpass is reachable:
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/import-osm.mjs 12.90,77.45,13.05,77.70
// The bbox default covers western Bengaluru around RNS Institute of Technology. Data © OpenStreetMap contributors (ODbL).
const bbox = process.argv[2] ?? "12.88,77.42,13.02,77.62";
const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"); process.exit(1); }

const KIND = { police: "police", hospital: "hospital", clinic: "hospital", pharmacy: "pharmacy" };
const q = `[out:json][timeout:60];(nwr["amenity"~"^(police|hospital|clinic|pharmacy)$"](${bbox}););out center tags;`;
const res = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: new URLSearchParams({ data: q }),
  headers: { "user-agent": "raksha-community-project/1.0 (osm import script)" } });
if (!res.ok) { console.error("Overpass error", res.status); process.exit(1); }
const els = (await res.json()).elements ?? [];
const rows = els.map((e) => {
  const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon, t = e.tags ?? {};
  if (lat == null || !t.name) return null;
  const addr = [t["addr:housenumber"], t["addr:street"], t["addr:suburb"] ?? t["addr:city"]].filter(Boolean).join(", ");
  return { kind: KIND[t.amenity], name: t.name.slice(0, 160), point: `SRID=4326;POINT(${lng} ${lat})`, address: addr || null,
    phone: t.phone ?? t["contact:phone"] ?? null, hours: t.opening_hours ?? null, source: "osm", source_ref: `${e.type}/${e.id}`,
    tier: "public_listing", last_refreshed_at: new Date().toISOString() };
}).filter(Boolean);

for (let i = 0; i < rows.length; i += 200) {
  const r = await fetch(`${url}/rest/v1/places?on_conflict=source,source_ref`, {
    method: "POST", body: JSON.stringify(rows.slice(i, i + 200)),
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json", prefer: "resolution=merge-duplicates,return=minimal" },
  });
  if (!r.ok) { console.error("Insert failed", r.status, await r.text()); process.exit(1); }
}
console.log(`Imported ${rows.length} public listings.`);
