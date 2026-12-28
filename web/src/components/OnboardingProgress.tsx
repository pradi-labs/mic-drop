/** `part` of `parts`: a step with several screens (the three foundations) fills its bar bit by bit. */
export function OnboardingProgress({ step, total = 7, part, parts = 1 }: { step: number; total?: number; part?: number; parts?: number }) {
  return (
    <div className="flex gap-1" role="img" aria-label={`Step ${step} of ${total}${part ? `, screen ${part} of ${parts}` : ""}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className="h-[3px] flex-1 overflow-hidden rounded-sm bg-off">
          {i < step && <span className="block h-full bg-ink" style={{ width: part && i === step - 1 ? `${(100 * part) / parts}%` : "100%" }} />}
        </span>
      ))}
    </div>
  );
}
