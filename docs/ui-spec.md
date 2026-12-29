# Mic Drop: UI spec for design

12 Dec 2026 · Aditya

**Changed 16 Dec:** the app has three tabs, Stage (was Home), Dashboard (was Progress) and Profile (was Settings), and scores are out of 10. See `plan.md` sections 1.4 and 2.1, which win where this doc differs.

> Exported from the Claude Docs version that the designer works in: https://claude.ai/artifact/2kAL1ymyxcziqF4fZN1zTc
> If the two differ, the online doc is the newer one. Re-export after design changes.

Mic Drop is a fitness tracker for your voice: you record yourself speaking, get a score from 0 to 10 on five voice metrics (0 to 5 until 16 Dec; plan.md section 1.4), and do one short daily exercise on your weakest one. This doc lists every screen and UI element for v1, ready to design. v1 ships by Sun 20 Dec 2026, so design for that scope first; later features are flagged so the layout leaves room for them.

## The product in one minute

- **Users:** two people for v1 (Aditya and Prashasti), then Indian students and young professionals preparing for interviews, presentations and leadership roles.
- **Core loop:** record (60 to 120 seconds, audio only) → scorecard (5 metrics, weakest highlighted) → one exercise for this week's focus metric → streak → re-record to watch the score move.
- **The 5 metrics** (from Vinh Giang's *Record & Review* workbook): Rate of speech, Pause, Melody (pitch variation), Volume, Tonality.
- **Measured vs judged:** four metrics are calculated from the audio (Rate, Pause, Melody, Volume) and always show the number behind the score, e.g. "152 words/min". Tonality is an AI judgement and must look different: a "Judgement" badge and a short written reason instead of a number. Designing this distinction clearly is one of the most important jobs in the UI.
- **Focus week:** the app does not switch focus daily. The weakest metric becomes the focus for 7 days (the workbook's "one thing per week"), then a re-test keeps it until it scores 8, for at most 4 Performances, or picks the next one (#144).
- **Audio stays on the device.** Recordings are saved in the browser on the phone or laptop that made them, not on a server. The server keeps only scores, transcript and a pitch line.

## Platform and constraints

| Item | Detail |
| --- | --- |
| Platform | Mobile-first web app (PWA), installable to the home screen. Also used on laptops |
| Primary frame | 390 × 844 (iPhone 14/15). Check 360 × 800 (small Android) and a 1280-wide laptop |
| Input | Microphone only for v1. No camera |
| Session length | About 5 minutes a day: a 1 to 2 minute exercise, then a 60 to 90 second recording |
| Wait times | Analysis takes up to about 30 seconds after a recording; design a waiting state worth looking at |
| Language | English UI; copy can use light Indian English ("Chalo, mic's on") |
| Build | One person plus Claude Code in a week: prefer standard components, few custom animations |

## Design direction

The mood is backstage at an open mic: a dark stage, one warm spotlight, and a friend in the front row hyping you up. Modern, confident and a little playful; never corporate, never a school app.

**Colour (starting palette, adjust freely)**

| Role | Suggested value | Use it for |
| --- | --- | --- |
| Stage (background) | #0E0E10 near-black | App background in dark mode (the default) |
| Surface | #1A1A1E | Cards, sheets, the bottom nav |
| Spotlight (primary) | #FFC83D warm yellow | Record button, streak clapperboard, wins, primary buttons. Use sparingly so it stays special |
| Weakest / focus | #FF6B5B coral | Only the weakest metric and this week's focus. Never for errors |
| Error | a distinct red, e.g. #E5484D | Failed upload, mic blocked. Must not look like the coral |
| Judgement | a cool violet, e.g. #A78BFA | The Tonality "Judgement" badge only, so judged content never looks like a measurement |
| Text | #F5F5F5 primary, #A1A1AA secondary | All copy |

A light mode is nice to have, not required for v1. Check contrast: yellow text on the dark stage passes; dark text goes on yellow buttons.

**Type:** a chunky rounded sans for headings and big numbers (e.g. Space Grotesk, Satoshi or General Sans), a plain readable sans for body (e.g. Inter). Big numbers matter here: scores, words per minute, streak count. Use tabular figures so numbers don't jump while they count.

**Shape and motion:** rounded corners (16 px cards, fully round buttons). Motion is short and purposeful: the record button pulses while recording, the level meter moves with your voice, score dots fill one by one when the scorecard appears, the streak's clapperboard snaps shut on a new day. Nothing loops forever except the recording pulse.

**Copy tone:** short, warm, teasing, like a friend in the front row. Never a teacher, never a lecture. Examples:

- Start recording: "Mic's hot. Go."
- Good pause score: "That pause? Chef's kiss."
- Monotone result: "Flat as a Monday. Siren time."
- Exercise passed: "Nailed it. Day 6."
- Exercise failed: "So close. One more take?"
- Waiting for analysis: "Listening back..."

Numbers are always shown plainly next to the playful line, so the joke never hides the result.

## User flow

First open ends on a scorecard; every day after is an exercise, then a take.

```
FIRST OPEN (about 5 min)
Sign in → Your 5 words → Mic check → Baseline take → Focus revealed
                                                          │ first exercise starts the streak
                                                          ▼
EVERY DAY (about 5 min)
┌─► Home → Exercise → Passed? ──yes──► Daily take → Scorecard
│              ▲          │                              │
│              └── no: one more take                     ▼
│                                                     Day 7?
├──────────────── no: see you tomorrow ─────────────────┘ │ yes
│                                                          ▼
└──────────── next week starts with the new focus ── New focus picked
```

First open runs straight through to a scorecard that reveals the focus metric. Every day after loops Home, exercise (repeat until passed), daily take, scorecard; on day 7 of a focus week that scorecard picks the next focus.

## Shared components

These pieces repeat across screens; designing them first makes every screen faster. Each needs the states listed.

| Component | What it is | States to design |
| --- | --- | --- |
| **Bottom nav** | 3 tabs: Home, Record, Progress. Settings sits behind a gear on Home | Active, inactive; hidden while recording |
| **Record button** | Large round spotlight-yellow button, about 88 px, the most important control in the app | Idle, recording (pulsing, shows stop square), disabled (mic blocked), processing |
| **Recording timer** | Big tabular digits, e.g. 01:12, with the target range under it ("Aim for 60 to 120 s") | Under the minimum (grey), in range (yellow), over the maximum (gentle nudge to stop) |
| **Live level meter** | Bars or a waveform that move with the voice while recording. Built so a live pitch line can replace it later | Silent, speaking, too loud (clipping), too quiet |
| **Score dots** | The score out of 10 as a number, with a 10-step bar. Used everywhere a score appears | 0 to 10 filled; animated fill on reveal; coral when it is the weakest |
| **Metric row** | One line per metric: name, score dots, the measured value, a basis label ("measured") and the agree / disagree taps | Normal, weakest (coral highlight), judgement variant (Tonality), tapped agree, tapped disagree, unavailable |
| **Basis badge** | Small label saying how a score was made: "Measured" (neutral) or "Judgement" (violet) | The two variants. Tapping either opens a one-line explainer |
| **Agree / disagree taps** | Thumbs up and down on each metric ("Does this match how it sounded?"). Feeds calibration | Neither, up, down. Optional, so keep it quiet |
| **Pitch line** | A line chart of your pitch over the recording, in semitones around your own average. Static in v1, live later | With data, flat (monotone), gaps (silence). Mark the zones above and below your average |
| **Focus card** | The week's focus metric: name, day X of 7, score now vs at the start, one playful line | Day 1, mid-week, day 7 (re-test due) |
| **Exercise card** | Exercise name, metric, duration, one-line instruction, Start button | Not started, passed today, failed (try again) |
| **Streak** | Clap icon plus count, and a row of 7 dots for this week | 0 days, active, today done, today not yet done, streak just broken |
| **Prompt card** | The question you'll answer while recording | Default, "new prompt" shuffle |
| **Transcript view** | Your words with fillers (um, uh, like, basically) highlighted, hedges and vague words highlighted in a second colour, and pauses shown as small gaps | Normal, no fillers found, fillers marked "beta" when detection is unreliable |
| **Word choice card** | A card on the Scorecard, below the five metrics. Not scored and never the focus metric, so it must look lighter than the metric rows: no score dots, no Weakest highlight. Shows four counts with the words behind them: word variety (e.g. "Variety: 62%"), your top 3 overused words, vague words (stuff, things, kind of) and hedges per minute (I think, maybe, probably), with a note that one or two hedges is fine. Tapping a word highlights it in the transcript in its own colour, separate from fillers. Later: a Grammar (beta) section inside this card | Normal; nothing notable ("Clean word choice today"); recording too short (counts hidden); a word tapped (its uses highlighted in the transcript) |
| **Audio player** | Play / pause, scrub bar, duration, "Save a copy" | Playing, paused, audio on another device ("Saved on your iPhone"), audio deleted |
| **Pass / fail result** | The verdict after an exercise, with the measured number vs the goal | Pass, fail, couldn't measure (too short, too noisy) |
| **Waiting state** | The "Listening back..." screen while analysis runs (up to about 30 s) | Progressing, slow (over 30 s), failed with retry |
| **Toast / banner** | Short messages at the top | Info, warning (noisy room), error |

## Onboarding screens

First open takes about 5 minutes and ends with a real scorecard, so the person sees value before they're asked to come back. Show a slim progress bar across all onboarding steps (7 steps; the name and the three foundations, steps 2 and 3, are described in `design/DESIGN.md`).

### 1. Sign in

Purpose: get in with no password.

- App name and a one-line promise: "A fitness tracker for your voice."
- Email field and a "Send me a link" button (magic link, no password).
- After sending: "Check your email" state with the address shown and a "Resend" link.
- States: sending, sent, invalid email, link expired.

### 4. Your 5 words

Purpose: the workbook's bonus step. These words become the target the Tonality judge listens for.

- Heading: "After hearing you speak, what 5 words should people use to describe you?"
- Five chip inputs (type a word, it becomes a chip). Offer tappable suggestions: confident, warm, clear, calm, funny, sharp, kind, bold.
- "Continue" enabled once 3 or more words are in; 5 is the goal.
- These are editable later in Settings.

### 5. Mic check

Purpose: get microphone permission and check the room before the first real recording.

- A short line to read aloud (about 10 seconds), shown large.
- Explain the browser's permission pop-up before it appears: "Your browser will ask to use the mic. Tap Allow."
- Live level meter while reading.
- Result: "Sounds good" or a fix: "Bit noisy. Try a quieter spot", "Too quiet. Hold the phone closer", "Too loud. Move it back a little".
- States: permission not asked yet, permission denied (with steps to re-enable for iPhone and Chrome), checking, good, noisy, quiet, clipping.

### 6. Add to home screen (iPhone only)

Purpose: on iPhone, Safari can delete a website's saved recordings after 7 days without a visit unless the app is on the home screen.

- Only shown in Safari on iPhone, and skippable.
- A 3-step illustration: tap Share, tap "Add to Home Screen", tap Add.
- Why it helps, in one line: "Keeps your recordings safe and opens like an app."

### 7. Baseline recording

Purpose: the first real recording, so the app can find your starting point.

- Uses the Record screen layout (see Core screens) with onboarding framing: "Your first take. Just talk, no prep."
- Prompt from the workbook, e.g. "If you could have one superpower, what would it be and why?" with a shuffle option.
- Target: about 2 minutes (minimum 30 seconds).

### 8. Waiting, then the first scorecard

- Waiting state: "Listening back..." with something to look at for up to 30 seconds, such as the five metric names ticking off one by one as each is analysed (Rate ✓, Pause ✓, Melody...).
- Then the Scorecard (see Core screens) with an extra reveal card at the top: "Your focus this week: Melody" plus a "Start your first exercise" button. Finishing that exercise starts the streak at day 1.

## Core screens

Six screens carry the daily routine. Each is listed top to bottom in the order elements should appear.

### Home

Purpose: in 2 seconds, answer "what do I do today?" One primary action at a time.

1. Header: app name, gear icon (Settings).
2. **Streak:** clapperboard icon and count ("6-day streak"), a row of 7 dots for this week, today's dot empty until today's exercise is passed.
3. **Focus card:** this week's metric (coral), "Day 3 of 7", score at the start vs now ("2 → 3"), one playful line about it.
4. **Today's exercise card:** name, duration ("Siren · 1 min"), one-line instruction, big Start button. This is the primary action.
5. **Then:** a smaller card for today's recording ("Then: 90 s on 'Tell me about yourself'"). It becomes the primary action once the exercise is passed.
6. Bottom nav.

States: first day after onboarding; exercise not done; exercise passed, recording not done; both done ("Done for today. See you tomorrow.", with a link to the scorecard); day 7 ("Re-test day: record to pick next week's focus"); streak broken yesterday (kind, not shaming: "Streaks restart. Your scores didn't.").

### Record

Purpose: speak for 60 to 120 seconds with as little distraction as possible.

1. Back arrow, timer top right.
2. **Prompt card:** the question, large and readable at arm's length. A "New prompt" link under it (only before recording starts).
3. **Live level meter** in the middle of the screen. Leave room here: later it becomes a live pitch line.
4. **Record button**, centred low, thumb-reachable. Tap to start, tap to stop.
5. A tip line: "Quiet room, phone about 20 cm away."

States: ready; counting in (3-2-1, optional); recording; under 30 seconds (stop is allowed but warns "Too short to score. Keep going?"); over 2 minutes (gentle "Wrap it up"); stopped, with "Analyse" and "Re-record" choices; uploading; mic blocked; no connection (the recording is kept on the device and sent later).

### Scorecard

Purpose: show the 5 scores, make the weakest impossible to miss, and point straight to the fix. This is the most important screen to get right.

1. Back arrow, date.
2. **Overall:** the average score out of 10 and the change since last time ("6.4, up 0.8"). Small, not the hero.
3. **Five metric rows** in a fixed order: Rate of speech, Pause, Melody, Volume, Tonality. Each row: name, score dots, the measured value in plain words ("158 words/min", "6 fillers a minute", "1.9 semitones of variation", "endings drop 2.5 dB"), a basis badge, agree / disagree taps.
4. **The weakest metric** is expanded in place, not moved: coral border, a "Weakest" label, a one-line explanation, its visual (the pitch line for Melody), and a button "Fix it: Siren, 1 min".
5. **Tonality row** looks different: violet "Judgement" badge, no measured number, a quoted reason ("Your claims end on a rise, like questions"). If it couldn't be judged today: "Tonality: back tomorrow".
6. **Word choice card** (not scored), under the five rows: word variety, top overused words, vague words and hedges, each with its count and the words. Visually quieter than the metric rows so nobody reads it as a sixth score. Tap a word to see it highlighted in the transcript.
7. Tap any row to expand it: what was measured, what a 5 looks like, and the key moment in your recording ("Fastest stretch: 1:10 to 1:25").
8. **Transcript** (collapsed by default): your words, fillers highlighted, pauses shown as gaps.
9. **Audio player:** play, scrub, and "Save a copy". If the audio was recorded on another device: "Audio saved on your iPhone".

States: first scorecard (adds the "Your focus this week" reveal card); normal; low confidence ("Noisy room, scores may be off" banner); one metric couldn't be measured; analysis failed with retry.

### Exercise

Purpose: do one drill, get a clear pass or fail.

1. Back arrow, exercise name, metric tag (coral).
2. **Steps:** a short numbered list (3 to 4 steps). Where text is read aloud, show it as a large script with marks (for example `/` for a pause) styled clearly.
3. **Goal line** in plain words: "Goal: 10 or more semitones of range."
4. **Demo** (nice to have): a 5-second audio sample or a small illustration of the motion, such as the siren's up-and-down curve.
5. **Record button** with the exercise's own duration.
6. **Result:** pass or fail, your number vs the goal, the visual (pitch line for melody exercises, loudness bars for volume ones), then "Done, on to today's recording" (pass) or "One more take" (fail).

States: intro; recording; analysing (shorter, about 5 to 10 seconds); pass; fail (up to 3 tries; the streak needs a pass); couldn't measure (too short or noisy).

There are 20 exercises across the 5 metrics; they share this one template. The exercise types to support visually: a script to read, a counting ladder (1 to 10, louder each time), a sentence repeated with a different stressed word each time, and a hum or glide with no words.

### Progress

Purpose: show that practice is working.

1. Range toggle: 7 days, 30 days, All.
2. Longest streak and current streak.
3. **Main chart:** this week's focus metric over time (score 0 to 10), one point per recording.
4. **All five metrics** as small rows: first score, latest score, a tiny trend line, and a star on the most improved.
5. **Focus-week history:** past focus metrics with a tick when the score rose that week ("Melody ✓, Pause ✓, Rate (now)").
6. Tap a point to open that day's scorecard.

States: only one recording so far ("Come back after a few more takes"); normal; long history (scrolling).

### Settings

- Your 5 words (edit).
- "Save recordings on this device" switch (on by default) with a one-line explanation.
- Space used by recordings on this device, plus "Delete recordings older than 30 / 90 days" and "Delete all recordings" (with a confirm step).
- Practice reminder: a switch and one time a day, sent as a notification. On iPhone it needs the app on the Home Screen, and the section says so.
- Sign out.
- About: version, and the credit line for the workbook method.

## Edge states

These are where speaking apps feel broken, so each needs a designed screen or banner, not a generic error. Every message says what happened and what to do next.

| Situation | Where it shows | What the user sees |
| --- | --- | --- |
| Mic permission denied | Record, Exercise, Mic check | Full-screen explainer with steps to re-enable for iPhone Safari and for Chrome; Record button disabled |
| Too short (under 30 s of speech) | After stopping | "Too short to score. Keep going next time." with Re-record |
| Noisy room | Scorecard banner | "Noisy room, scores may be off." Scores still shown, slightly faded, with Re-record |
| Too quiet or clipping | Scorecard banner, mic check | "Too quiet: hold the phone closer" / "Too loud: move it back" |
| Analysis slow (over 30 s) | Waiting screen | "Taking longer than usual..." with a cancel option that keeps the recording |
| Analysis failed | Waiting screen | "Couldn't score this one." with Retry; the recording is kept on the device |
| Offline | Any screen | Banner: "You're offline. Recordings are saved and will be scored when you're back." |
| Tonality unavailable | Scorecard | Tonality row reads "Back tomorrow" (the free AI limit ran out); the other 4 scores show as normal |
| Fillers unreliable | Transcript, Pause row | A small "beta" tag next to the filler count |
| Audio on another device | Scorecard player | "Audio saved on your iPhone" in place of the player |
| Audio deleted or storage cleared | Scorecard player | "Recording no longer on this device. Your scores are safe." |
| Empty Progress | Progress | Friendly empty state after one recording: "Come back after a few more takes" |
| Streak broken | Home | No shame: "Streaks restart. Your scores didn't." and today's exercise as usual |
| Magic link expired | Sign in | "That link has expired." with Send a new link |

## Accessibility, sizes and room for later

**Accessibility**

- Text contrast at least 4.5:1 on the dark stage; check the coral and violet badges especially.
- Never use colour alone: the weakest metric also gets a "Weakest" label, and the Judgement badge has a word, not just a colour.
- Tap targets at least 44 × 44 px; the Record button much bigger.
- Scores also read out as a number ("6 out of 10") for screen readers.
- Respect reduced motion: no pulsing or bursts when the phone asks for less motion.
- The prompt and exercise scripts must be readable at arm's length: 20 px or larger.

**Sizes**

- Design at 390 × 844 first, then check 360 × 800.
- On a laptop, centre the phone layout in a column about 480 px wide. No separate desktop design for v1.
- Installed on the home screen, the app has no browser bar: leave room for the iPhone notch and home indicator.

**Room for later (don't design now, don't block)**

| Later feature | What to leave room for |
| --- | --- |
| Live feedback during exercises | The level meter area on Record and Exercise becomes a live pitch line or volume meter; keep it a full-width band about 160 px tall |
| Body language (video) | Record may gain a camera preview; keep the prompt card movable |
| Next-day "listen back" review | A card on Home asking you to rate yesterday's recording by ear |
| More users | Invite and profile screens; nothing in the core screens should assume two users |
| Reminders | A reminder-time row in Settings |

## Deliverables and open questions

**Order to design in** (the build follows the same order, so early screens unblock the developer first):

- [ ] Colours, type scale and the shared components (section above)
- [ ] Record screen and the waiting state (needed Tue 15 Dec)
- [ ] Scorecard, including the Judgement variant, the weakest highlight and the Word choice card (needed Thu 17 Dec)
- [ ] Home and Exercise (needed Fri 18 Dec)
- [ ] Onboarding, Progress and Settings (needed Sat 19 Dec)
- [ ] Edge states

Format: Figma frames at 390 × 844 with components and their states, plus colour and type tokens the developer can copy. An app icon and a simple wordmark for "Mic Drop" are a bonus.

**Open questions for the designer**

- [ ] A bar, a ring, or just the number for the 0 to 10 scores? Ten dots is too many; a 10-step bar is the current assumption.
- [ ] Should the Scorecard lead with the overall score or with the weakest metric? Current assumption: weakest metric is the hero, overall is small.
- [ ] How playful can the copy get before it feels unserious to someone prepping for a job interview?
- [ ] Light mode in v1, or dark only?
- [ ] Does the streak need a "freeze" (one missed day forgiven a week), or keep it strict?
