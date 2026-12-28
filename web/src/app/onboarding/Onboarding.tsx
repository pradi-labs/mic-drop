"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { addWord, addWords, cleanName, NAME_MAX, SUGGESTIONS, WORD_MAX, WORDS_MAX } from "@/app/profile/model";
import { FoundationsNext, FoundationsPart, PARTS } from "@/components/Foundations";
import { MicIcon } from "@/components/MicIcon";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { LevelMeter } from "@/components/ui/LevelMeter";
import { OnboardingProgress } from "@/components/OnboardingProgress";
import { useFromTop } from "@/components/useFromTop";
import { createClient } from "@/lib/supabase/client";
import { useRecorder } from "@/lib/recorder/useRecorder";
import { dataChanged } from "@/lib/tabCache";

export type Step = "name" | "how" | "words" | "mic" | "home";

// The steps after sign-in. The baseline (step 7) is the Record screen, so the last step here
// goes to /record. `preview` (dev only) shows a step without the mic or a write.
export function Onboarding({
  userId,
  name: initialName,
  words: initialWords,
  start,
  preview,
}: {
  userId: string;
  name: string; // "" until they've given one
  words: string[];
  start: Step;
  preview?: { micCheck?: "ready" | "good" | "quiet" | "blocked" };
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(start);
  const [name, setName] = useState(initialName);
  const showHome = useSyncExternalStore(noSubscribe, needsHomeScreen, () => false);
  const toBaseline = () => router.push("/record");

  if (step === "name")
    return (
      <Name
        userId={userId}
        initial={name}
        preview={!!preview}
        onDone={(saved) => {
          setName(saved);
          // Words already chosen: they've been past the explanation too.
          setStep(initialWords.length > 0 ? "mic" : "how");
        }}
      />
    );
  if (step === "how") return <How onDone={() => setStep("words")} />;
  if (step === "words")
    return <Words userId={userId} initial={initialWords} preview={!!preview} onDone={() => setStep("mic")} />;
  if (step === "mic")
    return <MicCheck name={firstName(name)} preview={preview?.micCheck} onDone={() => (showHome || preview ? setStep("home") : toBaseline())} />;
  return <HomeScreen onDone={toBaseline} />;
}

const noSubscribe = () => () => {};

/** What the app calls you: the first word of your name, as on the Performance's title card. */
function firstName(name: string): string {
  return cleanName(name)?.split(" ")[0] ?? "";
}

/** Saves to your profile. False when nothing was written. */
async function saveProfile(userId: string, values: { display_name: string } | { five_words: string[] }): Promise<boolean> {
  const { data, error } = await createClient().from("profiles").update(values).eq("id", userId).select("id");
  return !error && (data?.length ?? 0) > 0;
}

/** iPhone or iPad Safari, not opened from the home screen yet. */
function needsHomeScreen(): boolean {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  return ios && !standalone;
}

function Screen({ step, part, children, footer }: { step: number; part?: number; children: React.ReactNode; footer: React.ReactNode }) {
  useFromTop(`${step}.${part}`);
  return (
    <main className="flex min-h-dvh flex-col px-6 pt-[52px] pb-10">
      <OnboardingProgress step={step} part={part} parts={PARTS} />
      <div className="flex flex-col pt-7">{children}</div>
      <div className="min-h-6 flex-1" />
      {footer}
    </main>
  );
}

// ---------- 2. Your name ----------

function Name({ userId, initial, preview, onDone }: { userId: string; initial: string; preview: boolean; onDone: (name: string) => void }) {
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const name = cleanName(value);

  async function next(e: React.FormEvent) {
    e.preventDefault();
    if (!name || saving) return;
    setSaving(true);
    setFailed(false);
    const ok = preview || (await saveProfile(userId, { display_name: name }));
    setSaving(false);
    if (!ok) return setFailed(true);
    dataChanged();
    onDone(name);
  }

  return (
    <Screen
      step={2}
      footer={
        <div className="flex flex-col gap-3">
          {failed && <Banner tone="error">Couldn’t save your name. Check your connection and try again.</Banner>}
          <Button type="submit" form="onboarding-name" disabled={!name || saving}>
            {saving ? "Saving…" : "Continue"}
          </Button>
        </div>
      }
    >
      <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em] text-balance">What should we call you?</h1>
      <form id="onboarding-name" onSubmit={next} className="flex flex-col gap-2.5 pt-6">
        <label htmlFor="name" className="text-[13px] font-medium leading-none">
          Your first name
        </label>
        <input
          id="name"
          type="text"
          value={value}
          maxLength={NAME_MAX}
          autoComplete="given-name"
          autoCapitalize="words"
          enterKeyHint="next"
          onChange={(e) => setValue(e.target.value)}
          className="h-[52px] rounded-[14px] border border-line-strong bg-card px-4 text-base"
        />
      </form>
      {/* The Performance's title card (Scene.tsx), on a strip of its curtain. */}
      <div
        className="mt-8 rounded-2xl p-3.5"
        style={{
          background:
            "repeating-linear-gradient(90deg, var(--velvet-dark) 0, var(--velvet) 14px, var(--velvet-light) 24px, var(--velvet) 34px, var(--velvet-dark) 48px)",
        }}
      >
        <div className="flex min-h-[136px] flex-col justify-center rounded-[10px] border-2 border-gold bg-[#FFF8EC] px-4 py-6 text-center">
          <p className="text-[11px] font-medium uppercase leading-none tracking-[0.14em] text-gold-dark">Tonight</p>
          <p className="pt-2.5 font-voice text-[34px] italic leading-[1.05] wrap-anywhere">{firstName(value) || "You"}, live</p>
        </div>
      </div>
      <p className="pt-3.5 text-[15px] leading-normal text-ink-2">This is how we’ll announce you when you perform. You can change it later in Profile.</p>
    </Screen>
  );
}

// ---------- 3. What speaking well takes ----------

function How({ onDone }: { onDone: () => void }) {
  const [part, setPart] = useState(0);
  return (
    <Screen step={3} part={part + 1} footer={<FoundationsNext part={part} onNext={() => (part < PARTS - 1 ? setPart(part + 1) : onDone())} />}>
      <FoundationsPart part={part} />
    </Screen>
  );
}

// ---------- 4. Your 5 words ----------

const LEFT = ["", "one more", "two more", "three more", "four more", "five"];

function Words({ userId, initial, preview, onDone }: { userId: string; initial: string[]; preview: boolean; onDone: () => void }) {
  const [words, setWords] = useState(initial);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const full = words.length >= WORDS_MAX;
  const left = WORDS_MAX - words.length;

  function addDraft() {
    setWords((w) => addWords(w, draft));
    setDraft("");
  }

  async function next() {
    const all = draft ? addWords(words, draft) : words;
    setSaving(true);
    setFailed(false);
    const ok = preview || (await saveProfile(userId, { five_words: all }));
    setSaving(false);
    if (ok) {
      dataChanged();
      onDone();
    }
    else setFailed(true);
  }

  return (
    <Screen
      step={4}
      footer={
        <div className="flex flex-col gap-3">
          {failed && <Banner tone="error">Couldn’t save your words. Check your connection and try again.</Banner>}
          <Button onClick={next} disabled={words.length === 0 || saving}>
            {saving ? "Saving…" : "Continue"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <h1 className="font-display text-[26px] font-medium leading-[1.15] tracking-[-0.01em]">
          After hearing you speak, what 5 words should people use to describe you?
        </h1>
        <p className="text-[15px] leading-normal text-ink-2">We’ll listen for these in your voice. You can change them later.</p>
      </div>
      <div className="flex flex-col gap-3 pt-6">
        {words.length > 0 && (
          <ul className="-my-1 flex flex-wrap gap-x-2">
            {words.map((w) => (
              <li key={w}>
                <button type="button" aria-label={`Remove ${w}`} onClick={() => setWords(words.filter((x) => x !== w))} className="flex h-11 items-center">
                  <span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink bg-ink px-3.5 text-sm font-medium text-on-ink">
                    {w}
                    <Cross />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {!full && (
          <input
            aria-label="Add a word"
            placeholder="Add a word"
            value={draft}
            maxLength={WORD_MAX + 5}
            autoCapitalize="none"
            enterKeyHint="enter"
            className="h-12 rounded-[14px] border border-line-strong bg-card px-4 text-base"
            onChange={(e) => {
              // A comma or space ends a word: phone keyboards often have no Enter.
              const parts = e.target.value.split(/[,\s]+/);
              if (parts.length > 1) {
                setWords((w) => addWords(w, parts.slice(0, -1).join(" ")));
                setDraft(parts.at(-1) ?? "");
              } else setDraft(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addDraft();
              }
            }}
            onBlur={() => draft && addDraft()}
          />
        )}
        <p className="text-[13px] leading-none text-ink-2" aria-live="polite">
          {words.length} of {WORDS_MAX} · {full ? "complete" : `${LEFT[left]} makes it complete`}
        </p>
      </div>
      {!full && (
        <div className="flex flex-col gap-2.5 pt-6">
          <p className="text-xs leading-none text-ink-2">Suggestions</p>
          <div className="-my-1 flex flex-wrap gap-x-2">
            {SUGGESTIONS.filter((s) => !words.includes(s)).map((s) => (
              <button key={s} type="button" onClick={() => setWords(addWord(words, s))} aria-label={`Add ${s}`} className="flex h-11 items-center">
                <span className="inline-flex h-9 items-center rounded-full border border-line-strong bg-card px-3.5 text-sm font-medium">{s}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Screen>
  );
}

function Cross() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" className="opacity-70">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

// ---------- 5. Mic check ----------

const HEARD_AFTER_S = 5; // speaking this long at a healthy level is enough
const GIVE_UP_S = 12; // after this, Continue works whatever the meter says

function MicCheck({ name, preview, onDone }: { name: string; preview?: "ready" | "good" | "quiet" | "blocked"; onDone: () => void }) {
  const rec = useRecorder();
  const [heard, setHeard] = useState(preview === "good");
  const status = preview === "blocked" ? "blocked" : preview ? (preview === "ready" ? "ready" : "recording") : rec.status;
  const live = status === "recording";
  const hint = preview === "quiet" ? "quiet" : rec.hint;
  const levels = preview && preview !== "ready" ? SAMPLE_LEVELS : rec.levels;
  // Sticky once heard: set while rendering, React's pattern for state that follows other state.
  if (!heard && live && rec.elapsed >= HEARD_AFTER_S && hint === "ok" && Math.max(...rec.levels) > 0.4) setHeard(true);

  if (status === "blocked") return <MicDenied />;

  const line = name
    ? `“Good morning. My name is ${name}, and today I’m going to speak clearly, calmly and a little bit loudly.”`
    : "“Good morning. Today I’m going to speak clearly, calmly and a little bit loudly.”";

  function finish() {
    if (!preview && rec.status === "recording") rec.stop();
    // Nothing is uploaded or kept: the mic check only listens.
    if (!preview) rec.reset();
    onDone();
  }

  return (
    <Screen
      step={5}
      footer={
        status === "unsupported" ? (
          <Banner tone="error">This browser can’t record audio. Open Mic Drop in Safari on iPhone, or in Chrome.</Banner>
        ) : live ? (
          <Button onClick={finish} disabled={!heard && rec.elapsed < GIVE_UP_S}>
            Continue
          </Button>
        ) : (
          <Button onClick={() => rec.start(null)} disabled={status === "starting" || status === "checking"}>
            <MicIcon size={18} />
            Start the mic check
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-3.5">
        <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">Mic check · read this aloud</p>
        <h1 className="font-display text-[26px] font-medium leading-[1.3]">{line}</h1>
      </div>
      <div className="flex flex-col gap-3 pt-5">
        <LevelMeter levels={levels} live={live} height={120} />
        <div aria-live="polite">
          {heard ? (
            <p className="flex items-center gap-2.5 rounded-[14px] bg-up-tint px-3.5 py-3 text-sm font-medium leading-[1.3] text-up">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
              Sounds good. Quiet room, healthy level.
            </p>
          ) : live && hint === "quiet" ? (
            <Banner>Too quiet: hold the phone closer.</Banner>
          ) : live && hint === "loud" ? (
            <Banner>Too loud: move it back a little.</Banner>
          ) : live ? (
            <p className="text-[13px] leading-[1.4] text-ink-2">Listening. Read it at your normal volume.</p>
          ) : (
            <p className="text-[13px] leading-[1.4] text-ink-2">Nothing is saved. This only checks your mic and the room.</p>
          )}
        </div>
      </div>
    </Screen>
  );
}

// The meter from Onb-3, for the preview.
const SAMPLE_LEVELS = [10, 63, 85, 93, 64, 38, 18, 33, 18, 33, 35, 32, 34, 63, 95, 90, 70, 18, 58, 81, 91, 64, 41, 17, 30, 19, 30, 44, 26, 33, 65, 99, 96, 77, 27, 53, 77, 87, 63, 29, 17, 14, 28, 39, 30, 50, 22, 12].map(
  (h) => h / 110,
);

// ---------- 5b. Mic blocked ----------

function MicDenied() {
  return (
    <Screen
      step={5}
      footer={
        <Button onClick={() => window.location.reload()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" />
          </svg>
          Try again
        </Button>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div className="flex size-14 items-center justify-center rounded-full bg-error-tint text-error">
          <MicIcon size={24} />
        </div>
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">The mic is blocked</h1>
        <p className="text-[15px] leading-normal text-ink-2">
          Mic Drop only hears you when you press record. Your browser said no, so let’s flip that switch.
        </p>
      </div>
      <Steps title="iPhone · Safari" className="mt-6">
        <li>
          Open <b>Settings</b>, scroll to <b>Safari</b>, then <b>Microphone</b>.
        </li>
        <li>
          Set it to <b>Ask</b> or <b>Allow</b>.
        </li>
        <li>
          Come back here and tap <b>Try again</b>.
        </li>
      </Steps>
      <Steps title="Chrome · Android or laptop" className="mt-3">
        <li>Tap the lock icon next to the address.</li>
        <li>
          Set <b>Microphone</b> to <b>Allow</b>.
        </li>
        <li>Reload the page.</li>
      </Steps>
    </Screen>
  );
}

function Steps({ title, className, children }: { title: string; className: string; children: React.ReactNode }) {
  return (
    <section className={`flex flex-col gap-2.5 rounded-2xl border border-line bg-card p-4 ${className}`}>
      <h2 className="text-sm font-medium leading-none">{title}</h2>
      <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm leading-[1.45] [&_b]:font-semibold">{children}</ol>
    </section>
  );
}

// ---------- 6. Add to home screen ----------

function HomeScreen({ onDone }: { onDone: () => void }) {
  return (
    <Screen
      step={6}
      footer={
        <div className="flex flex-col gap-1.5">
          <Button onClick={onDone}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            Done, it’s on my home screen
          </Button>
          <Button variant="text" block onClick={onDone} className="h-[52px] w-full text-[15px] font-medium text-ink">
            Skip for now
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-ink-2">iPhone only · optional</p>
        <h1 className="font-display text-[30px] font-medium leading-[1.15] tracking-[-0.01em]">Put Mic Drop on your home screen</h1>
        <p className="text-[15px] leading-normal text-ink-2">
          Keeps your recordings safe and opens like an app. Safari can clear a site’s recordings after 7 days without a visit.
        </p>
      </div>
      <ol className="mt-6 flex flex-col border-b border-line">
        <HomeStep n={1} title="Tap Share" sub="The square with an arrow, at the bottom of Safari" icon={<path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 12v8h14v-8" />} />
        <HomeStep
          n={2}
          title="Tap “Add to Home Screen”"
          sub="Scroll the list down a little"
          icon={
            <>
              <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
              <path d="M12 8v8M8 12h8" />
            </>
          }
        />
        <HomeStep n={3} title="Tap Add" sub="Then open Mic Drop from your home screen" icon={<path d="M5 12.5l4.5 4.5L19 7.5" />} />
      </ol>
    </Screen>
  );
}

function HomeStep({ n, title, sub, icon }: { n: number; title: string; sub: string; icon: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3.5 border-t border-line py-3.5">
      <span className="tabular w-7 shrink-0 font-display text-[15px] font-medium leading-none text-ink-2" aria-hidden="true">
        {n}
      </span>
      <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px] border border-line bg-card" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {icon}
        </svg>
      </span>
      <span className="flex flex-col gap-[3px]">
        <span className="text-[15px] font-medium leading-[1.2]">{title}</span>
        <span className="text-[13px] leading-[1.3] text-ink-2">{sub}</span>
      </span>
    </li>
  );
}
