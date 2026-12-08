// Generates RAKSHA icons from the symbol geometry: SVG favicon + PNGs (via the pre-installed Playwright Chromium).
// Run: npm run icons
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { symbolPath } from "./logo-path.mjs";

const INK = "#1F1B3A", MARIGOLD = "#F2A93B", PAPER = "#FAF7F2";
const full = symbolPath(), small = symbolPath({ turns: 0, r: 15 });

// pad: fraction of the canvas kept free around the symbol (maskable icons need ~20% safe zone)
function svg({ bg = PAPER, line = INK, dot = MARIGOLD, pad = 0.08, simple = false, rounded = 0 }) {
  const s = 48 / (1 - 2 * pad), off = -(s - 48) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${off} ${off} ${s} ${s}">` +
    (bg ? `<rect x="${off}" y="${off}" width="${s}" height="${s}" rx="${rounded * s}" fill="${bg}"/>` : "") +
    `<path d="${simple ? small : full}" fill="none" stroke="${line}" stroke-width="${simple ? 5.5 : 4}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="24" cy="24" r="${simple ? 6 : 5.5}" fill="${dot}"/></svg>`;
}

mkdirSync("public/icons", { recursive: true });
const favicon = svg({ pad: 0.04, simple: true, rounded: 0.22 });
writeFileSync("public/icons/favicon.svg", favicon);
writeFileSync("public/icons/symbol.svg", svg({ bg: null, pad: 0.02 }));

const targets = [
  ["icon-192.png", 192, svg({ pad: 0.1 })],
  ["icon-512.png", 512, svg({ pad: 0.1 })],
  ["maskable-512.png", 512, svg({ pad: 0.22 })],
  ["apple-touch-icon.png", 180, svg({ pad: 0.12 })],
  ["badge-96.png", 96, svg({ bg: null, line: "#fff", dot: "#fff", pad: 0.06, simple: true })],
  ["favicon-32.png", 32, favicon],
];
// The project pins its own Playwright; fall back to the system Chromium if its bundled browser is absent.
const browser = await chromium.launch().catch(() => chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/opt/pw-browsers/chromium" }));
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, size, markup] of targets) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: `public/icons/${name}`, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
await browser.close();
console.log("icons written to public/icons");
