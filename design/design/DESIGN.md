# Mic Drop · design handoff (Encore)

12 Dec 2026. Read `docs/ui-spec.md` first: it is the source of truth for behaviour, states and copy tone. This folder is the source of truth for **how it looks**. Where they disagree, the "Decisions" list below wins on looks; the spec wins on behaviour.

## What's here

| Path | What it is |
| --- | --- |
| `index.html` | Gallery of every screen. Open it in a browser |
| `screens/*.html` | 38 screens, one static HTML file each, at 390 × 844 (Scorecard-Full is 1600 tall, Scorecard-Transcript 1120, Settings 900: these are scroll views). Main buttons link between screens |
| `screens/Design-System.html` | The Encore board: colours with contrast ratios, type scale, components |
| `tokens.css` | Every colour, font, size, space, radius and motion value as CSS variables |
| `tokens.json` | The same values as JSON, for a Tailwind config |

The screen HTML uses inline styles so each file is exact and self-contained. **Treat it as a visual spec, not code to copy**: rebuild it as React components using `tokens.css`, and match the screens pixel for pixel.

## Look and feel

Light and quiet: warm paper background, white cards, 1 px hairlines, no shadows. Colour appears only where it means something:

- **Ink** (#1C1A20) for all primary buttons and text.
- **Yellow** only on the Record button and the streak flame. Never on buttons, never on the Scorecard.
- **Coral** only for the weakest metric and this week's focus: a 1 px border, the score bars, the pitch line, the "Weakest" label. Never for errors.
- **Violet** only for judgement: Tonality's outlined "Judgement" badge, its bars and its quote, and hedge highlights in the transcript.
- **Green** only for "went up" and "passed".
- **Red** (#C21E3A) only for errors, always with an icon.

Fonts: **Archivo 500** for headings and big numbers, **Instrument Sans** for body, **Instrument Serif italic** for the one playful line per screen (the "friend in the front row"). Numbers always use `tabular-nums`.

## Shared components (build these first)

| Component | Notes and states | See |
| --- | --- | --- |
| Score bars | Five rising bars, 4 px wide, heights 6/9/12/15/18, gap 3, always with the number. Ink normally, coral when weakest, violet on Tonality. On reveal they fill bottom up, 80 ms apart; static under reduced motion | Scorecard-Full |
| Metric row | Name (Archivo 16), value + "MEASURED" caption, bars on the right, hairline on top. States: normal, expanded (inset panel: "A 5 looks like", key moment), faded (noisy room, 55% opacity), unavailable ("No score" + reason), votes up/down | Scorecard-Full, -Partial, -Noisy |
| Weakest card | White card, 1 px coral border, radius 16. Eyebrow "Weakest · this week's focus", 40 px value, pitch line, serif line, ink "Fix it: Siren, 1 min" button. Expanded **in place** (rows keep their fixed order) | Scorecard-Full |
| Basis badge | "Measured": plain uppercase caption, no border. "Judgement": violet outlined pill with a bulb icon. Tapping either opens a one-line explainer (not drawn yet: use a small popover) | Scorecard-Full |
| Tonality row | Judgement badge, violet bars, quote in violet serif italic, no measured number. State "Back tomorrow" | Scorecard-Full, -Partial |
| Agree / disagree | Thumbs up and down, 44 px targets, quiet grey. Pressed: muted fill, ink icon, `aria-pressed` | Scorecard-Full |
| Word choice card | Dashed border, no fill, "Not scored" so it never reads as a sixth score. Variety / Hedges / Vague stats, overused-word chips (tap: yellow highlight in transcript), note that 1 or 2 hedges is fine. States: clean, too short, word tapped | Scorecard-Full, -Transcript |
| Transcript | Collapsed row with counts; open: legend, fillers coral tint (with Beta tag), hedges violet tint, pauses as small grey pills, tapped word yellow | Scorecard-Transcript |
| Audio player | Ink play button, scrub bar, times, "Save a copy". States: paused, playing, on another device, deleted | Scorecard-Audio-States |
| Pitch line | Line around a dashed average. Coral on Scorecard, green on a passed exercise, ink while recording. Target zones in green tint above and below | Exercise-*, Scorecard-Full |
| Record button | 88 px yellow circle. Idle: mic icon. Recording: ink stop square + soft yellow ring (the only looping animation). Disabled: grey. Processing: spinner | Record-*, Edge-MicBlocked |
| Level meter | Full-width band, 160 px tall, 44 thin bars. Silent, speaking, too quiet, clipping (coral tips). Later becomes a live pitch line, so keep the slot | Record-*, Edge-Banners |
| Recording timer | Archivo 20, tabular. Grey under minimum, ink in range, caption under it ("In range · 60 to 120 s") | Record-* |
| Streak | Flame (yellow fill) + "6-day streak", 7 day circles: done = ink with check, today done = yellow with check, today pending = dashed, future = outline | Home-* |
| Focus card | Coral eyebrow, metric name, start → now, 7-day progress bar in coral, serif line | Home-* |
| Exercise card | White card: eyebrow, name + duration, one-line instruction, ink Start | Home-Today |
| Banner | Info (white), warning (yellow tint), error (red tint), offline (grey), icon + text + optional action link | Edge-Banners |
| Bottom nav | Home, Record, Progress. White, hairline top, 84 px with home-indicator room. Active = ink + dot. Hidden while recording. Settings is the gear on Home | Home-*, Progress |
| Buttons | 52 px pill. Primary = ink, white text. Ghost = white with border. Text link = underlined | everywhere |
| Onboarding progress | 5 segments, 3 px, ink for done | Onb-* |

## Screen map

| Route (suggested) | Screens |
| --- | --- |
| `/signin` | Onb-1-SignIn, Onb-1b-CheckEmail, Edge-LinkExpired |
| `/onboarding/words` | Onb-2-Words |
| `/onboarding/mic` | Onb-3-MicCheck, Onb-3b-MicDenied |
| `/onboarding/install` (iPhone Safari only) | Onb-4-HomeScreen |
| `/onboarding/baseline` | Onb-5-Baseline, then Onb-6-Waiting, then Onb-6b-FirstScorecard |
| `/` Home | Home-Today, Home-Done, Home-Day7, Home-StreakBroken, Edge-Offline |
| `/record` | Record-Ready, Record-Recording, Record-TooShort (sheet), Record-Stopped, Edge-TooShort, Edge-MicBlocked |
| `/analysing` | Onb-6-Waiting (progressing), Edge-SlowAnalysis |
| `/scorecard/[id]` | Scorecard-Full, -Transcript, -First, -Noisy, -Partial, -Audio-States, -Failed |
| `/exercise/[id]` | Exercise-Intro, Exercise-Recording, Exercise-Pass, Exercise-Fail |
| `/progress` | Progress, Progress-History (scrolled), Progress-Empty |
| `/settings` | Settings |

Laptop: centre the phone layout in a 480 px column (spec). No separate desktop design.

## Decisions (differ from or fill gaps in the spec)

1. **Light mode is the default and only mode for v1**, instead of the spec's dark stage. Palette above replaces the spec's.
2. **Primary buttons are ink, not yellow.** Yellow is reserved for the Record button and streak.
3. **Score bars instead of score dots**, always with the number.
4. **Scorecard leads with nothing loud**: overall score is small at top right; the weakest metric is the only coloured card and expands in place.
5. **One playful line per screen**, in serif italic, always next to the plain number.
6. **Hedges and vague words share one violet highlight** in the transcript; fillers are coral with a Beta tag; a tapped word is yellow.
7. Errors use a deeper red (#C21E3A) plus an icon so they never look like coral.
8. Reminder time shows "Coming soon" in Settings.
9. Not yet designed in detail: the basis-badge explainer popover and the tap-to-expand animation. Use a simple popover and a 200 ms height transition.

## Accessibility checklist

- All text pairs pass 4.5:1 (ratios in `tokens.css`). Coral and violet text use the darker `-text` shades.
- Never colour alone: "Weakest" label, "Judgement" word, "Not scored" label, icons on errors.
- Tap targets 44 px minimum; Record button 88 px.
- Score bars carry the number visually and in `aria-label` ("Melody, 2 out of 5").
- Respect `prefers-reduced-motion`: no fill animation, no recording pulse.
- Prompts and scripts at 26 px.
