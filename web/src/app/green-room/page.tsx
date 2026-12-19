// Green Room (design v2): every exercise, by metric. Not designed yet, so a placeholder for v1.
export default function GreenRoom() {
  return (
    <main className="flex flex-1 flex-col px-5 pt-[52px] pb-8">
      <h1 className="pb-5 font-display text-[28px] font-medium leading-[1.15] tracking-[-0.01em]">Green Room</h1>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <p className="font-voice text-xl italic leading-[1.3]">Warming up back here.</p>
        <p className="max-w-[280px] text-[15px] leading-normal text-ink-2">
          Every exercise, one place to practise any of them. Coming soon. For now, this week’s exercise is on Stage.
        </p>
      </div>
    </main>
  );
}
