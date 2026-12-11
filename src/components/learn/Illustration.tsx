// Line illustrations for the self-defense cards. "You" is drawn in the brand green, the other person in grey.
// While a card is on screen the move animates; with reduced motion it shows the finished position.
import type { Technique } from "@/lib/self-defense";

const S = { fill: "none", strokeWidth: 6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Person({ x, head = 40, other }: { x: number; head?: number; other?: boolean }) {
  return (
    <g className={other ? "text-muted" : "text-teal"} stroke="currentColor" {...S}>
      <circle cx={x} cy={head} r={12} fill="currentColor" stroke="none" />
      <path d={`M${x} ${head + 14}v46`} />
    </g>
  );
}

export function Illustration({ id, playing, label }: { id: Technique; playing: boolean; label: string }) {
  const play = playing ? " rk-sd-play" : "";
  return (
    <svg viewBox="0 0 240 160" role="img" aria-label={label} className="h-auto w-full rounded-2xl bg-surface-2">
      <path d="M16 150h208" stroke="currentColor" className="text-line" strokeWidth={3} strokeLinecap="round" />
      {id === "palm" && <>
        {/* other person */}
        <Person x={172} other />
        <g className="text-muted" stroke="currentColor" {...S}><path d="M172 100l-12 48M172 100l12 48M172 64l16 30" /></g>
        {/* you: guard hand, legs */}
        <Person x={70} />
        <g className="text-teal" stroke="currentColor" {...S}><path d="M70 100l-18 48M70 100l16 48M70 64l-16 18 10-26" /></g>
        {/* striking arm: heel of the palm up under the chin */}
        <g className={`rk-sd-arm${play}`} style={{ transformOrigin: "70px 64px" }}>
          <g className="text-teal" stroke="currentColor" {...S}><path d="M70 64l34 -6 42 -8" /><path d="M150 52v-16" strokeWidth={8} /></g>
        </g>
        <g className={`text-alert${play ? " rk-sd-hit" : ""}`} stroke="currentColor" strokeWidth={3} strokeLinecap="round"><path d="M158 30l-6-8M166 26l2-10M146 34l-10-4" /></g>
      </>}
      {id === "wrist" && <>
        <Person x={160} other />
        <g className="text-muted" stroke="currentColor" {...S}><path d="M160 100l-12 48M160 100l12 48M160 64l-18 14 -18 2" /></g>
        <Person x={72} />
        <g className="text-teal" stroke="currentColor" {...S}><path d="M72 100l-16 48M72 100l14 48M72 64l-14 22" /><path d="M72 64l24 18" /></g>
        {/* forearm and fist turn toward the gripper's thumb and pull free */}
        <g className={`rk-sd-wrist${play}`} style={{ transformOrigin: "96px 82px" }}>
          <g className="text-teal" stroke="currentColor" {...S}><path d="M96 82l26 -2" /><circle cx={124} cy={80} r={6} fill="currentColor" stroke="none" /></g>
        </g>
        <path d="M128 66c-6-16-20-24-36-22" className="text-alert" stroke="currentColor" fill="none" strokeWidth={3} strokeLinecap="round" />
        <path d="M98 38l-8 6 9 5" className="text-alert" stroke="currentColor" fill="none" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </>}
      {id === "knee" && <>
        <Person x={148} other />
        <g className="text-muted" stroke="currentColor" {...S}><path d="M148 100l-12 48M148 100l12 48M148 64l14 30" /></g>
        <Person x={76} />
        {/* hands on the shoulders, standing leg */}
        <g className="text-teal" stroke="currentColor" {...S}><path d="M76 64l30 -4 30 2M76 100l-6 48" /></g>
        {/* knee drives up and forward */}
        <g className={`rk-sd-knee${play}`} style={{ transformOrigin: "76px 100px" }}>
          <g className="text-teal" stroke="currentColor" {...S}><path d="M76 100l34 -8 -6 34" /></g>
        </g>
        <g className={`text-alert${play ? " rk-sd-hit" : ""}`} stroke="currentColor" strokeWidth={3} strokeLinecap="round"><path d="M124 84l10-6M126 94h12M124 104l10 6" /></g>
      </>}
    </svg>
  );
}
