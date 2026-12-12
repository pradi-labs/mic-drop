# Mic Drop: v1 build plan and UI

Written 12 Dec 2026. Users: Aditya and Prashasti. Deadline: working v1 by Sun 20 Dec 2026 (if "end of next week" means Fri 18 Dec, see the cut line in section 1.6).

Anything marked **verify** is a library limit, threshold or price that has not been tested in this project yet.

## 0. What the workbook gives us (and what it doesn't)

Source: *30 Day Record & Review Workbook* (Vinh Giang), in this folder. Page numbers below are the printed page numbers in the workbook footer (PDF page = printed page + 1).

What it contains:

| Workbook step | Printed page | How Mic Drop uses it |
|---|---|---|
| Record a 5-minute improvised video, using one of 5 starter questions | p.03 | Baseline recording and weekly review; the 5 questions seed the prompt list |
| Leave it for 24 hours before reviewing | p.04 | Later: a next-day "listen back" nudge. v1 shows the machine scorecard at once |
| Bonus: write 5 words you want people to say about you | p.05 | Onboarding. Fed to the tonality judge as the target |
| Auditory audit: listen with eyes closed for **rate of speech, volume, pitch & melody, tonality, pause** | p.06 to p.07 | These are exactly our 5 metrics |
| Visual audit: posture, gestures, face, movement, eye contact | p.08 to p.09 | Later (body language) |
| Transcription audit: highlight non-words and filler words | p.10 to p.11 | v1: transcript view with fillers highlighted; filler rate feeds the Pause score |
| 4-week plan: pick your top 4 things, work on **one thing per week** | p.12 to p.13 | The "focus week": the weakest metric is locked for 7 days, then re-picked |

What it does **not** contain: any voice exercises. There is no siren, no volume ladder, no drills of any kind. It is a review method, not an exercise book. So every exercise in section 1.4 comes from well-known voice-training practice (singing and voice-therapy warm-ups, acting and public-speaking drills), labelled as such. If you want exercises from Vinh Giang specifically, they are in his videos and courses, not in this workbook.

Design change this suggests: the workbook says work on **one thing per week** (p.13), not a new thing every day. Mic Drop should pick the weakest metric from a baseline, keep it as the focus for 7 days of daily exercises, then re-test and re-pick. Switching the focus daily would chase noise, because day-to-day scores wobble.

---

# 1. Build plan

## 1.1 Stack (your default holds)

- **A PWA (Next.js on Vercel)** records on a phone or a laptop from one codebase with no app store, and it is the same pattern as your Overload app, so Claude Code has a working example to copy.
- **Python (FastAPI) is the only sensible home for the analysis**, because Praat (via parselmouth) and librosa are Python libraries; FastAPI is the thinnest wrapper around them.
- **Supabase** gives login, Postgres and private file storage in one free service, with row-level security so each user only ever sees their own recordings.

Two changes to your default:

1. **Don't run Whisper yourself. Call Groq's hosted Whisper** (`whisper-large-v3-turbo`, word timestamps supported, $0.04 per audio hour). Running Whisper on a cheap server is slow and needs a lot of memory. Avoid OpenAI `whisper-1`: it is the only OpenAI model with word timestamps and it shuts down on 26 Feb 2027.
2. **Host the Python service on Railway or Render, not on Vercel.** ffmpeg plus parselmouth plus librosa is too big and too slow for serverless functions (**verify** size limits if you want one host).

## 1.2 Scope

**v1 (by Sun 20 Dec): record, score, one exercise, streak.**

- Magic-link sign in (email), two users.
- Onboarding: your 5 words (p.05), a 10-second mic check, a 2-minute baseline recording.
- Record an answer to a prompt (60 to 120 seconds), audio only.
- Scorecard: 5 metrics from 0 to 5, weakest highlighted, the measured number behind each score, transcript with fillers highlighted (p.10), a static pitch line.
- One "agree / sounds wrong" tap per metric. This is how we calibrate thresholds with only 2 users.
- Focus week: the weakest metric becomes this week's focus (p.13).
- One daily exercise for the focus metric, with an automatic check.
- Streak: a day counts if you pass today's exercise.
- Progress: each metric's score over time.

**Later (not in v1):**

- Live feedback during exercises (moving pitch line, volume meter). v1 is designed for it (section 1.3).
- Next-day "listen back" review with your own self-rating, as in p.04 and p.06.
- Weekly 5-minute full review (p.03) and the 4-week plan view.
- Body language from video (p.08).
- More users: invites, onboarding polish, usage limits, paid plan, Hinglish support.
- Reminders and notifications.

## 1.3 Architecture

Components:

1. **Web app** (Next.js PWA on Vercel): screens, mic recording (`MediaRecorder`), charts.
2. **Supabase**: Auth, Postgres (tables in 1.5), Storage bucket `recordings` (private).
3. **Analysis service** (FastAPI on Railway or Render): one endpoint, `POST /analyze`.
4. **Groq Whisper API**: transcript with per-word timestamps.
5. **Claude API**: the tonality judgement only.

How a recording becomes a scorecard:

```
 Phone / laptop browser
   │ 1. MediaRecorder captures audio (webm/opus on Chrome, mp4/aac on iPhone Safari, verify)
   │ 2. Upload file to Supabase Storage: recordings/{user_id}/{recording_id}.webm
   │ 3. Insert row in `recordings` (status = uploaded)
   │ 4. POST /analyze {recording_id} with the user's Supabase login token
   ▼
 Analysis service (FastAPI)
   │ 5. Check the token, download the file, ffmpeg → 16 kHz mono WAV
   │ 6. Run in parallel:
   │      a. Groq Whisper → words + start/end times (prompt seeded with fillers)
   │      b. parselmouth (Praat) → pitch every 10 ms
   │      c. librosa → loudness every 10 ms, silences, noise floor
   │ 7. Features: WPM, pauses, filler rate, semitone spread, phrase loudness, end-of-sentence pitch
   │ 8. Score rate, pause, melody, volume with fixed formulas (section 1.4)
   │ 9. Send transcript + per-sentence pitch/loudness + your 5 words to Claude → tonality score + reasons
   │10. Save `analyses` + `scores`, set status = done
   ▼
 Browser shows the scorecard (target: under 30 seconds for a 2-minute clip, verify)
```

Plain-words notes:

- **Synchronous for v1.** The browser waits on one request with a "listening back..." screen. With 2 users there is no need for a job queue. The `status` column makes a retry button easy if it fails.
- **Scoring is pure functions** (`features → score`) with an `analyzer_version` saved on every result. When we change a threshold we can re-score old recordings and know which version produced which number.
- **Ready for live feedback.** The pitch line on the scorecard is drawn from a saved pitch track (semitones relative to your own median voice). Live feedback later means computing the same semitone line in the browser (Web Audio plus a pitch detector such as YIN) and feeding it into the same chart component. Because the line uses the same semitone units, the live line and the post-recording line will match.

## 1.4 Scoring rubric

Rules for all five:

- Minimum 30 seconds of speech, otherwise "too short to score".
- **Measured** scores (rate, pause, melody, volume) show the number they come from, e.g. "152 words/min".
- **Tonality** is labelled **"Judgement"** with a different badge, and it shows its reasons, never just a number.
- Every threshold below is a starting point. The first week's agree/disagree taps decide the real ones. Thresholds marked **rough estimate** have no solid source.

### Rate of speech (measured)

What: words per minute = spoken words (fillers excluded) ÷ minutes from the first word to the last word. Pauses count as time, because listeners hear them as part of your pace.

| Score | Words per minute |
|---|---|
| 5 | 130 to 165 |
| 4 | 120 to 129, or 166 to 180 |
| 3 | 110 to 119, or 181 to 195 |
| 2 | 95 to 109, or 196 to 210 |
| 1 | 80 to 94, or 211 to 230 |
| 0 | under 80, or over 230 |

Source and reasoning: conversational English averages about 150 wpm (US National Center for Voice and Speech), and common presentation advice is 140 to 160. Indian English speakers are often faster, and interview answers under nerves run faster still. **Rough estimate for Indian English, verify with your own clips.** Also shown, without being scored: pace per 15-second window, so you can see where you sped up.

### Pause (measured)

What, from word timestamps cross-checked against librosa's silence detection:

- **Purposeful pauses**: silences of 500 ms or more that fall at a sentence or clause boundary (after `.`, `?`, `,` in the transcript).
- **Fillers per minute**: um, uh, er, ah, hmm, like, so, basically, actually, you know, I mean, and Indian-English fillers (na, matlab, toh, achha). The workbook's p.10 point: fillers are sounds that fill silence a pause should fill.
- **Dead air**: silences over 3 seconds.

Score = 5 minus deductions (lowest 0):

| Check | Deduction |
|---|---|
| Fillers: 2 or fewer per min / 2 to 4 / 4 to 7 / more than 7 | 0 / −1 / −2 / −3 |
| Purposeful pauses: 4 or more per min / 2 to 4 / fewer than 2 | 0 / −1 / −2 |
| More than 30% of long pauses mid-clause, or more than 2 dead-air gaps | −1 |

Source and reasoning: 250 to 300 ms is the usual research cut-off for a pause (De Jong and Bosker 2013, verify). The 500 ms "purposeful" line and all the filler bands are **rough estimates**.

Big caveat: **Whisper tends to leave out "um" and "uh".** Seeding Whisper's prompt with fillers ("Umm, so, uh, I was like...") makes it keep more of them, but it can also make it invent words. Day 3 includes checking 10 clips by hand. If filler counts are unreliable, v1 scores Pause on the pause checks only and shows fillers as "beta".

### Melody / pitch variation (measured)

What: pitch (F0) every 10 ms with parselmouth, voiced frames only, using a two-pass range so male and female voices both track well (first pass 75 to 600 Hz, then floor = 0.75 × 15th percentile and ceiling = 1.5 × 85th percentile; **verify**). Convert each frame to **semitones from your own median pitch**: `st = 12 × log2(f / median)`. Semitones make a deep voice and a high voice comparable: a swing of 3 semitones sounds equally lively in either.

Metric: standard deviation of semitones across voiced frames (octave-jump frames removed).

| Score | Spread (SD in semitones) |
|---|---|
| 5 | 4.0 or more |
| 4 | 3.2 to 4.0 |
| 3 | 2.5 to 3.2 |
| 2 | 1.8 to 2.5 |
| 1 | 1.2 to 1.8 |
| 0 | under 1.2 (monotone) |

Source and reasoning: research on monotone speakers (e.g. Hincks' pitch variation work on presenters) shows engaging speakers vary noticeably more than flat ones, but the published units differ. These semitone bands are **rough estimates**, to be calibrated in week one. A spread over 6 gets a "possibly sing-song" note, not a penalty.

### Volume (measured, relative only)

The app **cannot measure how loud you are in the room.** Mic distance, phone gain and automatic gain control change the raw level. So Volume scores the two things that survive any mic:

- **Trailing off**: average loudness drop in the last quarter of each phrase compared with the rest of that phrase, in dB. Swallowing sentence endings is the most common volume habit.
- **Variety**: standard deviation of the average loudness of each phrase, in dB. Some contrast is good; none is flat; too much is erratic.

| Check | Points |
|---|---|
| End drop: 2 dB or less / 2 to 4 / 4 to 6 / more than 6 | 3 / 2 / 1 / 0 |
| Phrase variety: 2 to 6 dB / 1 to 2 or 6 to 9 / under 1 or over 9 | 2 / 1 / 0 |

Score = sum (0 to 5). All bands are **rough estimates.**

Recording checks, not part of the score: median level below −35 dBFS ("move closer to the mic") and clipping on more than 1% of samples ("too close"). The recorder asks the browser to turn off auto gain (`autoGainControl: false`); iPhone Safari may ignore this (**verify**). If it does, variety reads lower on iPhone than on a laptop.

### Tonality (judgement)

Tonality is whether your voice carries the intent: warm, sure, curious, serious. There is no formula for that, so it is a judgement, shown as one.

Input to Claude:

- the transcript, split into sentences;
- per sentence: pitch direction in the last 500 ms (falling, flat or rising, in semitones), average loudness, pace;
- **upspeak ratio**: share of statements that end on a rising pitch of 2 semitones or more (measured);
- the prompt you answered and **your 5 words** from onboarding (p.05).

Claude returns JSON: a score from 0 to 5, two reasons each quoting a sentence, and one thing to try next time. Rubric given to the model:

- 5: the voice clearly matches the intent and your 5 words; statements land with a downward finish; key words are stressed.
- 3: mostly neutral; intent is readable from the words more than from the voice.
- 1: tone works against the content (upspeak on claims, flat on a story that should be exciting).
- 0: not enough speech to judge.

Model: `claude-opus-5-5`, about $0.02 per call. `claude-haiku-5-5` would be about 40 times cheaper per call; whether the quality holds is worth testing on your own clips, and it's your call. The same clip can get a slightly different score on a re-run, which is one more reason to label it a judgement.

### Picking the weakest metric

Lowest score wins. On a tie, measured metrics come before tonality (they're more reliable), in this order: pause, rate, melody, volume, tonality. The pick becomes the **focus for 7 days** (p.13), then a fresh recording re-picks.

## 1.5 Exercise library

**Source note:** none of these come from the workbook, which has no exercises (section 0). Each is labelled with the practice it comes from. Every exercise is recorded in the app so it can be checked.

### Rate of speech

| # | Exercise | Steps | Time | How the app checks it |
|---|---|---|---|---|
| R1 | **Pace lock** (public-speaking drill) | Read a 150-word passage aiming for 140 wpm; a progress bar shows where you should be | 2 min | Measured WPM between 125 and 155 |
| R2 | **Three gears** (acting and voice drill) | Say the same 3 sentences slow, normal, fast | 2 min | Each gear at least 20% faster than the one before |
| R3 | **Slow the key line** (public-speaking practice) | Answer a prompt; say the single most important sentence noticeably slower | 2 min | That sentence's WPM at least 20% below your answer's average |
| R4 | **Breath per idea** (voice-training practice) | Read a passage marked with `/`; breathe only at each `/` | 2 min | Pauses detected at 80% or more of the `/` marks |

### Pause

| # | Exercise | Steps | Time | How the app checks it |
|---|---|---|---|---|
| P1 | **Swap the um** (filler-elimination practice, e.g. Toastmasters' Ah-Counter role) | Answer a prompt; every time you feel an "um" coming, close your mouth and stay silent instead | 90 s | Fillers per minute under half of your baseline, or 2 or fewer |
| P2 | **Marked script** (public-speaking practice) | Read a script with `/` (short pause) and `//` (long pause) marks | 2 min | Pause found at each mark: `/` at least 0.4 s, `//` at least 1 s |
| P3 | **Power pause** (public-speaking practice) | Tell a 30-second story; pause 2 full seconds before the punchline or key point | 1 min | At least one pause of 1.5 to 3 s right before the final sentence |
| P4 | **Comma and full stop beats** (reading-aloud drill) | Read a paragraph: one beat at a comma, two beats at a full stop | 2 min | Full-stop pauses on average at least 1.5 times as long as comma pauses |

### Melody

| # | Exercise | Steps | Time | How the app checks it |
|---|---|---|---|---|
| M1 | **Siren** (singing and voice-therapy warm-up) | On "ng" or "oo", glide from your lowest comfortable note to your highest and back, 5 times | 1 min | Pitch range (90th minus 10th percentile) of at least 10 semitones |
| M2 | **Move the stress** (acting and ESL drill) | Say "I didn't say she took the money" 7 times, stressing a different word each time | 2 min | The pitch peak lands on a different word in at least 5 of the 7 |
| M3 | **Read it to a child** (storytelling and voice practice) | Read a short story as if to a 6-year-old, exaggerating | 2 min | Semitone spread at least 1.5 above your baseline |
| M4 | **Pitch steps** (singing warm-up) | Say "ma" on 5 rising steps, then 5 falling | 1 min | 5 distinct pitch levels detected going up and coming down |

### Volume

| # | Exercise | Steps | Time | How the app checks it |
|---|---|---|---|---|
| V1 | **Volume ladder** (voice-training drill) | Count 1 to 10, getting louder on each number (1 = whisper, 10 = across a room) | 1 min | Loudness rises across at least 8 of the 10 numbers |
| V2 | **Land the last word** (voice-coaching practice) | Read 8 sentences, keeping full energy through the last word of each | 2 min | Average end-of-phrase drop of 2 dB or less |
| V3 | **Back wall** (theatre projection drill) | Speak a paragraph as if to someone at the back of a room | 1 min | Median level at least 4 dB above your baseline (same device) |
| V4 | **Whisper to stage** (acting contrast drill) | Read a short scene: one line hushed, the next full voice, alternating | 2 min | Phrase-to-phrase loudness difference of at least 6 dB on alternating lines |

### Tonality

| # | Exercise | Steps | Time | How the app checks it |
|---|---|---|---|---|
| T1 | **One line, five intents** (acting drill) | Say "We need to talk about this" as warm, firm, excited, worried, curious | 2 min | Claude labels at least 4 of the 5 intents correctly from audio features plus transcript (judgement) |
| T2 | **Land it down** (voice-coaching practice for upspeak) | Read 8 statements, ending each with a falling pitch | 1 min | Measured: at least 7 of 8 sentence endings fall by 1 semitone or more |
| T3 | **Audible smile** (voice and call-centre training) | Read a welcome message twice, neutral then smiling | 1 min | Measured: the smiling take has a higher median pitch and more spread; Claude confirms it sounds warmer (judgement) |
| T4 | **Be your 5 words** (based on workbook p.05) | Introduce yourself in 45 seconds, aiming to sound like your 5 words | 1 min | Claude rates the match to your 5 words at 3 or more (judgement) |

## 1.6 Data model (Supabase / Postgres)

Every table has `user_id` with a row-level security rule `user_id = auth.uid()`. Storage bucket `recordings` is private; paths start with the user's id.

```sql
profiles (
  id uuid primary key references auth.users,
  display_name text,
  five_words text[],             -- workbook p.05
  timezone text default 'Asia/Kolkata',
  created_at timestamptz default now()
)

prompts (                         -- what to talk about
  id text primary key,            -- e.g. 'wb-superpower'
  text text,                      -- workbook p.03 questions + interview questions
  category text                   -- 'warmup' | 'interview' | 'pitch' | 'story'
)

exercises (                       -- seeded from a JSON file in the repo
  id text primary key,            -- 'M1-siren'
  metric text,                    -- 'rate' | 'pause' | 'melody' | 'volume' | 'tonality'
  title text,
  source text,                    -- where it comes from (section 1.5)
  steps jsonb,
  duration_s int,
  script text,                    -- passage to read, if any
  check_type text,                -- 'wpm_band' | 'pause_at_marks' | 'pitch_range' | ...
  check_params jsonb
)

recordings (
  id uuid primary key,
  user_id uuid references profiles,
  kind text,                      -- 'baseline' | 'daily' | 'exercise'
  prompt_id text references prompts,
  exercise_id text references exercises,
  audio_path text,
  duration_s numeric,
  device text,                    -- user agent, for iPhone vs laptop comparisons
  status text,                    -- 'uploaded' | 'processing' | 'done' | 'failed'
  error text,
  created_at timestamptz default now()
)

analyses (
  recording_id uuid primary key references recordings,
  transcript jsonb,               -- words with start/end, fillers flagged
  features jsonb,                 -- wpm, pauses, semitone SD, end drops, upspeak ratio, noise floor
  pitch_track jsonb,              -- semitones every 20 ms, for charts (and later live feedback)
  analyzer_version text,
  created_at timestamptz default now()
)

scores (
  id uuid primary key,
  recording_id uuid references recordings,
  user_id uuid references profiles,
  metric text,
  score smallint check (score between 0 and 5),
  value numeric,                  -- the measured number (152 wpm), null for tonality
  basis text,                     -- 'measured' | 'judgement'
  detail jsonb,                   -- deductions, reasons, quotes
  user_agrees boolean,            -- the calibration tap
  created_at timestamptz default now()
)

focus_weeks (                     -- workbook p.13: one thing per week
  id uuid primary key,
  user_id uuid references profiles,
  metric text,
  start_date date,
  baseline_recording_id uuid references recordings
)

exercise_sessions (
  id uuid primary key,
  user_id uuid references profiles,
  exercise_id text references exercises,
  recording_id uuid references recordings,
  local_date date,                -- in the user's timezone
  passed boolean,
  result jsonb                    -- the check's numbers
)
```

**Streaks** are computed, not stored: a SQL view over distinct `local_date` values where `passed = true`, counting back from today. For a few users this is instant, and it can never drift out of sync. A streak survives until the end of the next day.

## 1.7 Day-by-day plan

| Day | Build | What you can test at the end of the day |
|---|---|---|
| **Mon 14** | Monorepo (`web/` Next.js PWA, `analysis/` FastAPI), Supabase project, magic-link login, schema plus security rules, seed prompts and exercises | Sign in on your phone and laptop; see an empty home screen |
| **Tue 15** | Recorder (timer, level meter, auto gain off), upload to Storage, `recordings` row, playback. `/analyze` stub: download, ffmpeg, duration | Record on iPhone Safari and laptop Chrome, play it back, see the server report the right duration |
| **Wed 16** | Groq transcript, WPM, pauses, fillers, parselmouth pitch, librosa loudness, the 4 measured scores, unit tests. Record 6 test clips on purpose: fast, slow, monotone, lively, trailing off, filler-heavy | Run the analyzer on the 6 clips from the command line; each clip's bad metric scores lowest. Hand-check fillers on 10 clips |
| **Thu 17** | Tonality call, save analyses and scores, scorecard screen (weakest highlighted, transcript with fillers, pitch line, agree taps) | Record on your phone and get a full scorecard in under 30 seconds |
| **Fri 18** | Focus week, exercise screen, the checks for one exercise per metric (R1, P1, M1, V2, T2), streak view | Do today's exercise, see pass or fail, streak shows 1 |
| **Sat 19** | Progress screen, onboarding (5 words, mic check, baseline), error states (too short, noisy, upload failed), remaining exercises | Prashasti signs up fresh on her phone and gets through onboarding without help |
| **Sun 20** | Deploy (Vercel plus Railway or Render). Calibration: you and Prashasti each record 5 clips, score them by ear blind, compare with the app, adjust thresholds | Both of you use it on real phones; v1 done |

**Cut line if the deadline is Fri 18:** keep Mon to Thu, merge Fri and Sat into one day with only R1, P1, M1, V2 and T2 and no progress chart, and deploy Friday night. Calibration moves to the following week.

## 1.8 Costs

Usage assumptions per active user per month: 30 daily recordings of 90 s, 40 exercise recordings of about 75 s, so about 95 minutes (1.6 hours) of audio; 45 Claude calls (daily recordings plus tonality exercises).

| Item | Unit price | 2 users / month | 100 users / month |
|---|---|---|---|
| Transcription: Groq `whisper-large-v3-turbo` | $0.04 per audio hour, 10 s minimum per request | about $0.15 | about $7 |
| Tonality: Claude Opus 5.5 | $4 in / $20 out per million tokens; about 3,000 in plus 400 out = about $0.02 per call | about $2 | about $90 |
| (option) Tonality: Claude Haiku 5.5 | $0.10 / $0.50 per million tokens; about $0.0005 per call | under $0.10 | about $2 |
| Web hosting: Vercel | Hobby free (non-commercial only); Pro $20 per month | $0 | $20 (once public, verify) |
| Database and storage: Supabase | Free: 0.5 GB database, 1 GB files, pauses after 7 idle days; Pro $25 per month | $0 | $25 plus storage overage, or delete raw audio after 30 days (verify) |
| Analysis server: Railway or Render | about $5 to $7 per month for a small always-on instance; free tiers sleep (30 to 60 s cold start) | $5 to $7 | $7 to $25 (verify) |
| **Total** | | **about $7 to $10** | **about $150 with Opus, about $60 with Haiku** |

Audio storage: opus is roughly 0.5 MB per minute and iPhone's AAC is roughly 1 MB per minute (verify), so 50 to 100 MB per user per month. Two users fit in the free 1 GB for about 5 months; 100 users need a retention rule (keep the scores and features, delete the raw audio after 30 days).

## 1.9 Risks

| Risk | What goes wrong | Mitigation |
|---|---|---|
| **Mic quality and device differences** | iPhone and laptop give different loudness and pitch quality; phone auto gain flattens volume variety | Store the device per recording; compare scores per device; volume only uses relative measures; mic check at onboarding |
| **Background noise** | Fans, traffic and hostel chatter confuse pitch and silence detection | Measure the noise floor in the first half-second and in silences; if signal-to-noise is under about 15 dB (verify), warn "too noisy" and mark the scores low-confidence instead of showing a confident wrong number |
| **Accents and Hinglish** | Whisper makes more mistakes on Indian English, mangles Hindi words, and drops fillers; US pace norms may not fit | Set language to English for v1; add Indian fillers to the list; calibrate rate bands on your own clips; Hinglish support is a later item |
| **Whisper hides fillers** | Filler count reads near zero even when you said "um" 10 times | Filler-seeded prompt; hand-check 10 clips on Day 3; fall back to showing fillers as "beta" |
| **Scores don't match how a person hears it** | The app says melody 4, your ear says flat | Agree/disagree taps on every metric; blind ear-vs-app calibration on Day 7; thresholds live in one config file with a version number, so re-scoring is a single command |
| **Tonality judgement wobbles** | Same clip, different score on a re-run | Labelled "Judgement" with reasons; a fixed test set of 10 clips re-run after every prompt change |
| **Pitch tracking errors** | Laughs, creaky voice and breathy endings produce octave jumps | Two-pass pitch range per speaker; drop frames that jump more than an octave in 20 ms |
| **Voice data privacy** | Recordings are personal | Private bucket, row-level security, a delete-my-recordings button before opening to others |

---

# 2. UI

## 2.1 Screens and flow

Screens:

1. Sign in (magic link)
2. Onboarding: your 5 words (p.05)
3. Onboarding: mic check (10 seconds of reading, noise and level check)
4. Baseline recording (2 minutes on a workbook p.03 question)
5. Scorecard (the baseline's scorecard also announces the focus week)
6. Home (streak, focus, today's exercise)
7. Exercise (instructions, record, pass or fail)
8. Record (daily answer to a prompt)
9. Progress (scores over time)
10. Settings (5 words, sign out, delete recordings)

First open:

```
Sign in → 5 words → Mic check → Baseline (2 min) → "Listening back..." → Scorecard
   → "This week's focus: Melody" → First exercise → Streak: day 1 → Home
```

Daily routine (about 5 minutes):

```
Home → Today's exercise (1-2 min) → pass → Daily recording (60-90 s) → Scorecard → Home
                                     fail → "Try again" (up to 3 tries, the streak still needs a pass)
Day 7 of the focus week → re-test recording → new weakest → new focus week
```

## 2.2 Wireframes

**Home**

```
┌──────────────────────────────────┐
│ Mic Drop                    ⚙     │
│                                  │
│      🔥 6-day streak              │
│      ● ● ● ● ● ● ○               │
│                                  │
│  THIS WEEK'S FOCUS  (day 3 of 7) │
│  ┌────────────────────────────┐  │
│  │ MELODY        2 → 3 ↑      │  │
│  │ "Your voice is flatter     │  │
│  │  than your stories are."   │  │
│  └────────────────────────────┘  │
│                                  │
│  TODAY'S EXERCISE                │
│  ┌────────────────────────────┐  │
│  │ Siren · 1 min              │  │
│  │ Glide low to high on "ng"  │  │
│  │        [ Start ▶ ]         │  │
│  └────────────────────────────┘  │
│                                  │
│  Then: 90 s on                   │
│  "Tell me about yourself"        │
│                                  │
│ [Home]   [Record]   [Progress]   │
└──────────────────────────────────┘
```

**Record**

```
┌──────────────────────────────────┐
│ ←                         01:12  │
│                                  │
│  PROMPT                          │
│  "If you could have one          │
│   superpower, what would it be   │
│   and why?"                      │
│                                  │
│                                  │
│        ▁▃▅▇▅▃▂▁▃▆▇▆▃▁            │
│        (live level meter)        │
│                                  │
│             ( ● )                │
│           tap to stop            │
│                                  │
│  Aim for 60-120 s.               │
│  Quiet room, phone 20 cm away.   │
│                                  │
│  [ New prompt ]                  │
└──────────────────────────────────┘
```

**Scorecard**

```
┌──────────────────────────────────┐
│ ←  Scorecard           12 Dec    │
│                                  │
│  Overall 3.2 / 5   (+0.4 ↑)      │
│                                  │
│  Rate of speech  ●●●●○  4        │
│  158 words/min · measured   👍 👎 │
│                                  │
│  Pause           ●●●○○  3        │
│  6 fillers/min · measured   👍 👎 │
│                                  │
│ ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓  │
│ ┃ Melody  ●●○○○  2  WEAKEST    ┃  │
│ ┃ Spread 1.9 semitones         ┃  │
│ ┃ ~~~‾‾~~__~~‾~~ (pitch line)  ┃  │
│ ┃ [ Fix it: Siren, 1 min ▶ ]   ┃  │
│ ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛  │
│                                  │
│  Volume          ●●●●○  4        │
│  Endings drop 2.5 dB · measured  │
│                                  │
│  Tonality        ●●●○○  3        │
│  JUDGEMENT · "Your claims end    │
│  on a rise, like questions."     │
│                                  │
│  [ Transcript (fillers marked) ] │
│  [ Play recording ▶ ]            │
└──────────────────────────────────┘
```

**Exercise**

```
┌──────────────────────────────────┐
│ ←  Siren              MELODY     │
│                                  │
│  1. Hum "ng" (as in "sing")      │
│  2. Glide from your lowest note  │
│     to your highest, then back   │
│  3. 5 times, no breaks in sound  │
│                                  │
│  Goal: 10+ semitones of range    │
│                                  │
│        high ─      ╱╲    ╱╲      │
│                   ╱  ╲  ╱  ╲     │
│        low  ─  __╱    ╲╱    ╲__  │
│        (your pitch, after)       │
│                                  │
│             ( ● )                │
│        Record · 0:00 / 1:00      │
│                                  │
│  Result:  ✅ 13 semitones. Nice. │
│  [ Done, on to today's 90 s ▶ ]  │
└──────────────────────────────────┘
```

**Progress**

```
┌──────────────────────────────────┐
│ ←  Progress     [7d] [30d] [All] │
│                                  │
│  Longest streak 9 · Current 6    │
│                                  │
│  5 ┤                    ●        │
│  4 ┤        ●   ●   ●            │  ← Melody
│  3 ┤    ●                        │
│  2 ┤●                            │
│    └─┬───┬───┬───┬───┬───┬──     │
│      W1  W2  W3  W4  W5  W6      │
│                                  │
│  Rate      4 ─────── 4           │
│  Pause     2 ↗────── 3           │
│  Melody    2 ↗↗───── 4  ★        │
│  Volume    3 ─────── 3           │
│  Tonality  3 ↗────── 3 (judged)  │
│                                  │
│  Focus weeks: Melody ✓ · Pause ✓ │
│  · Rate (now)                    │
└──────────────────────────────────┘
```

## 2.3 Design direction

Backstage at an open mic: a near-black stage background, a warm spotlight yellow (#FFC83D) for the record button, the streak and wins, coral (#FF6B5B) for the weakest metric only, chunky rounded type; copy sounds like a friend hyping you up from the front row ("Mic's hot. Go." / "That pause? Chef's kiss." / "Flat as a Monday. Siren time."), never a teacher.

---

## Open questions (defaults used above)

1. Deadline: Sun 20 Dec assumed. If Fri 18, use the cut line in 1.7.
2. Tonality model: Opus 5.5 assumed (about $90 a month at 100 users); Haiku 5.5 is about $2. Test both on your clips before deciding.
3. Focus: locked for a week (workbook p.13), not re-picked daily.
4. English only for v1; Hinglish later.
