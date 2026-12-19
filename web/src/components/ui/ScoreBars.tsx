import { SCORE_MAX } from "@/lib/scorecard/model";

// Five rising bars, always with the number (design: "Score bars, not dots"). Scores are out of
// 10, so each bar is 2 points and an odd score half-fills the next one. They fill bottom up,
// 80 ms apart (--stagger-score), and are simply there under reduced motion.
export function ScoreBars({
  score,
  tone = "ink",
  label,
  outOf = false,
}: {
  score: number;
  tone?: "ink" | "coral" | "violet";
  label: string;
  outOf?: boolean;
}) {
  const on = { ink: "bg-ink", coral: "bg-coral", violet: "bg-violet" }[tone];
  const text = { ink: "text-ink", coral: "text-coral-text", violet: "text-violet-text" }[tone];
  return (
    <div className="flex items-end gap-2" role="img" aria-label={`${label}, ${score} out of ${SCORE_MAX}`}>
      <div className="flex items-end gap-[3px]" aria-hidden="true">
        {[6, 9, 12, 15, 18].map((h, i) => {
          const fill = Math.min(1, Math.max(0, (score - (i * SCORE_MAX) / 5) / (SCORE_MAX / 5)));
          return (
            <span
              key={h}
              style={{ height: h, animationDelay: `calc(var(--stagger-score) * ${i})` }}
              className="score-bar relative w-1 overflow-hidden rounded-[2px] bg-off"
            >
              {fill > 0 && <span className={`absolute inset-x-0 bottom-0 ${on}`} style={{ height: `${fill * 100}%` }} />}
            </span>
          );
        })}
      </div>
      <span className={`tabular text-[13px] font-medium leading-none ${text}`} aria-hidden="true">
        {outOf ? `${score} / ${SCORE_MAX}` : score}
      </span>
    </div>
  );
}
