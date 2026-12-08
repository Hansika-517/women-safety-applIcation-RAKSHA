// Generates the RAKSHA "open circle of care" symbol path: one continuous line curving around a dot,
// open at the upper right, with three subtle turns (radius modulation). Run: node scripts/logo-path.mjs
export function symbolPath({ cx = 24, cy = 24, r = 15.5, turns = 3, amp = 1.4, start = -50, span = 300, steps = 90 } = {}) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = ((start - t * span) * Math.PI) / 180; // counter-clockwise from the opening
    const rr = r + (turns ? amp * Math.sin(t * Math.PI * turns * 2) : 0);
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return "M" + pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(" L");
}
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(JSON.stringify({ full: symbolPath(), small: symbolPath({ turns: 0, r: 15 }) }));
}
