# PRD: Marked script, for Plan my prep

26 Dec 2026 · Aditya · Reviewed by Prashasti

## Summary

Add your script to **Plan my prep**, and Mic Drop marks how to say it: where to raise or drop your pitch, get louder or quieter, speed up or slow down, and pause. Then you practise with the marks on screen, and we score how many you hit.

## Problem

Someone with an interview or a talk coming up usually has the words ready. What they don't know is how to say them, so the important line sounds like every other line.

Plan my prep doesn't help with that yet. It takes the talk's name, date and length, and gives a countdown plan, but it never sees the words. Our exercises train one skill at a time on our text, not the person's own.

## Goals

- Turn a person's own script into one they can perform, without knowing any voice terms.
- Tell them which cues they hit and which they missed, line by line.
- Stay on free plans.

**Not in the first version**
- Rewriting the script. We only mark it.
- Following along word by word, or feedback while they speak. That needs live speech recognition, which our free plan doesn't have.
- Playing an example of how each line should sound.
- Scanned PDFs, Word files and slides.
- Sharing a script with someone else.

## How it works

1. **Add the script.** From Plan my prep, paste it, type it or upload a PDF. PDF text opens in the same box, so mistakes can be fixed first.
2. **Get it marked.** AI picks the moments that matter and adds the cues.
3. **Change the marks.** Tap a mark to see its name and why it's there, such as "This is your main point, let it land." Change it or remove it. Tap a plain phrase to add one.
4. **Practise.** The marked script stays on screen while recording.
5. **See the score.** Cues hit, cues missed, and one thing to fix next. Then try again.

If the person has a talk planned, its run-through and dress rehearsal open the marked script. A script also works without a planned talk.

## The marks

![Seven cue symbols, and a sample script with the symbols above the phrases they apply to](images/marked-script.png)

- The symbol sits above the start of the phrase, and the underline shows how far it applies.
- Pauses sit between phrases.
- The sample shows every cue in five lines. A real script would have far fewer.
- **At most two cues on a phrase, and never two that clash** (louder and quieter). Pauses don't count towards the two.
- **Most lines have no cue.** If everything is marked, nothing stands out.
- Each symbol has its own shape, so colour is never the only difference. Screen readers get the name.
- A short key shows before the first practice.

**Volume is the size of the words**, not a symbol: bigger for louder, smaller for quieter. The two volume symbols in the picture were too alike.

## Scoring

We line up what they said with the script, using the time of each word in the transcript. Then each marked phrase is compared with **the speaker's own average in that take**, so a naturally quiet or deep voice isn't marked down.

| Cue | Counts as hit when the phrase is |
|---|---|
| Pitch up or down | 1.5 semitones above or below their average |
| Louder or quieter | 3 dB above or below their average |
| Faster or slower | 15% above or below their usual pace: syllables a second, with silences taken out, against the median phrase |
| Pause | followed by at least 0.8 seconds of silence, as in the Pause score |

**Apart from the pause, these numbers are guesses.** We tune them on real takes before anyone else sees a score.

- **Score out of 10:** cues hit, out of the cues we could check. Pitch, volume, pace and pauses also get their own results.
- **Lines we can't find in the transcript** show as "not heard" and aren't scored. We say we couldn't hear the line, not that they skipped it.
- **No score** if we heard less than half of the marked phrases, or could check fewer than 3 cues. We say why and ask them to try again.
- **Very short phrases** (under 5 words) can't be measured reliably for pace, so the AI doesn't put pace cues on them.

## Rules and limits

- **5 minutes a take**, our recording limit. That's about 700 words, so longer scripts are split into sections, each marked, practised and scored on its own.
- **The words never change.** The AI returns only positions and cues, and the server drops any mark that doesn't fit the script or breaks the rules above.
- **The script is only text to mark.** Instructions written inside it are ignored.
- **If marking fails or the daily limit is used up,** the script is still saved. They can add marks by hand or try again later.
- **15 markings a person in any 24 hours**, so one person can't use up the shared AI limit. A part counts as one, and the longest script has five.
- **English only** at first.

## Privacy

- Scripts can be personal, so they're saved to the person's private account, and only they can open them.
- They can delete a script at any time, along with its practice scores.
- The text goes to Groq for marking. We say so on the screen before they send it.
- PDFs are read on the phone and never uploaded.

## What we'd build with

| Part | Plan |
|---|---|
| Marking | The Groq models we already use for Tonality, with a fixed answer format |
| Scoring | The pitch, loudness, pace and silence measurements we already have, plus new code to line up the words |
| Saving | A new table for scripts and marks, private to each person, and a new recording kind for these takes |
| PDF | A reader that runs in the browser |

**Free limits:** marking shares its daily allowance with Tonality, which is 200,000 tokens a day on each of our two models. That's fine for the two of us, but Tonality alone goes past it near 100 users. We mark a script once, and only again when the person asks.

## Build order

1. **Mark:** paste or type a script, get it marked, change the marks, save it.
2. **Practise and score.**
3. **PDF upload.**

Each step is its own PR and works without the next one. The screens get designed before step 1.

## How we'll know it works

With two users we can't learn much from usage numbers, so we check these ourselves:

- On three real scripts each, we'd keep at least 4 of every 5 marks the AI adds.
- Reading a script flat scores low, and reading it with the cues scores clearly higher.
- By the third take of the same script, we hit more cues than on the first.
- We can read the symbols while speaking, without stopping to work them out.

## Decisions

Made in Prashasti's review.

| # | Question | Decision |
|---|---|---|
| 1 | Do practice scores change the Dashboard or the weekly focus? | No. They stay with the script. |
| 2 | Does practising a script count for the streak? | Not in the first version. |
| 3 | Are the seven symbols clear? | Volume became the size of the words. The slower symbol still needs a look on a phone. |
| 4 | Are the scoring numbers a fair start? | Pitch and volume, yes. Pace is measured in syllables, without silences, against the median. Then we tune all of them on our own takes. |
| 5 | Is English only fine for the first version? | Yes. Hindi and Hinglish come later. |
