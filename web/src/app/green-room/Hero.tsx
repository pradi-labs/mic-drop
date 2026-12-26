import { RoomCurtain } from "@/components/RoomCurtain";

/** The curtain at the top, with the title. It stays the same height while the rest loads. */
export function Hero({ played, children }: { played?: number; children?: React.ReactNode }) {
  return (
    <header className="relative min-h-[340px] px-5 pt-[52px] pb-[35px]">
      <RoomCurtain />
      <div className="relative flex min-h-[34px] items-center justify-between gap-3">
        <h1 className="font-display text-[26px] font-medium leading-none tracking-[-0.01em] text-cream">Green Room</h1>
        {!!played && (
          <span className="tabular inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/20 bg-white/12 px-2.5 py-[7px] text-xs font-medium leading-none text-cream">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="stroke-footlight" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 21h6M10 17h4" />
            </svg>
            {played} {played === 1 ? "game" : "games"} played
          </span>
        )}
      </div>
      {children}
      {/* The shelf under the mirror. */}
      <span aria-hidden="true" className="absolute inset-x-5 bottom-[22px] h-2.5 rounded-[3px] bg-linear-to-b from-gold to-gold-dark" />
    </header>
  );
}

function Bulbs({ n, className }: { n: number; className: string }) {
  return (
    <span aria-hidden="true" className={`absolute flex justify-between ${className}`}>
      {Array.from({ length: n }, (_, i) => (
        <span
          key={i}
          className="size-3.5 rounded-full shadow-[0_0_10px_3px_rgba(255,214,130,0.65)]"
          style={{ background: "radial-gradient(circle at 40% 35%, #FFFFFF, #FFF1C9 45%, #F3C66B 100%)" }}
        />
      ))}
    </span>
  );
}

/** The dressing-room mirror: the gold frame, the bulbs and the glass. */
export function MirrorFrame({ labelledBy, children }: { labelledBy?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={labelledBy} className="relative mx-3.5 mt-[26px]">
      <Bulbs n={6} className="inset-x-[11px] -top-[15px]" />
      <Bulbs n={5} className="inset-y-[9px] -left-[7px] flex-col" />
      <Bulbs n={5} className="inset-y-[9px] -right-[7px] flex-col" />
      <div
        className="relative flex min-h-[178px] flex-col justify-between gap-3 overflow-hidden rounded-[14px] border-[5px] border-gold px-[18px] py-4 shadow-[inset_0_0_0_1px_var(--gold-dark),0_10px_30px_rgba(0,0,0,0.35)]"
        style={{ background: "linear-gradient(160deg, #FFFBF2 0%, #F6EEDF 55%, #EDE2CF 100%)" }}
      >
        <span aria-hidden="true" className="absolute -left-10 -top-[30px] h-[260px] w-[140px] rotate-[28deg]" style={{ background: "linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.55), rgba(255,255,255,0))" }} />
        {children}
      </div>
    </section>
  );
}
