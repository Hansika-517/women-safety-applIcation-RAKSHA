// "Open now" for a practical subset of the OpenStreetMap opening_hours syntax:
//   "24/7", "Mo-Su 09:00-21:00", "Mo-Fr 08:00-18:00; Sa 09:00-13:00", "Mo,We,Fr 10:00-14:00,16:00-19:00",
//   "Mo-Sa 22:00-06:00" (past midnight), "Su off". Anything else returns "unknown", never a guess.
const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function expandDays(spec: string): number[] | null {
  const out: number[] = [];
  for (const part of spec.split(",")) {
    const m = /^([A-Z][a-z])(?:-([A-Z][a-z]))?$/.exec(part.trim());
    if (!m) return null;
    const a = DAYS.indexOf(m[1]), b = m[2] ? DAYS.indexOf(m[2]) : a;
    if (a < 0 || b < 0) return null;
    for (let d = a; ; d = (d + 1) % 7) { out.push(d); if (d === b) break; }
  }
  return out;
}

export function isOpenNow(hours: string | null | undefined, now: Date, tzOffsetMin = 330): "open" | "closed" | "unknown" {
  if (!hours) return "unknown";
  const h = hours.trim();
  if (h === "24/7") return "open";
  // Local time in the place's zone (India by default).
  const local = new Date(now.getTime() + (tzOffsetMin + now.getTimezoneOffset()) * 60000);
  const day = local.getDay(), mins = local.getHours() * 60 + local.getMinutes();
  let open = false;
  for (const rule of h.split(";")) {
    const r = rule.trim();
    if (!r) continue;
    const m = /^([A-Za-z,\- ]+?)\s+(off|closed|(?:\d{2}:\d{2}-\d{2}:\d{2})(?:,\d{2}:\d{2}-\d{2}:\d{2})*)$/.exec(r);
    if (!m) return "unknown";
    const days = expandDays(m[1].replace(/\s/g, ""));
    if (!days) return "unknown";
    if (m[2] === "off" || m[2] === "closed") {
      if (days.includes(day)) open = false;
      continue;
    }
    for (const span of m[2].split(",")) {
      const [s, e] = span.split("-").map((x) => { const [hh, mm] = x.split(":").map(Number); return hh * 60 + mm; });
      if (e > s) { if (days.includes(day) && mins >= s && mins < e) open = true; }
      else {
        // Past midnight: open from s on listed day until e on the next day.
        if (days.includes(day) && mins >= s) open = true;
        if (days.includes((day + 6) % 7) && mins < e) open = true;
      }
    }
  }
  return open ? "open" : "closed";
}
