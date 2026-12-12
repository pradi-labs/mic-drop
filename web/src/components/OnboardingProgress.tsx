export function OnboardingProgress({ step, total = 5 }: { step: number; total?: number }) {
  return (
    <div className="flex gap-1" role="img" aria-label={`Step ${step} of ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-[3px] flex-1 rounded-sm ${i < step ? "bg-ink" : "bg-off"}`} />
      ))}
    </div>
  );
}
