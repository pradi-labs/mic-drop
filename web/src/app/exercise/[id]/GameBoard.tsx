import { GROUP_LABEL, type ExerciseRow } from "@/lib/exercise/model";
import { ExerciseBack } from "./ExerciseBack";

// The Green Room's game screens (#136): the title and one line on how to play, a green board
// with its numbers along the top, and whatever goes under it.

export function GameScreen({ exercise, title, line, children }: { exercise: ExerciseRow; title: string; line?: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[52px] pb-7 [@media(max-height:680px)]:pt-5 [@media(max-height:680px)]:pb-4">
      <header className="-mx-2.5 flex items-center justify-between gap-2">
        <ExerciseBack />
        <span className="rounded-full border border-room px-[9px] py-1.5 text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-room">
          {GROUP_LABEL[exercise.metric]}
        </span>
      </header>
      <h1 className="pt-6 font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em] [@media(max-height:740px)]:pt-1">{title}</h1>
      {line && <p className="pt-4 font-voice text-lg italic leading-[1.25] [@media(max-height:740px)]:pt-1 [@media(max-height:680px)]:hidden">{line}</p>}
      {children}
    </main>
  );
}

export function Board({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={`relative overflow-hidden rounded-[22px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)] ${className}`}
      style={{ background: "radial-gradient(ellipse at 50% 20%, var(--room-light) 0%, var(--room) 40%, var(--room-dark) 80%, var(--room-deep) 100%)" }}
    >
      {children}
    </div>
  );
}

export function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex flex-col gap-[3px] rounded-[12px] border border-white/16 bg-white/12 px-2.5 py-2">
      <span className="text-[10px] uppercase leading-none tracking-[0.08em] text-cream/80">{label}</span>
      <span className="tabular font-display text-base font-medium leading-none text-cream">{children}</span>
    </span>
  );
}
