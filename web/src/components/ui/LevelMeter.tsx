// Level meter (design v2): thin bars across the full width, ink while live, grey when silent.
// 160 px on record screens (--meter-height, so a live pitch line can replace it), 40 px in
// banners and the Performance prompt card.
export function LevelMeter({ levels, live, height = 160 }: { levels: number[]; live: boolean; height?: number }) {
  return (
    <div
      className="flex items-center gap-[3px]"
      style={{ height }}
      role="img"
      aria-label={live ? "Live level meter" : "Level meter, silent"}
    >
      {levels.map((l, i) => (
        <span
          key={i}
          className={`flex-1 rounded-[2px] ${live ? "bg-ink" : "bg-off"}`}
          style={{ height: live ? `${Math.max(4, Math.round(l * (height - 10)))}px` : "4px" }}
        />
      ))}
    </div>
  );
}
