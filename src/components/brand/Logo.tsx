import { SYMBOL_FULL, SYMBOL_SMALL } from "@/lib/logo";

type Tone = "color" | "mono" | "reversed";
const toneColors: Record<Tone, { line: string; dot: string; text: string }> = {
  color: { line: "var(--ink)", dot: "var(--marigold)", text: "var(--ink)" },
  mono: { line: "currentColor", dot: "currentColor", text: "currentColor" },
  reversed: { line: "#FAF7F2", dot: "#F2A93B", text: "#FAF7F2" },
};

/** The RAKSHA symbol: the open circle of care. Below 24px the three turns are simplified away. */
export function LogoSymbol({ size = 40, tone = "color", title }: { size?: number; tone?: Tone; title?: string }) {
  const c = toneColors[tone];
  const small = size < 24;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <path d={small ? SYMBOL_SMALL : SYMBOL_FULL} fill="none" stroke={c.line} strokeWidth={small ? 5.5 : 4} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="24" r={small ? 6 : 5.5} fill={c.dot} />
    </svg>
  );
}

export function Wordmark({ size = 22, tone = "color", tagline = false }: { size?: number; tone?: Tone; tagline?: boolean }) {
  const c = toneColors[tone];
  return (
    <span className="inline-flex flex-col leading-none" style={{ color: c.text }}>
      <span className="wordmark" style={{ fontSize: size }}>RAKSHA</span>
      {tagline && <span className="mt-1 text-[0.7rem] tracking-wide" style={{ fontSize: Math.max(11, size * 0.42) }}>Safety. Support. Solidarity.</span>}
    </span>
  );
}

export function Lockup({ layout = "horizontal", size = 36, tone = "color", tagline = false }:
  { layout?: "horizontal" | "stacked"; size?: number; tone?: Tone; tagline?: boolean }) {
  return layout === "horizontal" ? (
    <span className="inline-flex items-center gap-2" aria-label="RAKSHA">
      <LogoSymbol size={size} tone={tone} />
      <Wordmark size={size * 0.6} tone={tone} tagline={tagline} />
    </span>
  ) : (
    <span className="inline-flex flex-col items-center gap-2 text-center" aria-label="RAKSHA">
      <LogoSymbol size={size * 1.6} tone={tone} />
      <Wordmark size={size * 0.7} tone={tone} tagline={tagline} />
    </span>
  );
}
