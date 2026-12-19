# Mic Drop · design handoff v2 (Encore)

18 Dec 2026. This replaces v1. `docs/ui-spec.md` is still the source for metrics, scoring and copy tone, but **the product flow below overrides the spec** where they differ (the spec predates the Stage redesign).

## What changed since the spec

1. **The daily practice is one exercise, nothing else.** Each day you do the exercise for this week's focus metric (for Melody: Siren, 1 min). Pass it and the day is done. There is no separate daily 90 s take any more.
2. **A weekly Performance replaces the daily take.** Once a week you pull a rope on the Stage screen: curtains close, a title card shows, curtains open on a lit stage with a tall stand-up mic, and you talk for 3 to 5 minutes on a prompt. The Performance is what gets the full five-metric Scorecard.
3. **Four tabs:** Stage (home), Dashboard, Green Room, Profile. Settings moves into Profile. Green Room (list of all exercises) and Profile (streak, settings) are **not designed yet**: build them as simple placeholder screens.
4. **Light theme only** (Encore). Ink primary buttons. Yellow only on the record/mic button and streak flame.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | Gallery of every screen, grouped. Open in a browser |
| `screens/*.html` | Current screens, static HTML at 390 wide (taller ones are scroll views) |
| `screens/_superseded/` | Old Home, Progress and daily Record screens. Reference only, do not build |
| `tokens.css` / `tokens.json` | All colours (incl. stage illustration), type, spacing, radius, motion |

The screen HTML uses inline styles so each file is exact. Treat it as a visual spec: rebuild as React components using `tokens.css`, match pixel for pixel. Inline SVGs (curtains, valance, floor, mic stand, charts) can be lifted into components directly.

## Screens to build

| Route | Screens | Notes |
| --- | --- | --- |
| `/` Stage | Stage-Today, Stage-Quote, Stage-Done, Stage-PerfDone | Quote at top, focus + exercise card with one yellow mic, weekly graph card, rope lever top right, short floor strip |
| `/performance` | Perf-1-Closing → Perf-2-Closed → Perf-3-Opening → Perf-4-Ready → Perf-5-Live → Perf-6-Bow | One route with phases; see animation spec. Perf-4b-Dim is an alternative lighting, not needed for v1 |
| `/exercise/[id]` | Exercise-Intro, Exercise-Recording, Exercise-Pass, Exercise-Fail | The mic on Stage opens this. A pass marks the day done |
| `/scorecard/[id]` | Scorecard-Full, -Transcript, -Noisy, -Partial, -Audio-States, -Failed, -First | Shown after a Performance (and after the onboarding baseline) |
| `/dashboard` | Dash-Full, Dash-Early, Dash-Tapped | Strongest, Weakest, the rest low to high, Overall. Weekly averages, last 4 weeks |
| `/signin`, `/onboarding/*` | Onb-1 … Onb-6b, Edge-LinkExpired | Baseline take still uses the record layout (Onb-5) |
| `/green-room` | placeholder | List of exercises later (Siren for Melody, etc.) |
| `/profile` | placeholder + Settings | Streak lives here only. Settings content as in `Settings.html` |
| any | Edge-MicBlocked, Edge-Offline, Edge-SlowAnalysis, Edge-TooShort, Edge-Banners | Shared error and banner patterns |

Bottom nav on all tab screens: Stage, Dashboard, Green Room, Profile (see Stage-Today). Hidden during exercise recording and the whole Performance.

## Stage screen details

- **Quote:** one per day. Mostly Mic Drop's own lines; sometimes a short quote from an author whose work is out of copyright, with attribution (Stage-Quote). Serif italic.
- **Focus card:** "This week's focus · Day 3 of 7", metric name, "Started at 2 · now 3 / 5", coral progress bar for the week. Below a hairline: today's exercise (name, duration, one-line instruction) and the 72 px yellow mic labelled "Start" → `/exercise/[id]`. Done state: "Siren passed", result, green tick "Done today" → exercise result.
- **Graph card:** focus metric score per day this week (Mon to Sun), future days as grey dots.
- **Rope lever:** gold rope from the top edge on the right, tassel, vertical label "Pull · performance". Tap or drag down starts the Performance. Once this week's performance is done, rope turns grey and reads "Done this week" (Stage-PerfDone) and is disabled until Monday.
- **No curtains on the Stage screen.** Curtains appear only when the Performance starts.

## Performance animation spec

Reference: the clickable prototype on the design canvas, and frames Perf-1 to Perf-4. Sequence after pulling the rope:

| Phase | What happens | Duration |
| --- | --- | --- |
| closing | Rope extends; two velvet curtain panels slide in from the sides to meet in the middle; top valance drops in from above; Stage content fades out | 550 ms, ease `cubic-bezier(0.4,0,0.2,1)` |
| closed | Gold-framed title card: "Tonight / Aditya, live / Week 3 performance · 3 to 5 min" | hold ~600 to 1100 ms |
| opening | Curtains slide back to the sides and become tied-back drapes with gold tie-backs; perspective wooden floor and spotlight cone fade in; mic stand rises from below | 800 ms curtains, 900 ms stand `cubic-bezier(0.2,0.8,0.2,1)` |
| live UI | Close button, timer ("Aim for 3 to 5 min"), prompt card, yellow record button fade in | 300 ms |

Leaving (close button): reverse via closed, then back to Stage. `prefers-reduced-motion`: skip straight to the end state, no movement. The record button pulse while live is the only looping animation.

## Streak moment (#79)

After today's first passing exercise (any exercise; the streak counts a day once), a full screen on paper: a green-tint circle with a tick, "N-day streak", and "Done for today. See you tomorrow." ("Day one. Same time tomorrow?" on day 1). It goes back to Stage on its own; a tap goes sooner. A second pass the same day shows the normal result. The streak is never shown on Stage; it stays on Profile.

| Part | What happens | Timing |
|---|---|---|
| tick | The tick draws itself | 490 ms, `cubic-bezier(0.2,0.8,0.2,1)` |
| streak | The streak line rises 6 px and fades in | 280 ms from 420 ms, same ease |
| hold | Then back to Stage | 2200 ms from the start |

`prefers-reduced-motion`: the tick and the streak are simply there, with the same 2200 ms hold.

Performance recording: 3 to 5 min, "LIVE" chip, level meter under the prompt, timer turns to "In range at 3:00". Finish → Perf-6-Bow ("Encore!", Score my performance / Take it again) → waiting state → Scorecard.

## Dashboard details

- Cards in this order: **Strongest** (green eyebrow, star), **Weakest** (coral border, "Weakest · this week's focus", button "Practise in the Green Room"), **The rest, low to high** (one compact card each; Tonality keeps the violet Judgement badge), **Overall** (bar per week with that week's performance score under it).
- Every metric card: weekly-average line chart for the last 4 weeks, y-axis auto-scaled to the card's own range with a small "Score x to y" label, latest point filled, "up 0.9 in 4 weeks" delta, one serif line on Strongest and Weakest.
- Tap a point: dark tooltip "30 Nov · 3.6" (Dash-Tapped). First week: one dot per card plus an info banner (Dash-Early).

## Shared components

Score bars (5 rising bars + number), metric row, weakest card, Measured / Judgement badges, Tonality row, agree / disagree thumbs, word choice card (dashed, "Not scored"), transcript, audio player, pitch line, record button (idle, recording, disabled, processing), level meter, banners, buttons (ink primary, ghost, text), bottom nav (4 tabs), weekly line chart, stage pieces (valance, curtain panel, tied-back curtain, floor strip, perspective floor, mic stand, rope lever, title card). See v1 notes in each screen; states are drawn on the canvas.

## Decisions and assumptions (confirm with Aditya if unsure)

1. Light theme only; ink primary buttons; yellow only for record/mic and streak.
2. Score bars, not dots. Weakest metric expands in place on the Scorecard.
3. The exercise gives a pass/fail result screen, not a Scorecard. The Performance gives the full Scorecard. *(Assumption: not yet confirmed.)*
4. Performance: once a week, 3 to 5 min, prompt from the workbook list, shuffle allowed before going live.
5. Streak shows only on Profile.
6. Green Room and Profile are placeholders in v1.

## Accessibility

Text 4.5:1 minimum (ratios in `tokens.css`); never colour alone; 44 px tap targets; the rope lever is a real `<button>` with an `aria-label` and also works by tap, not only drag; charts have `aria-label` summaries; respect `prefers-reduced-motion`.
