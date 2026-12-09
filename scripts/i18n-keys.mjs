// Lists every translation key the source uses. Static keys are exact; dynamic keys (template literals)
// are reported as "prefix.*". Used by tests/i18n.test.ts and by hand when adding strings.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function files(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

export function collectKeys(root = "src") {
  const stat = new Set(), dyn = new Set();
  for (const file of files(root)) {
    // Each top-level function gets its own translator variables (two functions may both call one "t").
    for (const src of readFileSync(file, "utf8").split(/\n(?=(?:export\s+)?(?:default\s+)?function\s)/)) {
    const vars = new Map();
    for (const m of src.matchAll(/(?:const|let)\s+(\w+)\s*=\s*(?:useTranslations|await getTranslations)\(\s*"([\w.]+)"\s*\)/g)) vars.set(m[1], m[2]);
    for (const [v, ns] of vars) {
      const re = new RegExp(`(?<![\\w.])${v}(?:\\.rich|\\.markup|\\.raw)?\\(\\s*(?:"([\\w.]+)"|\`([^\`]*)\`)`, "g");
      for (const m of src.matchAll(re)) {
        if (m[1]) stat.add(`${ns}.${m[1]}`);
        else if (m[2] != null) {
          const pre = m[2].split("${")[0];
          if (!m[2].includes("${")) stat.add(`${ns}.${m[2]}`); else dyn.add(`${ns}.${pre}*`);
        }
      }
    }
    }
  }
  return { stat: [...stat].sort(), dyn: [...dyn].sort() };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { stat, dyn } = collectKeys(process.argv[2] ?? "src");
  console.log(JSON.stringify({ count: stat.length, dyn, stat }, null, 1));
}
