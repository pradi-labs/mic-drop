import Link from "next/link";
import { MicIcon } from "@/components/MicIcon";
import { RoomCurtain } from "@/components/RoomCurtain";
import { GROUP_LABEL, durationText } from "@/lib/exercise/model";
import { type Room, type RoomGame, TWISTER_ID } from "@/lib/greenroom/lineup";
import { ART, GameArt } from "./GameArt";
import { PrepCard } from "./PrepCard";
import { ScrollToHash } from "./ScrollToHash";
import { TryAgain } from "./TryAgain";

export type RoomData = {
  userId: string;
  room: Room;
  /** "2026-12-24", in the person's own time zone. */
  day: string;
  twister: string;
  /** Takes saved so far, of any exercise. */
  played: number;
  /** How many weeks in a row this has been the focus. */
  week: number;
};

const CAPS = "text-[10.5px] font-medium uppercase leading-none";

// Green Room (#82, redesigned in #136): the twister of the day on a lit mirror, this week's focus,
// then every game. Today's exercise still lives on Stage. Each metric's first card has the metric
// as its id, so the Dashboard can link straight to one (/green-room#pause).
// Design: design/screens/Mic Drop Scorecard - Green Room.html.
export function GreenRoomView({ data }: { data: RoomData }) {
  const { room, week, day } = data;
  const { focus, games } = room;
  const twister = games.find((g) => g.id === TWISTER_ID);
  const seen = new Set<string>(focus ? [focus.metric] : []);
  return (
    <>
      <Hero played={data.played}>{twister && <Mirror href={twister.href} text={data.twister} day={day} />}</Hero>
      <div className="flex flex-col px-5 pb-7">
        {!games.length && (
          <div className="flex flex-col gap-4 pt-6">
            <p role="alert" className="text-[15px] leading-normal text-ink-2">
              Couldn&rsquo;t load the exercises. Check your connection, then try again.
            </p>
            <TryAgain />
          </div>
        )}
        {focus && (
          <section id={focus.metric} aria-labelledby="focus-title">
            <Heading id="focus-title" note={`${GROUP_LABEL[focus.metric]} · week ${week}`}>
              Warm up with your focus
            </Heading>
            <FocusCard game={focus} />
          </section>
        )}
        {games.length > 0 && (
          <section aria-labelledby="games-title">
            <Heading id="games-title" note={`${games.length} ${games.length === 1 ? "game" : "games"}`}>
              All games
            </Heading>
            <ul className="grid grid-cols-2 gap-3">
              {games.map((g) => {
                const first = !seen.has(g.metric);
                seen.add(g.metric);
                return (
                  <li key={g.id} id={first ? g.metric : undefined} className="flex scroll-mt-4">
                    <GameCard game={g} />
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <section aria-labelledby="prep-title">
          <Heading id="prep-title">Before the big day</Heading>
          <PrepCard userId={data.userId} />
        </section>
        <ScrollToHash />
      </div>
    </>
  );
}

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

// The dressing-room mirror. It grows with the twister: the longest is five times the shortest.
function Mirror({ href, text, day }: { href: string; text: string; day: string }) {
  const date = new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");
  const size = text.length > 150 ? "text-[17px]" : text.length > 90 ? "text-[20px]" : "text-2xl";
  return (
    <section aria-labelledby="twister-title" className="relative mx-3.5 mt-[26px]">
      <Bulbs n={6} className="inset-x-[11px] -top-[15px]" />
      <Bulbs n={5} className="inset-y-[9px] -left-[7px] flex-col" />
      <Bulbs n={5} className="inset-y-[9px] -right-[7px] flex-col" />
      <div
        className="relative flex min-h-[178px] flex-col justify-between gap-3 overflow-hidden rounded-[14px] border-[5px] border-gold px-[18px] py-4 shadow-[inset_0_0_0_1px_var(--gold-dark),0_10px_30px_rgba(0,0,0,0.35)]"
        style={{ background: "linear-gradient(160deg, #FFFBF2 0%, #F6EEDF 55%, #EDE2CF 100%)" }}
      >
        <span aria-hidden="true" className="absolute -left-10 -top-[30px] h-[260px] w-[140px] rotate-[28deg]" style={{ background: "linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.55), rgba(255,255,255,0))" }} />
        <div className="relative flex items-center justify-between gap-2">
          <h2 id="twister-title" className={`${CAPS} tracking-[0.12em] text-room`}>
            Twister of the day
          </h2>
          <span className="text-[11px] font-medium leading-none text-ink-2">{date}</span>
        </div>
        <p className={`relative font-voice italic leading-[1.2] ${size}`}>&ldquo;{text}&rdquo;</p>
        <div className="relative flex items-center justify-between gap-3">
          <span className="text-xs leading-[1.3] text-ink-2">Say it 3 times, faster each time</span>
          <Link
            href={href}
            aria-label="Try the twister of the day"
            // 34 px to look at, 44 px to tap.
            className="relative inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[13px] font-medium leading-none text-on-ink after:absolute after:-inset-y-[5px] after:inset-x-0"
          >
            <MicIcon size={14} />
            Try it
          </Link>
        </div>
      </div>
    </section>
  );
}

function Heading({ id, note, children }: { id: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 pt-6 pb-3">
      <h2 id={id} className="font-display text-lg font-medium leading-[1.1]">
        {children}
      </h2>
      {note && <span className="whitespace-nowrap text-xs leading-none text-ink-2">{note}</span>}
    </div>
  );
}

function Play() {
  return (
    <span aria-hidden="true" className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-ink">
      <svg width="12" height="12" viewBox="0 0 24 24" className="fill-on-ink stroke-on-ink" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8 5.5v13l10.5-6.5z" />
      </svg>
    </span>
  );
}

function FocusCard({ game }: { game: RoomGame }) {
  const { ink, tint } = ART[game.metric];
  return (
    <Link href={game.href} className="grid grid-cols-[minmax(0,150px)_minmax(0,1fr)] items-center gap-3 rounded-[18px] border border-coral bg-card p-2.5">
      <span className="relative block rounded-[12px] px-1.5 pt-1" style={{ background: tint }}>
        <GameArt metric={game.metric} />
        <span className={`${CAPS} absolute left-2 top-2 rounded-full border border-coral bg-card px-[7px] py-1 tracking-[0.08em] text-coral-text`}>Your focus</span>
      </span>
      <span className="flex min-w-0 flex-col gap-1 pr-1">
        <span className={`${CAPS} tracking-[0.08em]`} style={{ color: ink }}>
          {GROUP_LABEL[game.metric]} · {durationText(game.duration_s)}
        </span>
        <span className="font-display text-[17px] font-medium leading-[1.15]">{game.title}</span>
        <span className="text-[12.5px] leading-[1.35] text-ink-2">{game.blurb} Today&rsquo;s exercise on Stage counts here too.</span>
        <span className="flex items-center justify-between gap-2 pt-1">
          <span className="tabular text-[11.5px] leading-tight text-ink-2">{game.best}</span>
          <Play />
        </span>
      </span>
    </Link>
  );
}

function GameCard({ game }: { game: RoomGame }) {
  const { ink, tint } = ART[game.metric];
  return (
    <Link href={game.href} className="flex w-full flex-col gap-2.5 rounded-[18px] border border-line bg-card px-2.5 pt-2.5 pb-3">
      <span className="block rounded-[12px] px-1.5 pt-1" style={{ background: tint }}>
        <GameArt metric={game.metric} />
      </span>
      <span className="flex flex-1 flex-col gap-1 px-1">
        <span className={`${CAPS} tracking-[0.08em]`} style={{ color: ink }}>
          {GROUP_LABEL[game.metric]}
        </span>
        <span className="font-display text-[17px] font-medium leading-[1.15]">{game.title}</span>
        <span className="text-[12.5px] leading-[1.35] text-ink-2">{game.blurb}</span>
      </span>
      <span className="flex items-center justify-between gap-2 px-1">
        <span className="tabular text-[11.5px] leading-tight text-ink-2">{game.best}</span>
        <Play />
      </span>
    </Link>
  );
}
