// Geometry of the RAKSHA symbol, "the open circle of care": one continuous line curving protectively
// around a dot (the person), open at the upper right, with three subtle turns for
// Safety. Support. Solidarity. At small sizes the turns are removed so it reads at 16px.
export function symbolPath(opts: { r?: number; turns?: number; amp?: number; start?: number; span?: number; steps?: number } = {}) {
  const { r = 15.5, turns = 3, amp = 1.4, start = -50, span = 300, steps = 90 } = opts;
  const cx = 24, cy = 24;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = ((start - t * span) * Math.PI) / 180;
    const rr = r + (turns ? amp * Math.sin(t * Math.PI * turns * 2) : 0);
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return "M" + pts.join(" L");
}
export const SYMBOL_FULL = symbolPath();
export const SYMBOL_SMALL = symbolPath({ turns: 0, r: 15 });
