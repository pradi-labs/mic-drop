"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BackLink } from "@/components/BackLink";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { applyMarks, isMarked, keepMarks, type Mark, MAX_CHARS, MAX_WORDS, partsOf, type Phrase, phrasesOf, readingTime, type Script, TITLE_MAX, titleFrom, wordCount } from "@/lib/greenroom/script";
import { askForMarks, deleteScript, draftKey, loadScript, readDraft, saveScript, writeDraft } from "@/lib/greenroom/scriptStore";
import { CueKey, CuePanel, MarkedPhrase } from "./marks";

type Marking = "no" | "asking" | { error: string };

/** The preview's stand-ins: a sample script, and marks that don't cost anything. */
export type Sample = { script: Script | null; marks: (phrases: string[]) => Promise<{ marks: Mark[] } | { error: string }> };

/**
 * Add a script, get it marked, change the marks (docs/prd-marked-script.md, step 1). Every change
 * is saved as it's made.
 */
export function ScriptScreen({ id, home = "/green-room", sample }: { id: string; home?: string; sample?: Sample }) {
  const router = useRouter();
  const back = `${home}/prep`;
  // undefined while it loads, null for a new one.
  const [script, setScript] = useState<Script | null | undefined | "error">(sample ? sample.script : undefined);
  const [editing, setEditing] = useState(false);
  const [part, setPart] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [marking, setMarking] = useState<Marking>("no");
  const [saveFailed, setSaveFailed] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [gone, setGone] = useState(false);
  const isNew = useRef(!sample?.script); // nothing saved with this id yet
  const here = useRef(true); // false once they've left this page
  const draft = useRef<string | null>(null); // where a new script's words are kept until it's saved

  useEffect(() => {
    if (sample) return;
    let on = true;
    void loadScript(id).then(
      (s) => {
        if (!on) return;
        isNew.current = s === null;
        setScript(s);
      },
      () => on && setScript("error"),
    );
    return () => void (on = false);
  }, [id, sample]);

  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);

  // One save at a time and in order, so an older one can't land last.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef<Script | null>(null);
  function save(next: Script): Promise<boolean> {
    setScript(next);
    latest.current = next;
    const done = queue.current.then(async () => {
      const got = sample ? "saved" : await saveScript(next, isNew.current);
      if (got === "saved" && isNew.current) {
        isNew.current = false;
        if (draft.current) writeDraft(draft.current, null);
      }
      if (got === "gone") setGone(true);
      if (latest.current === next) setSaveFailed(got === "failed");
      return got === "saved";
    });
    queue.current = done;
    return done;
  }

  async function mark(s: Script, which: number) {
    const range = partsOf(s.phrases)[which];
    if (!range) return;
    setOpen(null);
    setMarking("asking");
    const got = await (sample?.marks ?? askForMarks)(s.phrases.slice(...range).map((p) => p.text));
    if ("error" in got) return setMarking(got);
    setMarking("no");
    if (!here.current && !sample) {
      // They left while it was marking, and may have changed or deleted the script since.
      const now = await loadScript(id).catch(() => null);
      if (JSON.stringify(now) !== JSON.stringify(s)) return;
    }
    setShowKey(true);
    void save({ ...s, phrases: applyMarks(s.phrases, range, got.marks) });
  }

  if (script === undefined) return <main className="min-h-dvh" />;
  if (script === "error")
    return (
      <Shell back={back}>
        <p className="pt-6 text-[15px] leading-normal text-ink-2">Couldn’t load this script. Check your connection and open it again.</p>
      </Shell>
    );

  if (gone)
    return (
      <Shell back={back}>
        <p className="pt-6 text-[15px] leading-normal text-ink-2">This script was deleted, so your last change isn’t saved.</p>
      </Shell>
    );

  if (!script || editing)
    return (
      <Editor
        draft={draft}
        sample={!!sample}
        id={id}
        script={script}
        back={back}
        onCancel={script ? () => setEditing(false) : undefined}
        onSave={async (s, ask) => {
          const ok = await save(s);
          if (!ok) return false;
          setEditing(false);
          setOpen(null);
          setPart(0);
          setMarking("no");
          if (ask) void mark(s, 0);
          return true;
        }}
      />
    );

  const parts = partsOf(script.phrases);
  const at = Math.min(part, parts.length - 1);
  const [from, to] = parts[at] ?? [0, 0];
  const shown = script.phrases.slice(from, to);
  const marked = shown.some(isMarked);
  const words = shown.reduce((n, p) => n + wordCount(p.text), 0);
  const busy = marking === "asking";
  const chosen = open !== null ? script.phrases[open] : null;
  const change = (p: Phrase) => void save({ ...script, phrases: script.phrases.map((old, i) => (i === open ? p : old)) });

  return (
    <Shell back={back}>
      <h1 className="pt-3 font-display text-[26px] font-medium leading-[1.15] break-words">{script.title}</h1>
      <div className="flex items-center justify-between gap-3 pt-1">
        <p className="text-[13px] text-ink-2">
          {words} words · {readingTime(words)}
        </p>
        <button type="button" disabled={busy} onClick={() => setEditing(true)} className="-mr-2 min-h-11 px-2 text-[13px] font-medium underline underline-offset-[3px] disabled:opacity-50">
          Edit words
        </button>
      </div>
      {parts.length > 1 && (
        <div role="group" aria-label="Parts, up to 5 minutes each" className="flex flex-wrap gap-2 pb-3">
          {parts.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={i === at}
              disabled={busy}
              onClick={() => {
                setPart(i);
                setOpen(null);
                setMarking("no");
              }}
              className={`h-11 rounded-full border px-4 text-sm font-medium ${i === at ? "border-ink bg-ink text-on-ink" : "border-line-strong bg-card"}`}
            >
              Part {i + 1}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite" className="flex flex-col gap-3">
        {busy && <p className="pt-2 text-[15px] leading-normal text-ink-2">Finding the moments that matter…</p>}
        {typeof marking === "object" && <Banner tone="error">{marking.error}</Banner>}
        {saveFailed && (
          <Banner tone="error" action={<button type="button" onClick={() => void save(script)}>Save again</button>}>
            Your last change isn’t saved.
          </Banner>
        )}
      </div>
      {marked && !busy && <CueKey open={showKey} onToggle={setShowKey} />}
      <ul className={`flex flex-col pt-4 ${busy ? "animate-pulse opacity-60 motion-reduce:animate-none" : ""}`}>
        {shown.map((p, i) => (
          <MarkedPhrase key={from + i} phrase={p} open={open === from + i} disabled={busy} onOpen={() => setOpen(open === from + i ? null : from + i)} />
        ))}
      </ul>
      {!busy && <p className="pt-2 text-[13px] leading-[1.4] text-ink-2">Tap a phrase to {marked ? "see why it’s marked, or change it" : "mark it yourself"}.</p>}
      <div className="flex-1" />
      {/* Room for the panel, so it never hides the last phrase. */}
      <div className={`flex flex-col gap-2.5 pt-6 ${chosen ? "pb-[385px]" : ""}`}>
        <Button variant={marked ? "ghost" : "primary"} disabled={busy} onClick={() => void mark(script, at)}>
          {marked ? "Mark it again" : parts.length > 1 ? `Mark part ${at + 1}` : "Mark my script"}
        </Button>
        {marked && <p className="text-center text-xs leading-[1.4] text-ink-2">This replaces the marks {parts.length > 1 ? "on this part" : "you see now"}.</p>}
        <Delete
          disabled={busy}
          onDelete={async () => {
            await queue.current; // a save still on its way would bring it back
            if (!sample && !(await deleteScript(id))) return false;
            router.replace(back);
            return true;
          }}
        />
      </div>
      {chosen && open !== null && <CuePanel key={open} phrase={chosen} last={open === script.phrases.length - 1} onChange={change} onClose={() => setOpen(null)} />}
    </Shell>
  );
}

function Shell({ back, children }: { back: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col px-5 pt-[46px] pb-7">
      <div className="-ml-2.5">
        <BackLink href={back} />
      </div>
      {children}
    </main>
  );
}

type EditorProps = {
  id: string;
  script: Script | null;
  back: string;
  draft: React.RefObject<string | null>;
  sample: boolean;
  onSave: (s: Script, ask: boolean) => Promise<boolean>;
  onCancel?: () => void;
};

function Editor({ id, script, back, draft, sample, onSave, onCancel }: EditorProps) {
  const [title, setTitle] = useState(script?.title ?? "");
  const [body, setBody] = useState(script?.body ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const words = wordCount(body);
  const tooLong = words > MAX_WORDS || body.length > MAX_CHARS;

  // A new script starts with what they typed last time and didn't save.
  const adding = !script;
  useEffect(() => {
    if (!adding) return;
    let on = true;
    void (sample ? Promise.resolve("micdrop-script-draft:sample") : draftKey()).then(
      (key) => {
        if (!on || !key) return;
        draft.current = key;
        const kept = readDraft(key);
        if (!kept) return;
        setTitle((t) => t || kept.title);
        setBody((b) => b || kept.body);
      },
      () => {}, // no draft, then
    );
    return () => void (on = false);
  }, [adding, sample, draft]);
  const keep = (d: { title: string; body: string }) => {
    if (adding && draft.current) writeDraft(draft.current, d);
  };

  async function submit(ask: boolean) {
    if (!words) return setError("Add your script first.");
    if (tooLong) return;
    const fresh = phrasesOf(body);
    setSaving(true);
    const ok = await onSave({ id, title: title.trim() || titleFrom(body), body, phrases: script ? keepMarks(script.phrases, fresh) : fresh }, ask);
    if (ok) return;
    setSaving(false);
    setError("Couldn’t save it. Check your connection and try again. Your words are still here.");
  }

  return (
    <Shell back={back}>
      <h1 className="pt-3 font-display text-[26px] font-medium leading-[1.15]">{script ? "Edit your words" : "Add your script"}</h1>
      {!script && <p className="pt-1.5 text-[15px] leading-normal text-ink-2">We’ll mark where to pause, slow down or lift your voice.</p>}
      <form
        className="flex flex-1 flex-col gap-4 pt-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit(!script);
        }}
      >
        <label className="flex flex-col gap-1.5 text-[13px] font-medium">
          Its name
          <input value={title} onChange={(e) => {
              setTitle(e.target.value);
              keep({ title: e.target.value, body });
            }}
            maxLength={TITLE_MAX} placeholder="Opening for Friday’s pitch" className="h-12 w-full min-w-0 rounded-xl border border-line-strong bg-card px-3.5 text-base font-normal placeholder:text-ink-2/70" />
        </label>
        <label className="flex flex-1 flex-col gap-1.5 text-[13px] font-medium">
          Your words
          <textarea
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              keep({ title, body: e.target.value });
              setError("");
            }}
            aria-describedby="script-count"
            aria-invalid={tooLong || !!error || undefined}
            placeholder="Paste or type what you’re going to say, the way you’d say it."
            className="min-h-[240px] w-full flex-1 resize-none rounded-xl border border-line-strong bg-card p-3.5 text-base leading-[1.5] font-normal placeholder:text-ink-2/70"
          />
        </label>
        <p id="script-count" className={`-mt-2 text-[13px] leading-[1.4] ${tooLong ? "text-error" : "text-ink-2"}`}>
          {tooLong
            ? `That’s too long: ${words.toLocaleString("en-IN")} words. The most is ${MAX_WORDS.toLocaleString("en-IN")}, about 25 minutes.`
            : `${words.toLocaleString("en-IN")} ${words === 1 ? "word" : "words"}${words ? ` · ${readingTime(words)}` : ""}${script ? ". Phrases you don’t change keep their marks." : ""}`}
        </p>
        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}
        <div className="flex flex-col gap-2.5">
          <Button type="submit" disabled={saving || tooLong}>
            {script ? "Save" : "Mark my script"}
          </Button>
          {onCancel ? (
            <Button variant="ghost" disabled={saving} onClick={onCancel}>
              Cancel
            </Button>
          ) : (
            <Button variant="ghost" disabled={saving || tooLong} onClick={() => void submit(false)}>
              I’ll mark it myself
            </Button>
          )}
          {!script && <p className="text-center text-xs leading-[1.4] text-ink-2">Only you can see it. To mark it, we send the words to Groq, an AI service.</p>}
        </div>
      </form>
    </Shell>
  );
}

function Delete({ disabled, onDelete }: { disabled: boolean; onDelete: () => Promise<boolean> }) {
  const [step, setStep] = useState<"idle" | "sure" | "busy" | "failed">("idle");
  if (step === "idle")
    return (
      <Button variant="text" className="self-center" disabled={disabled} onClick={() => setStep("sure")}>
        Delete this script
      </Button>
    );
  return (
    <div role="group" aria-label="Delete this script?" className="flex flex-col gap-2.5 rounded-2xl border border-line bg-card p-4">
      <p aria-live="polite" className="text-[15px] leading-normal">
        {step === "failed" ? "Couldn’t delete it. Check your connection and try again." : "Delete this script and its marks? You can’t undo this."}
      </p>
      <div className="flex gap-2.5">
        <Button variant="ghost" disabled={step === "busy"} onClick={() => setStep("idle")}>
          Keep it
        </Button>
        <Button
          disabled={disabled || step === "busy"}
          onClick={async () => {
            setStep("busy");
            if (!(await onDelete().catch(() => false))) setStep("failed");
          }}
        >
          Delete
        </Button>
      </div>
    </div>
  );
}
