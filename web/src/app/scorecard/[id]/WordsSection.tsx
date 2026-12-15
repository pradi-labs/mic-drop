"use client";

import { useState } from "react";
import { fillerCount, hedgeCount, type Transcript as TranscriptData, type WordChoice } from "@/lib/scorecard/words";
import { Transcript } from "./Transcript";
import { WordChoiceCard } from "./WordChoiceCard";

// The scorecard's words (#26): the Word choice card and the transcript share one state, so
// tapping an overused word opens the transcript with that word highlighted.
export function WordsSection({
  transcript,
  wordChoice,
  pauseAfter,
}: {
  transcript: TranscriptData | null;
  wordChoice: WordChoice | null;
  pauseAfter: number[];
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const hasWords = (transcript?.words.length ?? 0) > 0;
  const showCard = wordChoice != null && wordChoice.words > 0;
  if (!hasWords && !showCard) return null;

  const fillers = transcript ? fillerCount(transcript) : 0;
  const hedges = hedgeCount(wordChoice);
  const summary = [plural(fillers, "filler"), plural(hedges, "hedge")].join(", ");

  return (
    <div className="mt-3 flex flex-col gap-5">
      {showCard && (
        <WordChoiceCard
          wordChoice={wordChoice}
          picked={picked}
          onPick={(w) => {
            const next = picked === w ? null : w;
            setPicked(next);
            if (next) setOpen(true);
          }}
        />
      )}
      {hasWords && transcript && (
        <Transcript
          transcript={transcript}
          wordChoice={wordChoice}
          pauseAfter={new Set(pauseAfter)}
          picked={picked}
          open={open}
          onToggle={() => setOpen((o) => !o)}
          summary={summary}
        />
      )}
    </div>
  );
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
