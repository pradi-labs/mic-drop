import type { Group } from "@/lib/exercise/model";

// The small pictures on the Green Room's cards (#136): one per metric, each in its own colour.
// Illustration only, so the colours live here and not in the tokens.
export const ART: Record<Group, { ink: string; tint: string }> = {
  melody: { ink: "#B23A2A", tint: "#FBE8E4" },
  rate: { ink: "#8A5A00", tint: "#FFF3D6" },
  volume: { ink: "#2F5C8A", tint: "#E6EEF8" },
  articulation: { ink: "#1E5B47", tint: "#E2F2EA" },
  pause: { ink: "#6B5A44", tint: "#F3ECE2" },
  tonality: { ink: "#5B36D6", tint: "#EFEAFB" },
};

const GOLD = "#C9A24A";

export function GameArt({ metric }: { metric: Group }) {
  const { ink } = ART[metric];
  return (
    <svg width="100%" height="92" viewBox="0 0 150 92" aria-hidden="true" className="block">
      {metric === "melody" && (
        <>
          {[[36, 62], [70, 26], [104, 62], [132, 28]].map(([x, y]) => (
            <ellipse key={x} cx={x} cy={y} rx="7" ry="11" fill="none" stroke={GOLD} strokeWidth="2.4" />
          ))}
          <path d="M6 70 C 26 70, 30 60, 36 62 S 56 24, 70 26 S 92 64, 104 62 S 122 26, 132 28 S 142 40, 144 44" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
          <circle cx="144" cy="44" r="5" fill={ink} />
        </>
      )}
      {metric === "rate" && (
        <>
          <path d="M8 66 H142" stroke={ink} strokeWidth="1.5" strokeDasharray="6 5" opacity="0.5" />
          {[10, 21.9, 35.6, 51.1, 68.4, 87.5].map((x, i) => (
            <circle key={x} cx={x} cy="54" r={2 + i * 0.25} fill={ink} opacity={0.35 + i * 0.07} />
          ))}
          <path d="M100 40 l18 6 -18 6 4 -6 z" fill={ink} transform="rotate(12 109 46)" />
          <rect x="124" y="48" width="18" height="18" rx="4" fill="none" stroke={ink} strokeWidth="2" />
          <circle cx="133" cy="57" r="3" fill={ink} />
        </>
      )}
      {metric === "volume" && (
        <>
          {[70, 58, 46, 34, 22].map((y, i) => (
            <path key={y} d={`M${20 - i * 3} ${y} Q 75 ${y - 8} ${130 + i * 3} ${y}`} fill="none" stroke={ink} strokeWidth="1.6" opacity={0.25 + i * 0.1} />
          ))}
          <path d="M75 92 L40 14 L110 14 Z" fill="#FFE2A0" opacity="0.55" />
          <circle cx="96" cy="22" r="7" fill="#FFF7DE" stroke={ink} strokeWidth="1.5" />
          <path d="M89 22 q-8 -8 -14 -2 M103 22 q8 -8 14 -2" stroke={ink} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </>
      )}
      {metric === "articulation" && (
        <>
          <path d="M14 50 C 14 20, 50 20, 50 46 S 86 72, 86 46 S 122 20, 122 46 S 134 66, 140 56" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
          <text x="16" y="84" fontSize="15" fill={ink} className="font-voice italic">
            red lorry, yellow lorry
          </text>
        </>
      )}
      {metric === "pause" && (
        <>
          <rect x="56" y="24" width="12" height="44" rx="4" fill={ink} opacity="0.5" />
          <rect x="82" y="24" width="12" height="44" rx="4" fill={ink} opacity="0.5" />
        </>
      )}
      {metric === "tonality" && <path d="M20 60 Q 50 30 75 52 T 130 34" fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" opacity="0.6" />}
    </svg>
  );
}
