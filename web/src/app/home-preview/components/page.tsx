import { notFound } from "next/navigation";
import { previewsOff } from "@/lib/previews";
import { PitchLine } from "@/components/PitchLine";
import { Eyebrow, Judgement, Measured, MetricChip } from "@/components/ui/Badge";
import { Banner } from "@/components/ui/Banner";
import { Button, ButtonLink } from "@/components/ui/Button";
import { LevelMeter } from "@/components/ui/LevelMeter";
import { DayChart, WeeklyChart } from "@/components/ui/LineChart";
import { MetricRow, RowFacts } from "@/components/ui/MetricRow";
import { MicLink, RecordButton } from "@/components/ui/RecordButton";
import { ScoreBars } from "@/components/ui/ScoreBars";
import { WeakestCard } from "@/components/ui/WeakestCard";

// Development and Vercel previews only (lib/previews.ts): the shared components (design v2, Design-System.html and the screens),
// with sample data. Scores are out of 10.

const levels = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
const LIVE = levels(44, (i) => 0.25 + 0.6 * Math.abs(Math.sin(i * 0.7)) * (0.6 + 0.4 * Math.cos(i * 0.31)));
const QUIET = levels(44, () => 0);
const SIREN = levels<number | null>(120, (i) => (i < 100 ? 7 * Math.sin((i / 100) * Math.PI * 2 - Math.PI / 2) : null));

export default function Preview() {
  if (previewsOff()) notFound();
  return (
    <main className="flex flex-col gap-8 px-5 pt-[52px] pb-16">
      <h1 className="font-display text-[28px] font-medium leading-[1.15] tracking-[-0.01em]">Components</h1>

      <Section title="Score bars and badges">
        <div className="flex flex-wrap items-center gap-6">
          <ScoreBars score={8} label="Rate of speech" outOf />
          <ScoreBars score={4} tone="coral" label="Melody" outOf />
          <ScoreBars score={6} tone="violet" label="Tonality" />
          <ScoreBars score={5} label="Odd score" />
          <Measured />
          <Judgement />
          <MetricChip>Melody</MetricChip>
        </div>
      </Section>

      <Section title="Buttons">
        <Button>Score my performance</Button>
        <Button variant="ghost">Take it again</Button>
        <div className="flex gap-3">
          <ButtonLink href="#" block={false}>
            Fix it: Siren, 1 min
          </ButtonLink>
          <ButtonLink href="#" variant="ghost" block={false}>
            Re-record
          </ButtonLink>
        </div>
        <Button variant="text" block={false}>
          Save a copy
        </Button>
        <Button disabled>Disabled</Button>
      </Section>

      <Section title="Banners">
        <Banner tone="info">Fillers are in beta, counts may be a little off.</Banner>
        <Banner tone="warn" action={<a href="#">Re-record</a>}>
          Noisy room, scores may be off.
        </Banner>
        <Banner tone="warn">Too quiet: hold the phone closer.</Banner>
        <Banner tone="error" action={<button type="button">Retry</button>}>
          Upload failed. Your recording is safe on this phone.
        </Banner>
        <Banner tone="offline">You’re offline. Recordings will be scored when you’re back.</Banner>
      </Section>

      <Section title="Record button">
        <div className="flex flex-wrap items-center justify-around gap-6 py-2">
          <Labelled label="Idle">
            <RecordButton state="idle" />
          </Labelled>
          <Labelled label="Recording">
            <RecordButton state="recording" />
          </Labelled>
          <Labelled label="Disabled">
            <RecordButton state="disabled" />
          </Labelled>
          <Labelled label="Processing">
            <RecordButton state="processing" />
          </Labelled>
          <Labelled label="Performance, 80">
            <RecordButton state="idle" size={80} />
          </Labelled>
          <Labelled label="Stage mic, 72">
            <MicLink href="#" label="Start the Siren exercise" />
          </Labelled>
        </div>
      </Section>

      <Section title="Level meter">
        <Eyebrow>Silent</Eyebrow>
        <LevelMeter levels={QUIET} live={false} height={40} />
        <Eyebrow>Live</Eyebrow>
        <LevelMeter levels={LIVE} live height={40} />
        <Eyebrow>Record screen, 160</Eyebrow>
        <LevelMeter levels={LIVE} live />
      </Section>

      <Section title="Pitch line">
        <PitchLine track={SIREN} tone="ink" height={160} zones label="Live pitch line" />
        <PitchLine track={SIREN.map((v) => (v == null ? null : v * 0.25))} label="Melody, a flat take" />
      </Section>

      <Section title="Metric rows">
        <div className="flex flex-col">
          <MetricRow name="Rate of speech" value="158 words/min" score={8} hairline={false}>
            <RowFacts
              facts={[
                { label: "A 10 looks like", value: "130 to 150 words/min" },
                { label: "Key moment", value: "Fastest: 1:10 to 1:25" },
              ]}
            />
          </MetricRow>
          <MetricRow name="Pause" value="6 fillers a minute" score={6} />
          <MetricRow name="Tonality" judgement score={6} value={<span className="text-violet-text">“Your claims end on a rise, like questions.”</span>} />
          <MetricRow name="Volume" value="Too short to measure" score={null} />
        </div>
      </Section>

      <Section title="Weakest card">
        <WeakestCard
          name="Melody"
          eyebrow="Weakest · this week’s focus"
          score={4}
          number="1.9"
          unit="semitones of variation"
          line="Flat as a Monday. Siren time."
          action={<ButtonLink href="#">Fix it: Siren, 1 min</ButtonLink>}
        >
          <PitchLine track={SIREN.map((v) => (v == null ? null : v * 0.25))} label="Melody, a flat take" />
        </WeakestCard>
      </Section>

      <Section title="Weekly chart, tap a point">
        <div className="rounded-2xl border border-line bg-card p-4">
          <WeeklyChart
            points={[
              { label: "23 Nov", value: 6.4 },
              { label: "30 Nov", value: 7.2 },
              { label: "7 Dec", value: 8 },
              { label: "14 Dec", value: 8.2 },
            ]}
            label="Rate of speech, weekly average: 6.4, 7.2, 8 and 8.2"
          />
        </div>
        <div className="rounded-2xl border border-coral bg-card p-4">
          <WeeklyChart
            tone="coral"
            points={[
              { label: "23 Nov", value: 3.6 },
              { label: "30 Nov", value: 4.1 },
              { label: "7 Dec", value: 4.3 },
              { label: "14 Dec", value: 4.6 },
            ]}
            label="Melody, weekly average: 3.6, 4.1, 4.3 and 4.6"
          />
        </div>
        <div className="rounded-2xl border border-line bg-card p-4">
          <WeeklyChart points={[{ label: "14 Dec", value: 6.8 }]} showRange={false} label="Volume, one week so far: 6.8" />
        </div>
      </Section>

      <Section title="Day chart (Stage)">
        <div className="rounded-[18px] border border-line bg-card p-4">
          <div className="flex items-baseline justify-between">
            <p className="font-display text-[15px] font-medium leading-[1.2]">Melody this week</p>
            <p className="tabular text-[13px] font-medium leading-none text-up">up 2 since Mon</p>
          </div>
          <div className="pt-3">
            <DayChart days={[4, 4.8, 6, undefined, undefined, undefined, undefined]} label="Melody scores this week: Monday 4, Tuesday 4.8, Wednesday 6" />
          </div>
        </div>
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <Eyebrow>{title}</Eyebrow>
      {children}
    </section>
  );
}

function Labelled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2">
      {children}
      <span className="text-xs text-ink-2">{label}</span>
    </div>
  );
}
