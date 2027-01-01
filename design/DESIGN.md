# Mic Drop · design handoff v2 (Encore)

18 Dec 2026. This replaces v1. `docs/ui-spec.md` is still the source for metrics, scoring and copy tone, but **the product flow below overrides the spec** where they differ (the spec predates the Stage redesign).

## What changed since the spec

1. **The daily practice is one exercise, nothing else.** Each day you do the exercise for this week's focus metric (for Melody: Siren, 3 min). Pass it and the day is done. There is no separate daily 90 s take any more.
2. **A weekly Performance replaces the daily take.** Once a week you pull a rope on the Stage screen: curtains close, a title card shows, curtains open on the speaker's view (the audience ahead, a mic in front of you), and you talk for 3 to 5 minutes on a prompt. The Performance is what gets the full five-metric Scorecard.
3. **Four tabs:** Stage (home), Dashboard, Green Room, Profile. Settings moves into Profile. Green Room (every exercise you can play, #82, #136) has its own design, below. Profile (#142) has none either: its layout is below.
4. **Light theme only** (Encore). Ink primary buttons. Yellow only on the record/mic button and the streak's clapperboard.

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
| `/` Stage | Stage-Today, Stage-Quote, Stage-Done, Stage-PerfDone | Tongue twister at top, focus + exercise card with one yellow mic, weekly graph card, rope lever top right, no floor |
| `/performance` | Perf-1-Closing → Perf-2-Closed → Perf-3-Opening → Perf-4-Ready → Perf-5-Live → Perf-6-Applause → Perf-7-Bravo | One route with phases; see animation spec and the applause moment. Then the Dashboard. Perf-4b-Dim is an alternative lighting, not needed for v1 |
| `/exercise/[id]` | Exercise-Intro, Exercise-Recording, Exercise-Pass, Exercise-Fail | The mic on Stage opens this. A pass marks the day done |
| `/scorecard/[id]` | Scorecard-Full, -Transcript, -Noisy, -Partial, -Audio-States, -Failed, -First | Shown after a Performance (and after the onboarding baseline) |
| `/dashboard` | Dash-Full, Dash-Early, Dash-Tapped | Strongest, Weakest, the rest low to high, Overall. Built around the latest Performance (#96); before the first one, weekly averages over the last 4 weeks |
| `/signin`, `/onboarding/*` | Onb-1 … Onb-6b, Edge-LinkExpired | Seven steps: sign in, your name, the three foundations, 5 words, mic check, home screen, first take. The name and the foundations have no frame: see Onboarding below. Baseline take still uses the record layout (Onb-5) |
| `/how-it-works` | none | The three foundations again, from Profile |
| `/exercise/R5-rush-and-land` | none (follows the exercise screens) | Rush and Land (#134, #143). A story on eight cards while recording, each marked fast or slow. **With the words:** the first 3 days of practice, a written story in plain text, 3 to 4 minutes (seven stories, one a day). **Your own story:** from the 4th day, only a topic and one reminder, 2 to 3 minutes (under 1:30 isn't sent). Its result is what you said, with the 3 big moments marked: green for one you slowed down for, yellow for one to slow down for next time; tap one to see why. A link under the record button switches between the two. The first time ever starts with a short example to read: fast text is tight and slanted, slow text is big and open. After that it opens on the day's story. The result shows a bar per card, before the streak moment |
| `/green-room` | none (follows the Dashboard's cards) | Every exercise, by metric, this week's focus first (#82). Exercises with the `green_room` flag open; the rest say "Coming soon". `/green-room#pause` goes to a section |
| `/profile` | placeholder + Settings | Streak lives here only. Settings content as in `Settings.html` |
| any | Edge-MicBlocked, Edge-Offline, Edge-SlowAnalysis, Edge-TooShort, Edge-Banners | Shared error and banner patterns |

Bottom nav on all tab screens: Stage, Dashboard, Green Room, Profile (see Stage-Today). Hidden during exercise recording and the whole Performance.

## Stage screen details

- **Tongue twister (#122, in place of the quote):** one per day, the same all day, from a list of 40 (`lib/stage/twisters.ts`): thirty of our own and ten traditional ones. Serif italic; the long ones are set smaller. "Today's tongue twister" under it.
- **Focus card:** "This week's focus · Day 3 of 7", metric name, "Started at 2 · now 3 / 10", "Your focus until it scores 8, or for 4 performances." (hidden when it started at 8 or more), coral progress bar for the week. Below a hairline: today's exercise (name, duration, one-line instruction) and the 72 px yellow mic labelled "Start" → `/exercise/[id]`. Done state: "Siren passed", result, green tick "Done today" → exercise result.
- **Graph card (#116):** the exercise's own number (Siren's semitones, Rush and Land's % slower) on each of the focus's 7 days, counted from the last Performance: each day's best try, against the goal. Not the 0 to 10 score. Future days as grey dots. "up 2.4 since Thu" on the right.
- **Rope lever:** gold rope from the top edge on the right, tassel, vertical label "Pull · performance". Tap or drag down starts the Performance. Once a Performance is done, the rope turns grey, reads "Next on Thu" (Stage-PerfDone) and is disabled until that day, 7 days after the Performance (#116).
- **No curtains on the Stage screen.** Curtains appear only when the Performance starts.
- **Stage has the same background as the other tabs** (`--color-paper`): no wall colour and no spotlight glow, unlike the screens in `design/screens`.

## Performance animation spec

Reference: the clickable prototype on the design canvas, and frames Perf-1 to Perf-4. Sequence after pulling the rope:

| Phase | What happens | Duration |
| --- | --- | --- |
| closing | Rope extends; two velvet curtain panels slide in from the sides to meet in the middle; top valance drops in from above; Stage content fades out | 550 ms, ease `cubic-bezier(0.4,0,0.2,1)` |
| closed | Gold-framed title card: "Tonight / Aditya, live / Week 3 performance · 3 to 5 min" | hold ~600 to 1100 ms |
| opening | "Curtains up."; the curtains slide back to the sides and become tied-back drapes with gold tie-backs, still reaching the bottom; the house is there behind them; the mic rises from below | 800 ms curtains, 900 ms mic `cubic-bezier(0.2,0.8,0.2,1)` |
| live UI | Close button, timer ("Aim for 3 to 5 min"), prompt card, yellow record button fade in | 300 ms |

**The speaker's view (#97, frames Perf-1 to Perf-5).** The Performance is seen from the stage, not from the audience:
- **the house ahead:** rows of the audience in the dark, rim-lit in gold, under a spotlight with its lamp and beam (`public/stage/house.svg`, from the design)
- **the stage at your feet:** dark boards from the stage's edge (240 px above the bottom), the edge lit gold with a glow, and a warm pool where you stand. While live, your level runs along the edge as a gold line
- **your mic, right in front of you, seen from behind:** a dark grille with a warm rim of light and a gold band, the stand going down out of the frame behind the record button
- **full-length drapes on both sides, and no floor:** closed, while opening and tied back, they run from the top to the bottom of the screen. The wooden floor is gone from Stage and the Performance, closing curtains included
- **smooth start (#119):** Stage's closing and reopening are CSS on `transform` and `opacity` only, and the panels wait off screen, so loading the Performance can't stall them. The rope goes on down from where you let go. The curtains cover the tab bar too
- **title card (#119):** eases in over 350 ms once the curtains meet, holds, and fades in 150 ms as they open; "Curtains up." fades in after it. Closed for 1100 ms in all
- **loading (#119):** between Stage and the Performance, either way, whatever is loading shows closed curtains (`KeepClosed`), never the logo screen or a blank page
- **the valance:** a flat 46 px velvet band with a gold line (`--gold-line`), on Stage's closing too
- **the controls on dark glass** (white at 10%, a white border at 18%, a 16 px blur): close, the timer pill (a red dot while live), the prompt card (one line while live), and "Tap to go live" under the record button
- **or a video (#93):** before going live, "Or upload a video" sits under "Tap to go live", in light text. A video's sound (up to 5 minutes, 400 MB) becomes the set and goes straight to the bow: the applause and "Bravo." if it's 30 s or more, the short-set note if not. It counts as the week's Performance. "Mic's switched off" offers it too
- **velvet:** deeper reds, `--velvet` #6E1626, `--velvet-dark` #3E0A15, `--velvet-light` #9C2B3A
- **opening:** "Curtains up." and "Lights on you. One breath, then go." while the curtains part

Perf-4b (house lights up) stays an alternative, not built.

Leaving (close button): reverse via closed, then back to Stage. `prefers-reduced-motion`: skip straight to the end state, no movement. The record button pulse while live is the only looping animation.

## Streak moment (#79)

After today's first passing exercise (any exercise; the streak counts a day once), a full screen on paper: a pale yellow circle with the clapperboard, "N-day streak", and "Done for today. See you tomorrow." ("Day one. Same time tomorrow?" on day 1). It goes back to Stage on its own; a tap goes sooner. A second pass the same day shows the normal result. The streak is never shown on Stage; it stays on Profile.

| Part | What happens | Timing |
|---|---|---|
| clap | The clapperboard snaps shut, with sparks as it hits | 560 ms, ease-in |
| streak | The streak line rises 6 px and fades in | 280 ms from 420 ms, `cubic-bezier(0.2,0.8,0.2,1)` |
| hold | Then back to Stage | 2200 ms from the start |

`prefers-reduced-motion`: the icon and the streak are simply there, with the same 2200 ms hold.

**The clapperboard (#156)** is the streak's icon everywhere: `components/ClapperIcon.tsx`, a film slate, yellow with ink stripes. It moves only here.

Performance recording: 3 to 5 min, a red dot in the timer, the level along the stage's edge, timer hint turns to "In range at 3:00". Finish → the applause moment while it's scored → the Dashboard. Under 30 seconds: "Short set!" and Take it again.

## Applause moment (#95, frames Perf-6 and Perf-7)

When you finish a set of 30 seconds or more, the house gets to its feet while the take is sent and scored. There's no "Score my performance" step: scoring starts at once.

- **the house on its feet:** the audience clapping and bobbing (`public/stage/house-cheer.svg`, from the design), the spotlight a little brighter, the drapes and your mic as on Perf-5
- **gold ripples and confetti:** three gold rings spreading from behind the line (2.8 s, a third apart), confetti rising off the stage's edge (2.8 to 4.5 s each)
- **the line:** "4:12 on stage", "What a set.", "The room is on its feet." Under 3 minutes it's calmer: "Nice set.", "Short and steady. The room liked it.", half the confetti. On short phones the line moves up to stay clear of the mic
- **the checklist** in a glass card: "Scoring your set", "2 of 5", a gold bar, and Rate, Pause, Melody, Volume, Tonality. Scoring is one request, so the steps are paced: one ticks off every 3 s and the last waits for the answer. The applause keeps going for as long as scoring takes. After 30 s: "Taking longer than usual. Still on it." and Stop waiting
- **scored (Perf-7):** "Standing ovation", "Bravo.", "Overall 3.4 / 10. Your notes are on the Dashboard." (scores are out of 10, as on the scorecard), the card reads "Scored. Your notes are ready." and 5 of 5. It holds 2400 ms, then the Dashboard. The design's "up 0.2 on last week" and its two buttons are left out: the Dashboard shows the comparison (#96)
- **if it goes wrong:** a failed upload or analysis shows the usual failed screen (Retry, Re-record), scoring switched off or Stop waiting shows the usual note and Back to Stage. Never "Bravo." and then an error

`prefers-reduced-motion`: the audience stands still, no ripples or confetti; the line, the checklist and the 2400 ms hold stay.

Preview: `/home-preview/performance?phase=applause` (`&done=0..4`, `&s=` the set's seconds, under 180 for the calmer line), `?phase=bravo`, `?phase=short`.

## Dashboard details

- Cards in this order: **Strongest** (green eyebrow, star), **Weakest** (coral border, "Weakest · this week's focus", button "Practise in the Green Room"), **The rest, low to high** (one compact card each; Tonality keeps the violet Judgement badge), **Overall** (bar per week with that week's performance score under it).
- Every metric card: weekly-average line chart for the last 4 weeks, y-axis always 0 to 10 with a label at 0, 2, 4, 6, 8 and 10 (#118), no "Measured" tag, latest point filled, "up 0.9 in 4 weeks" delta, one serif line on Strongest and Weakest.
- Tap a point: dark tooltip "30 Nov · 3.6" (Dash-Tapped). First week: one dot per card plus an info banner (Dash-Early).

### Built around the latest Performance (#96)

Once there is a Performance in the last 4 weeks, the Dashboard is built around the latest one. Before that, it stays as above (weekly averages).

- **Each card's number** is the latest Performance's score, with "latest performance" under it ("your performance" when it's the first). A metric that Performance couldn't score reads "Not scored" instead, never an older score, keeps its graph (no filled dot), and comes last in the rest.
- **Order:** Strongest (highest) first, then Weakest (lowest), then the rest low to high, then Overall. When metrics tie for lowest, the focus is the Weakest. The Weakest card's eyebrow reads "Weakest · this week's focus" when it's the focus, else "Weakest". The focus stays until it scores 8 (#144), so it can be another card: that one gets a coral "This week's focus" eyebrow. It keeps "Practise in the Green Room".
- **Each card's graph:** one point per Performance (newest per week), the latest one filled. No caption above it (#118). The change reads "up 0.8 since last week" (or "since 30 Nov" when a week was skipped). Daily takes and exercises aren't on these graphs.
- **Overall:** "All five, each performance", shown from the first Performance. A bar per Performance (the mean of its five scores), with "Scorecard" under each one, opening it.
- **After the first Performance** (the first ever, not the first in these 4 weeks): an info banner, "Your first performance is in. Next week's shows how far you've come.", one dot per card, and the Strongest and Weakest lines.
- Previews: `/home-preview/dashboard?state=perf1`, `?state=perf3`, `?state=kept`, `?state=tie`, `?state=missing` and `?state=back`.

## Green Room (#136)

Design: `Mic Drop Scorecard - Green Room.html`. Colours: `--room*` and `--cream` in `tokens.css`.

- **Home:** a green velvet curtain with the title, "12 games played" (every saved exercise take) and the twister of the day on a lit mirror. The mirror grows with a long twister. Then "Warm up with your focus", all games in two columns, and rehearsal prep.
- **Cards:** only exercises that open are shown, the rest of the library isn't. Each card has its best result in the exercise's own number; the twister has its streak, in days in a row with a pass. Names are the exercise's own (Spotlight Flight, Rush and Land), not the design's.
- **Siren (#158):** no graph while recording. One sentence at a time on the green board, "Go up" and "Come down" in turn, tilted the way the voice should go. 24 sentences a day, from four sets (`lib/exercise/slides.ts`), about two and a half minutes. Each moves on by itself, and the take ends with the last one. A pass is 8 semitones of range over the whole take (10 when it was sung: in speech that needs more than an octave on every sentence), and the pitch line shows on the result.
- **Twister (#165):** one screen, "Say it 3 times": the twister, the mic, and the same screen while it records, so the words never move. No steps page and no rounds. The result, for a pass and a miss, is two lines, clear words and speed in words a minute, each marked Good or Not yet. 3 tries a day. "Hear it" on the board says the twister in the phone's own voice, a little slowly, and lights up each word as it's said (if the voice tells us). It stops when you tap the mic or leave. Nothing is measured live: the phone can't tell while you speak.
- **Rehearsal prep** (`/green-room/prep`): the talk is saved in the browser only. Run-throughs are normal takes, because the Performance opens once every 7 days. `/record?talk=...` shows what to rehearse instead of a prompt, and a take stops at 5 minutes, so a longer talk rehearses its first 5.
- **Not built:** Push and Land, and Spotlight Fly's rows. They'd replace Rush and Land and Spotlight Flight, with new pass rules.

## Onboarding: your name and the three foundations

The app felt too technical because the five foundations showed up as scores before anyone explained them. Two steps after sign-in fix that, in plain words:

- **Your name:** "What should we call you?" The box starts empty (a new account is named after its email address, which isn't a name). As you type, it shows on the Performance's title card: "Tonight / Aditya, live".
- **Three foundations:** body language ("Not in the app yet", dashed and grey), what you say, how you say it.
- **What you say:** a sentence full of fillers; "Take them out" shows it without them. Then non-words and fillers, one line each, and "Swap them for a short pause."
- **How you say it:** volume, pause, rate of speech, melody and tonality. Each has one or two short sentences and a picture made of type, such as "this **big**" for volume.

The three screens share one step of the progress bar, which fills a third at a time. They're in `components/Foundations.tsx`.

## Profile (#142)

Short on purpose: streak, reminder, name, 5 words, Settings (recordings, time zone, How it works), then Sign out.

- **Streak (#156):** the streak and the longest one, a line on what today does for it ("Practise today to make it 10."), then the days in one line that ends today and scrolls back, up to 90 days. It never starts over on a Monday. A clapperboard on each day with a pass, a yellow band joining days in a row, and a small grey dot on a missed day. Until you practise, today is a dotted circle joined to yesterday by a dashed line: the streak is waiting, not over. Someone new sees the days to come after today, not empty days before they began.
- **Your 5 words (#154):** tiles that fill each row, two then three, so no word is ever alone on a line. The two longest share the row of two. "Edit" opens the text box, the suggestions and removing a word; "Done" closes it.
- **Recordings on this device:** one row with the space used. It opens to the switch and the delete options.
- **Time zone:** one row; the whole row opens the phone's picker.
- **How it works:** opens the three foundations screens (`/how-it-works`), for anyone who joined before onboarding had them.
- **Sign out (#155):** a small button with a red outline at the end, on the same line as the account's email.
- Text boxes are 16 px, or an iPhone zooms in and the page scrolls sideways.

## Shared components

Score bars (5 rising bars + number), metric row, weakest card, Measured / Judgement badges, Tonality row, agree / disagree thumbs, word choice card (dashed, "Not scored"), transcript, audio player, pitch line, record button (idle, recording, disabled, processing), level meter, banners, buttons (ink primary, ghost, text), bottom nav (4 tabs), weekly line chart, stage pieces (valance, curtain panel, tied-back curtain, mic stand, rope lever, title card). See v1 notes in each screen; states are drawn on the canvas.

**After sign-in.** The logo (`LogoScreen`) from the moment the code is right until the next screen is in. Someone with no take yet goes straight to onboarding, never past Stage's loading shapes.

**Skeletons (#139).** While a page's data loads, it shows grey shapes (`--off`) in its own layout, so nothing jumps when the content lands: `components/ui/Skeleton.tsx`, with each page's shapes next to its view. A tab reopened after a save shows its skeleton too, until the fresh copy is in. The shapes fade in after 120 ms, so quick loads don't flash, then pulse slowly; under reduced motion they stay still. Screen readers hear "Loading". The title, the Green Room's curtain and mirror, and Back are real from the start.

## Decisions and assumptions (confirm with Aditya if unsure)

1. Light theme only; ink primary buttons; yellow only for record/mic and streak.
2. Score bars, not dots. Weakest metric expands in place on the Scorecard.
3. The exercise gives a pass/fail result screen, not a Scorecard. The Performance gives the full Scorecard. *(Assumption: not yet confirmed.)*
4. Performance: once every 7 days, counted from the last one (#116), 3 to 5 min, prompt from the workbook list, shuffle allowed before going live. Until the next one opens, /performance opens the Dashboard and the set's scorecard has no Re-record (a practice take's goes to /record); a failed set doesn't count. An unsent set that's sent again goes as practice if it was recorded more than 7 days ago, or if a set was taken in the last 7 days. **The focus (#144):** below 8 on the focus, a Performance keeps it for 7 more days; at 8 or more, its weakest metric is the focus from that day. After 4 weeks on one metric it moves to the weakest of the others that are below 8. A Performance that couldn't score the focus keeps it. Practice takes and exercises never change it. Stage's graph shows the exercise's own number (Siren's semitones), not the Dashboard score. After "Bravo." the Dashboard replaces /performance in history, so Back goes to Stage.
5. Streak shows only on Profile.
6. Green Room is for extra practice: today's exercise still lives on Stage. A pass there counts for the streak like any other. **Articulation** isn't a scored metric: it holds the tongue twister (#123), the day's twister from Stage said three times. It never shows on the Dashboard or becomes the focus.

## Accessibility

Text 4.5:1 minimum (ratios in `tokens.css`); never colour alone; 44 px tap targets; the rope lever is a real `<button>` with an `aria-label` and also works by tap, not only drag; charts have `aria-label` summaries; respect `prefers-reduced-motion`.
