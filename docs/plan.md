# Mic Drop: v1 build plan and UI

Written 12 Dec 2026. Users: Aditya and Prashasti. Deadline: working v1 by Sun 20 Dec 2026 (if "end of next week" means Fri 18 Dec, see the cut line in section 1.6).

**Revised 16 Dec 2026, after Day 5** (decided by Aditya):

1. **Core use case first.** Onboarding (5 words, mic check, baseline) moves from Day 6 to Day 7, the last day.
2. **Scores out of 10, not 5.** Whole numbers from 0 to 10. A 10 needs near-ideal numbers, so a good take lands at 7 or 8 and every score has room to improve (section 1.4).
3. **Five exercises in the app,** one per voice foundation (rate, pause, melody, volume, tonality), chosen by Aditya. The other exercises stay in the library (section 1.5) but aren't offered in the app.
4. **Three screens:** Stage (practice), Dashboard (progress) and Profile (personalisation), as tabs (section 2.1).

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

**Budget rule: $0 per month.** Every service below is used on its free plan only, with no card on file where the service allows it.

Changes to your default:

1. **Don't run Whisper yourself. Call Groq's hosted Whisper on the free plan** (`whisper-large-v3-turbo`, word timestamps supported). Running Whisper on a free server is slow and needs a lot of memory. Avoid OpenAI `whisper-1`: it is paid, and it shuts down on 26 Feb 2027.
2. **Tonality is judged by a free Groq model too** (`openai/gpt-oss-120b`, with `qwen/qwen3.8-27b` as the fallback), not Claude. One Groq API key covers transcription and judgement.
3. **Host the Python service as its own Vercel project (Python functions).** Changed 13 Dec: free Hugging Face Docker Spaces now need a paid PRO plan (seen when creating the Space). Vercel's Python functions allow 500 MB per function, ffmpeg comes from the `imageio-ffmpeg` package, and there's no sleep delay. Risk for Wed 16: parselmouth plus numpy fit easily; librosa (with numba) may be heavy, so measure loudness with numpy if the bundle or cold start grows too much. Render's free plan is the backup (it sleeps after 15 minutes idle, **verify**).
4. **Audio lives on the user's device, not on our server.** The server only holds a recording long enough to analyse it, then deletes it, and keeps the transcript, features and pitch track. If the user turns on "Save recordings on this device" (on by default), the app keeps each recording in the browser's own storage and plays it back from there. Our file storage stays near zero at any number of users, and voice recordings stay with the person who made them. Details in section 1.3a.

## 1.2 Scope

**v1 (by Sun 20 Dec): record, score, one exercise, streak.**

- Magic-link sign in (email), two users.
- Onboarding: your 5 words (p.05), a 10-second mic check, a 2-minute baseline recording. **Day 7**, after the core loop works.
- Record an answer to a prompt (60 to 120 seconds), audio only.
- Scorecard: 5 metrics from 0 to 10, weakest highlighted, the measured number behind each score, transcript with fillers highlighted (p.10), a static pitch line.
- One "agree / sounds wrong" tap per metric. This is how we calibrate thresholds with only 2 users.
- Word choice card (not scored): word variety, overused words, vague words and hedges, all counted from the transcript in code (section 1.4).
- Focus week: the weakest metric becomes this week's focus (p.13).
- One daily exercise for the focus metric, with an automatic check. The app offers 5 exercises, one per metric (section 1.5).
- Streak: a day counts if you pass today's exercise.
- Three screens as tabs: **Stage** (today's take and exercise), **Dashboard** (streak, focus weeks, each metric's score over time, past takes) and **Profile** (name, 5 words, time zone, recordings on this device, sign out).
- Recordings saved on the user's device for playback, with "Save a copy" (section 1.3a). The server keeps no audio.

**Later (not in v1):**

- Live feedback during exercises (moving pitch line, volume meter). v1 is designed for it (section 1.3).
- **Games** for the exercises, a daily tongue twister and improv games: section 1.5a. First after v1.
- Next-day "listen back" review with your own self-rating, as in p.04 and p.06.
- Weekly 5-minute full review (p.03) and the 4-week plan view.
- Body language from video (p.08).
- Grammar feedback (beta): added to the tonality call, at most 2 to 3 clear errors with the corrected version, never marking normal spoken patterns or Indian English usage as wrong. Not scored. See "Word choice" in section 1.4 for why it waits.
- Clarity (beta), from pronunciation: an unscored card under Word choice listing only the few words a listener might miss ("3 words may be hard to catch"); tap one to replay just that word from the on-device audio, using the word timestamps. Not scored and never the focus metric. Whisper can't do this (it writes the word you meant, and Groq gives no per-word confidence), so it needs a pronunciation-assessment service: Azure AI Speech is the best fit (works without a script, scores each word, supports en-IN; **verify** whether the 5 free audio hours a month cover it), SpeechSuper is paid ($20/month minimum), and self-hosting a phoneme model is too big for our function. Biggest risk is accent bias: never flag normal Indian English sounds (v/w, retroflex t/d) as wrong, so only very low per-word accuracy counts. Read-aloud exercises, where the expected text is known, come first. Audio would also go to Microsoft: check their data retention first. Before building: a one-hour test running it on the 10 #16 clips and checking by ear whether the flagged words were really unclear.
- More users: invites, onboarding polish, usage limits, paid plan, Hinglish support.
- More reminders: chosen days, asking in onboarding. (One daily practice reminder is built: Profile.)

## 1.3 Architecture

Components:

1. **Web app** (Next.js PWA on Vercel): screens, mic recording (`MediaRecorder`), charts.
2. **Supabase**: Auth, Postgres (tables in 1.5), Storage bucket `recordings` (private).
3. **Analysis service** (FastAPI as its own Vercel project, `mic-drop-analysis`): one endpoint, `POST /analyze`. The browser never calls it directly: a small Next.js server route forwards the request and adds the shared `ANALYSIS_TOKEN`, so neither the token nor the service's address reaches the browser. Its URL is public, so every call needs the token.
4. **Groq Whisper API** (free plan): transcript with per-word timestamps.
5. **Groq LLM API** (free plan, `openai/gpt-oss-120b`): the tonality judgement only.

How a recording becomes a scorecard:

```
 Phone / laptop browser
   │ 1. MediaRecorder captures audio (webm/opus on Chrome, mp4/aac on iPhone Safari, verify)
   │ 2. If "Save on this device" is on: store the audio in the browser (IndexedDB), keyed by recording_id
   │    Upload a temporary copy to Supabase Storage: tmp/{user_id}/{recording_id}.webm
   │ 3. Insert row in `recordings` (status = uploaded)
   │ 4. POST /api/analyze {recording_id} with the user's Supabase login token
   ▼
 Next.js server route (Vercel): checks login, forwards to the analysis service with ANALYSIS_TOKEN
   ▼
 Analysis service (FastAPI, its own Vercel project)
   │ 5. Check the token, download the file, ffmpeg → 16 kHz mono WAV
   │ 6. Run in parallel:
   │      a. Groq Whisper → words + start/end times (prompt seeded with fillers)
   │      b. parselmouth (Praat) → pitch every 10 ms
   │      c. librosa → loudness every 10 ms, silences, noise floor
   │ 7. Features: WPM, pauses, filler rate, semitone spread, phrase loudness, end-of-sentence pitch,
   │    word choice counts (variety, overused, vague, hedges)
   │ 8. Score rate, pause, melody, volume with fixed formulas (section 1.4)
   │ 9. Send transcript + per-sentence pitch/loudness + your 5 words to Groq (gpt-oss-120b) → tonality score + reasons
   │10. Save `analyses` + `scores`, set status = done, delete the uploaded audio from Storage
   ▼
 Browser shows the scorecard (target: under 30 seconds for a 2-minute clip, verify)
```

Plain-words notes:

- **Synchronous for v1.** The browser waits on one request with a "listening back..." screen. With 2 users there is no need for a job queue. The `status` column makes a retry button easy if it fails.
- **Scoring is pure functions** (`features → score`) with an `analyzer_version` saved on every result. When we change a threshold we can re-score old recordings and know which version produced which number.
- **Ready for live feedback.** The pitch line on the scorecard is drawn from a saved pitch track (semitones relative to your own median voice). Live feedback later means computing the same semitone line in the browser (Web Audio plus a pitch detector such as YIN) and feeding it into the same chart component. Because the line uses the same semitone units, the live line and the post-recording line will match.

## 1.3a Saving recordings on the device

What the user sees: a setting **"Save recordings on this device"** (on by default), a play button on every scorecard whose audio is on this device, and a **"Save a copy"** button that sends the file to the phone's Files app or the laptop's Downloads.

How it works, in plain words:

- **Where it's kept:** the browser's built-in database (IndexedDB), inside the Mic Drop app on that phone or laptop. Each file is stored under its `recording_id`, so the scorecard can find its audio. A small library (`idb-keyval` or Dexie) keeps this to a few lines of code.
- **Asking the browser to keep it:** the app calls `navigator.storage.persist()` so the browser treats the recordings as data to keep rather than cache it can clear when space runs low.
- **The server never keeps audio.** The temporary copy in Supabase Storage is deleted as soon as the analysis finishes (and a daily clean-up job removes any copy older than 24 hours, in case an analysis failed).
- **The database records where the audio is:** each recording stores the id of the device that saved it, so the scorecard can say "Audio saved on your iPhone" when you're looking at it from your laptop.
- **Re-scoring old recordings:** when the scoring rules change, the app can re-upload recordings from the device for a fresh analysis. Recordings that aren't on the device keep their old scores.
- **Space used:** about 0.5 to 1 MB per minute, so roughly 100 to 200 MB a month for a daily user. Profile shows the space used (`navigator.storage.estimate()`) and has "Delete recordings older than 30 / 90 days" and "Delete all".

Limits to know (all **verify**):

- **The audio is only on the device that recorded it.** Record on your phone, and your laptop shows the scores but can't play the audio.
- **It disappears if the browser's site data is cleared,** the app is uninstalled, or the phone is reset. "Save a copy" is the way to keep anything permanently.
- **iPhone Safari can delete a website's storage after 7 days without a visit**, unless the app is added to the home screen. Onboarding asks iPhone users to add Mic Drop to the home screen, which also gives it the full-screen app feel.
- **"Save a copy" on iPhone** uses the share sheet (Web Share API with files); on laptops it's a normal download.

## 1.4 Scoring rubric

Rules for all five:

- **Scores are whole numbers from 0 to 10** (changed 16 Dec from 0 to 5). A 10 needs near-ideal numbers on that metric, so it should be rare; a good take lands at 7 or 8. Every band below is a **rough estimate** for calibration on Day 7. Takes scored on the old scale are re-scored from their saved numbers (#57).
- Minimum 30 seconds of speech, otherwise "too short to score".
- **Measured** scores (rate, pause, melody, volume) show the number they come from, e.g. "152 words/min".
- **Tonality** is labelled **"Judgement"** with a different badge, and it shows its reasons, never just a number.
- Every threshold below is a starting point. The first week's agree/disagree taps decide the real ones. Thresholds marked **rough estimate** have no solid source.

### Rate of speech (measured)

What: words per minute = spoken words (fillers excluded) ÷ minutes from the first word to the last word. Pauses count as time, because listeners hear them as part of your pace.

| Score | Words per minute |
|---|---|
| 10 | 145 to 155 |
| 9 | 140 to 144, or 156 to 160 |
| 8 | 130 to 139, or 161 to 165 |
| 7 | 120 to 129, or 166 to 175 |
| 6 | 115 to 119, or 176 to 185 |
| 5 | 110 to 114, or 186 to 195 |
| 4 | 100 to 109, or 196 to 205 |
| 3 | 95 to 99, or 206 to 215 |
| 2 | 85 to 94, or 216 to 225 |
| 1 | 80 to 84, or 226 to 230 |
| 0 | under 80, or over 230 |

Source and reasoning: conversational English averages about 150 wpm (US National Center for Voice and Speech), and common presentation advice is 140 to 160. Indian English speakers are often faster, and interview answers under nerves run faster still. **Rough estimate for Indian English, verify with your own clips.** Also shown, without being scored: pace per 15-second window, so you can see where you sped up.

### Pause (measured)

What, from word timestamps cross-checked against librosa's silence detection:

- **Purposeful pauses**: silences of 800 ms or more that fall at a sentence or clause boundary (after `.`, `?`, `,` in the transcript). Shorter silences are speech rhythm, not a pause: picked by ear on a real take, where 0.73 s sounded like rhythm and 0.81 s like a pause. A gap right after a filler counts as hesitation from 500 ms.
- **Fillers per minute**, two kinds counted together (the workbook's p.10 point: fillers fill silence a pause should fill), and shown apart on the scorecard:
  - **Non-words**: hesitation sounds that are never real words (um, uh, er, ah, hmm). Every one counts.
  - **Filler words**: real words a speaker leans on that add no meaning (so, like, right, okay, basically, actually, literally, you know, I mean, and Indian-English na, matlab, toh, achha). One "so," is normal speech; the same crutch again and again is the habit. So a filler word counts only once it's used as filler **3 or more times in one take** (rough estimate). So, like, right and okay are also ordinary words ("so big", "the right moment"), so they count as filler only before a comma, question mark, pause or another filler. The list lives in `analysis/app/transcribe.py` and is maintained there: add a word when hand-checks show people using it as filler.
- **Dead air**: silences over 3 seconds.

Score = 10 minus deductions (lowest 0):

| Check | Deduction |
|---|---|
| Fillers: 1 or fewer per min / 1 to 2 / 2 to 4 / 4 to 7 / more than 7 | 0 / −1 / −3 / −5 / −6 |
| Purposeful pauses: 2.5 or more per min / 1.8 to 2.5 / 1.2 to 1.8 / under 1.2 | 0 / −1 / −2 / −4 |
| More than 60% of long pauses mid-clause (with 4 or more pauses), or more than 2 dead-air gaps | −2 |
| Hesitation: more than 2 pauses a minute right after a filler ("um, ... [pause]"); these don't count as mid-clause | −2 |

A 10 needs at most 1 filler a minute, 2.5 or more purposeful pauses a minute, and no misplaced pauses or hesitation.

Source and reasoning: 250 to 300 ms is the usual research cut-off for a pause (De Jong and Bosker 2013, verify). The 800 ms pause line and all the filler bands are **rough estimates**.

Big caveat: **Whisper tends to leave out "um" and "uh".** Seeding Whisper's prompt with fillers ("Umm, so, uh, I was like...") makes it keep more of them, but it can also make it invent words. Day 3 includes checking 10 clips by hand. If filler counts are unreliable, v1 scores Pause on the pause checks only and shows fillers as "beta".

### Melody / pitch variation (measured)

What: pitch (F0) every 10 ms with parselmouth, voiced frames only, using a two-pass range so male and female voices both track well (first pass 75 to 600 Hz, then floor = 0.75 × 15th percentile and ceiling = 1.5 × 85th percentile; **verify**). Convert each frame to **semitones from your own median pitch**: `st = 12 × log2(f / median)`. Semitones make a deep voice and a high voice comparable: a swing of 3 semitones sounds equally lively in either.

Metric: standard deviation of semitones across voiced frames (octave-jump frames removed).

| Score | Spread (SD in semitones) |
|---|---|
| 10 | 4.5 or more |
| 9 | 4.0 to 4.5 |
| 8 | 3.6 to 4.0 |
| 7 | 3.2 to 3.6 |
| 6 | 2.85 to 3.2 |
| 5 | 2.5 to 2.85 |
| 4 | 2.15 to 2.5 |
| 3 | 1.8 to 2.15 |
| 2 | 1.5 to 1.8 |
| 1 | 1.2 to 1.5 |
| 0 | under 1.2 (monotone) |

Source and reasoning: research on monotone speakers (e.g. Hincks' pitch variation work on presenters) shows engaging speakers vary noticeably more than flat ones, but the published units differ. These semitone bands are **rough estimates**, to be calibrated in week one. A spread over 6 gets a "possibly sing-song" note, not a penalty.

### Volume (measured, relative only)

The app **cannot measure how loud you are in the room.** Mic distance, phone gain and automatic gain control change the raw level. So Volume scores the two things that survive any mic:

- **Trailing off**: average loudness drop in the last quarter of each phrase compared with the rest of that phrase, in dB. Swallowing sentence endings is the most common volume habit.
- **Variety**: standard deviation of the average loudness of each phrase, in dB. Some contrast is good; none is flat; too much is erratic.

| Check | Points |
|---|---|
| End drop: 1 dB or less / 1 to 2 / 2 to 3 / 3 to 4 / 4 to 6 / 6 to 8 / more than 8 | 6 / 5 / 4 / 3 / 2 / 1 / 0 |
| Phrase variety: 3 to 5 dB / 2 to 3 or 5 to 6 / 1.5 to 2 or 6 to 7.5 / 1 to 1.5 or 7.5 to 9 / under 1 or over 9 | 4 / 3 / 2 / 1 / 0 |

Score = sum (0 to 10). All bands are **rough estimates.**

Recording checks, not part of the score: median level below −35 dBFS ("move closer to the mic") and clipping on more than 1% of samples ("too close"). The recorder asks the browser to turn off auto gain (`autoGainControl: false`); iPhone Safari may ignore this (**verify**). If it does, variety reads lower on iPhone than on a laptop.

### Tonality (judgement)

Tonality is whether your voice carries the intent: warm, sure, curious, serious. There is no formula for that, so it is a judgement, shown as one.

Input to the LLM:

- the transcript, split into sentences;
- per sentence: pitch direction in the last 500 ms (falling, flat or rising, in semitones), average loudness, pace;
- per sentence, pitch range (90th minus 10th percentile, in semitones), and for the whole take the pitch spread with what it means (flat under 2, lively 3+). Added in #23: with only the endings, the monotone and lively clips both scored 4. A flat voice (spread under 2) scores 2 at most on the old scale, 4 at most out of 10;
- real questions marked as questions, so their natural rise isn't read as upspeak;
- **upspeak ratio**: share of statements that end on a rising pitch of 2 semitones or more (measured);
- the prompt you answered and **your 5 words** from onboarding (p.05).

The model returns JSON: a score from 0 to 10, two reasons each quoting a sentence, and one thing to try next time. Rubric given to the model:

- 10: only for near-perfect: every statement lands with a downward finish, key words are stressed, and the voice matches the intent and your 5 words throughout.
- 8: clearly matches the intent, with one or two lapses.
- 5: mostly neutral; intent is readable from the words more than from the voice.
- 2: tone works against the content (upspeak on claims, flat on a story that should be exciting).
- 0: not enough speech to judge.

A flat voice (pitch spread under 2 semitones) scores 4 at most.

Model: `openai/gpt-oss-120b` on Groq's free plan, asked for JSON output (**verify** Groq's JSON mode on this model). Fallback when it hits its daily limit: `qwen/qwen3.8-27b`, which has its own separate limit. If both are out, the scorecard shows the 4 measured scores and "Tonality: back tomorrow". The same clip can get a slightly different score on a re-run, which is one more reason to label it a judgement.

### Word choice (measured, not scored)

The workbook reviews how you speak, not what you say, so word choice is not one of the 5 scores and never becomes the focus metric. It is a card on the scorecard, counted from the transcript in code (no LLM call, so it costs nothing):

- **Word variety**: distinct words ÷ total words, over a moving window of 50 words so long and short answers compare fairly (moving-average type-token ratio). Fillers and common function words (the, a, is, and...) are excluded.
- **Overused words**: your top 3 content words used 3 or more times per minute ("very", "really", "good", "thing").
- **Vague words**: stuff, things, something, kind of, sort of, a lot, etc.
- **Hedges**: I think, maybe, probably, I guess, I feel like, just. Shown as hedges per minute, with a note that one or two is fine and a string of them sounds unsure.

Each item shows the count and the words, highlighted in the transcript in their own colour (separate from fillers). No bands or scores in v1: we look at real numbers from both of you first. All word lists live in the same config file as the thresholds.

**Why no grammar in v1:** Whisper tidies speech as it transcribes (it often fixes small slips and drops repeated words), so a grammar check would read a cleaner version than what you said. Spoken English also isn't written English: half-sentences and "so what I did was..." are normal, and Indian English usage ("do the needful", "I am having a doubt") is easy to mark wrong unfairly. And it would need an LLM call, which is the tightest free limit (section 1.8). Grammar is on the "Later" list as a beta add-on to the tonality call.

### Picking the weakest metric

Lowest score wins. On a tie, measured metrics come before tonality (they're more reliable), in this order: pause, rate, melody, volume, tonality. The first pick becomes the focus. Since #144, each weekly Performance keeps it until it scores 8 or more, then the weakest metric is next. The 4th Performance on it moves it on anyway, to the metric not worked on for the longest.

## 1.5 Exercise library

**In the app (16 Dec):** only 5 exercises, one per metric, chosen by Aditya (#58). The rest of this library stays here for later and is kept in the `exercises` table, but the app doesn't offer it. Until the list arrives, the app's 5 are R1, P1, M1, V2 and T2, the ones checked on Day 5.

**Source note:** none of these come from the workbook, which has no exercises (section 0). Each is labelled with the practice it comes from. Every exercise is recorded in the app so it can be checked.

### Rate of speech

| # | Exercise | Steps | Time | How the app checks it |
|---|---|---|---|---|
| R1 | **Pace lock** (public-speaking drill) | Read a 150-word passage aiming for 140 wpm; a progress bar shows where you should be | 2 min | Measured WPM between 125 and 155 |
| R5 | **Rush and Land** (storytelling practice, #134; replaces R1 in the app) | Tell a story on eight cards: fast for details and energy, slow for the big moments. The words are on the cards for the first 3 days of practice, then it's your own story, 2 to 3 minutes, with only a topic. The first time starts with a short example | About 5 min | Fast cards 10% above your usual pace (never past 160 wpm), and 2 of 3 slow cards at least 20% slower than them. Your own story: the AI picks its 3 big moments from the transcript, and 2 have to be at least 20% slower than the rest |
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
| T1 | **One line, five intents** (acting drill) | Say "We need to talk about this" as warm, firm, excited, worried, curious | 2 min | The LLM labels at least 4 of the 5 intents correctly from audio features plus transcript (judgement) |
| T2 | **Land it down** (voice-coaching practice for upspeak) | Read 8 statements, ending each with a falling pitch | 1 min | Measured: at least 7 of 8 sentence endings fall by 1 semitone or more |
| T3 | **Audible smile** (voice and call-centre training) | Read a welcome message twice, neutral then smiling | 1 min | Measured: the smiling take has a higher median pitch and more spread; the LLM confirms it sounds warmer (judgement) |
| T4 | **Be your 5 words** (based on workbook p.05) | Introduce yourself in 45 seconds, aiming to sound like your 5 words | 1 min | The LLM rates the match to your 5 words at 3 or more (judgement) |

## 1.5a Games (after v1)

Added 16 Dec 2026 (Aditya and Prashasti). The idea: make practice a game. A game is an exercise with a live goal, so each one still ends in the same pass or fail check (section 1.5) and counts for the streak. Visuals are not decided yet; the mechanics come first.

**Two screens per game:** a **script screen** first, showing what to say (a paragraph, a tongue twister, or "count 1 to 10"), then the **game screen**. Reading and playing at once doesn't work, so a game that needs words shows them before play starts, and games driven by voice alone (volume, siren) skip the paragraph.

| Game | How it plays | What drives it | Hard part |
|---|---|---|---|
| **Volume flyer** (volume) | A character flies up as you get louder and drops as you get quieter, through gaps between obstacles | Live loudness on the phone, the same reading as the recorder's level meter, about 60 times a second; no server | iPhone Safari may ignore `autoGainControl: false` and level the volume, so loud and quiet look alike. **Test first:** a bare bar that moves with your voice on iPhone, before any art. Calibrate each round: 3 s quiet, 3 s loud, mapped to the bottom and top of the screen |
| **Siren trace** (melody) | Your pitch steers something up and down along a target line you trace | Live pitch on the phone (Web Audio plus a pitch detector such as YIN), in semitones from your own median, the same units as the scorecard's pitch line (section 1.3) | Small: pitch is easy to track live. Needs the "live pitch line" from the later list |
| **Pace game** (rate) | Keep a marker inside a moving band: too fast or too slow pushes you out | Live words need live speech recognition, which the free plan doesn't have. Cheaper: syllables per second from loudness peaks, rough but enough for a game. Or build on R1's moving pace bar | The hardest of the three to make accurate live |
| **Daily tongue twister** (rate and clarity) | One new twister a day; say it at least 5 times clearly, at a minimum pace | One recording: count how often the twister appears in the transcript, and check the pace (wpm) | The transcriber tidies speech (section 1.4), so a slurred twister can still read as clean. Also check that each repetition takes about the same time, and use unusual word orders the transcriber is less likely to guess |
| **Improv: questions only** (tonality, pause) | A conversation where every line must be a question; a slip or a long pause loses the round | With an AI partner: transcribe, judge, reply in voice, a few seconds per turn. With a person online: live audio between two phones | AI partner: the LLM call is the tightest free limit (section 1.8). Online partner: a different kind of app (live audio, matching players). Both well after the others |

**Order:** volume flyer first (smallest, and it proves the iPhone loudness question), then siren trace, the tongue twister, the pace game, and improv last.

**Originality:** mechanics like "fly through gaps" are a genre and fine to use. Each game gets its own character, art and name, not a copy of a specific existing game.

## 1.6 Data model (Supabase / Postgres)

Every table has `user_id` with a row-level security rule `user_id = auth.uid()`. Storage bucket `recordings` is private and only ever holds temporary copies (under `tmp/{user_id}/`) until analysis finishes.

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
  tmp_audio_path text,            -- temporary server copy; null once analysis deletes it
  saved_device_id text,           -- which device kept the audio (random id per browser install); null if not saved
  saved_device_label text,        -- "iPhone", "MacBook", for display
  duration_s numeric,
  device text,                    -- user agent, for iPhone vs laptop comparisons
  status text,                    -- 'uploaded' | 'processing' | 'done' | 'failed'
  error text,
  created_at timestamptz default now()
)

analyses (
  recording_id uuid primary key references recordings,
  transcript jsonb,               -- words with start/end, fillers flagged
  features jsonb,                 -- wpm, pauses, semitone SD, end drops, upspeak ratio, noise floor, word choice counts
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
| **Mon 14** | Free accounts: Supabase, Vercel Hobby, Groq, Hugging Face (note the real free limits from the Groq console's limits page). Monorepo (`web/` Next.js PWA, `analysis/` FastAPI), magic-link login, schema plus security rules, seed prompts and exercises | Sign in on your phone and laptop; see an empty home screen |
| **Tue 15** | Recorder (timer, level meter, auto gain off), save to the device (IndexedDB) and play back from there, temporary upload to Storage, `recordings` row. `/analyze` stub: download, ffmpeg, duration, delete the temporary copy | Record on iPhone Safari and laptop Chrome; play it back after closing and reopening the app; see the server report the right duration and the temporary file disappear from Storage |
| **Wed 16** | Groq transcript, WPM, pauses, fillers, word choice counts, parselmouth pitch, librosa loudness, the 4 measured scores, unit tests. Record 6 test clips on purpose: fast, slow, monotone, lively, trailing off, filler-heavy | Run the analyzer on the 6 clips from the command line; each clip's bad metric scores lowest. Hand-check fillers on 10 clips |
| **Thu 17** | Tonality call, save analyses and scores, scorecard screen (weakest highlighted, transcript with fillers, pitch line, agree taps, word choice card) | Record on your phone and get a full scorecard in under 30 seconds |
| **Fri 18** (Day 5, done 16 Dec) | Focus week, exercise screen, the checks for one exercise per metric (R1, P1, M1, V2, T2), streak view | Do today's exercise, see pass or fail, streak shows 1 |
| **Sat 19** (Day 6) | **Scores out of 10** (#57 analysis, #62 screens; old takes re-scored). **The app's 5 exercises** (#58, Aditya's list; the rest stay in the library). **Three screens as tabs** (#59 tabs and Stage, #60 Dashboard, #61 Profile): Stage (today's take and exercise, with the scorecard and exercise result opening from it), Dashboard (streak, focus weeks, each metric over time, past takes), Profile (name, 5 words, time zone, recordings on this device, sign out) | A take scores out of 10 with no 10 unless it's near-perfect; you move between Stage, Dashboard and Profile from the tabs; Dashboard shows your real history; Profile saves your name, so Stage greets you by it |
| **Sun 20** (Day 7) | **Onboarding** (moved from Day 6): 5 words, mic check, 2-minute baseline that starts the first focus week. Error states still missing (too noisy). Calibration on the 10-point bands: you and Prashasti each record 5 clips, score them by ear blind, compare with the app, adjust thresholds. Final deploy check of both Vercel projects | Prashasti signs up fresh on her phone and gets through onboarding without help; both of you use it on real phones; v1 done |

**Out of v1 (16 Dec):** the progress chart's 30-day and all-time ranges if Day 6 runs long (7 days first), the other 15 exercises in the library, and the remaining exercise checks.

## 1.8 Costs: $0, and where the free limits bite

Every service is on its free plan, so the bill is **$0 a month**. The real constraint is free-plan limits, not money.

Usage per active user per day: 1 daily recording (90 s) plus about 1.3 exercise attempts (about 75 s each), so about 190 s of audio, 2.3 transcription requests and 1.5 tonality calls of about 3,400 tokens each.

**Groq free plan.** Confirmed on 12 Dec 2026 in the Groq console (organisation Pradi Labs, Settings, Limits); they match the third-party reports. The limits are set per organisation and can be split per project. One unconfirmed blog reports a cut to 100 requests per model per day from 14 Dec 2026: **check the limits page again on Mon 14 Dec**.

| Groq model | Free limit (console, 12 Dec 2026) | 2 users need per day | 100 users need per day |
|---|---|---|---|
| `whisper-large-v3-turbo` | 20 requests/min; 2,000 requests/day; 7,200 audio s/hour; 28,800 audio s/day | 5 requests, 380 s | 230 requests, 19,000 s: fits, but a busy morning hour could pass 7,200 s |
| `openai/gpt-oss-120b` | 30 requests/min; 1,000 requests/day; 8,000 tokens/min; 200,000 tokens/day | 3 calls, about 10,000 tokens | 150 calls, about 510,000 tokens: **does not fit** |
| `qwen/qwen3.8-27b` (fallback) | same as gpt-oss-120b, separate allowance | not needed | together with gpt-oss, still short |

Notes on the tokens-per-minute cap: 8,000 tokens per minute means only about 2 tonality calls a minute. With 2 users that never matters; with many users the service must queue and retry on "429 too many requests".

**Everything else, free plans:**

| Service | Free plan (verify) | 2 users | 100 users |
|---|---|---|---|
| Vercel Hobby (web app) | Free for non-commercial use | Fits | Fits while the app is free and non-commercial |
| Supabase Free (login, database, files) | 500 MB database, 1 GB files, 2 projects; pauses after 7 days without activity | Fits for years (about 4 MB of data a month; audio is kept on devices, not here) | Database grows about 170 MB a month: drop pitch tracks older than 30 days to stay under 500 MB |
| Vercel Hobby (analysis project) | Python functions, 500 MB per function; shares the Hobby account's monthly function limits with the web app (**verify** the numbers) | Fits | A cold start adds a few seconds to the first analysis after a quiet spell |

**Bottom line:**

- **2 users: $0, comfortably inside every free limit.**
- **About 100 users: $0 is not realistic with the tonality judge on every recording.** Free tonality capacity is roughly 50 to 60 calls a day per model (the token limit runs out before the request limit), so about 100 to 120 a day across both models. To stay at $0 near 100 users: judge tonality only on the daily recording (not exercises), shrink the prompt to about 1,500 tokens by sending per-sentence numbers instead of raw pitch, and show "Tonality: back tomorrow" when both models are out. Past that, the cheapest step up is Groq's pay-as-you-go Developer plan, which is a cost decision for later.

## 1.9 Risks

| Risk | What goes wrong | Mitigation |
|---|---|---|
| **Mic quality and device differences** | iPhone and laptop give different loudness and pitch quality; phone auto gain flattens volume variety | Store the device per recording; compare scores per device; volume only uses relative measures; mic check at onboarding |
| **Background noise** | Fans, traffic and hostel chatter confuse pitch and silence detection | Measure the noise floor in the first half-second and in silences; if signal-to-noise is under about 15 dB (verify), warn "too noisy" and mark the scores low-confidence instead of showing a confident wrong number |
| **Accents and Hinglish** | Whisper makes more mistakes on Indian English, mangles Hindi words, and drops fillers; US pace norms may not fit | Set language to English for v1; add Indian fillers to the list; calibrate rate bands on your own clips; Hinglish support is a later item |
| **Whisper tidies the transcript** | Word choice counts miss repeats and slips Whisper cleaned up; a later grammar check would read a cleaner version than what was said | Word choice is not scored; grammar stays out of v1; hand-check transcripts on the same 10 clips as fillers |
| **Whisper hides fillers** | Filler count reads near zero even when you said "um" 10 times | Filler-seeded prompt; hand-check 10 clips on Day 3; fall back to showing fillers as "beta" |
| **Scores don't match how a person hears it** | The app says melody 4, your ear says flat | Agree/disagree taps on every metric; blind ear-vs-app calibration on Day 7; thresholds live in one config file with a version number, so re-scoring is a single command |
| **Tonality judgement wobbles** | Same clip, different score on a re-run | Labelled "Judgement" with reasons; a fixed test set of 10 clips re-run after every prompt change |
| **Pitch tracking errors** | Laughs, creaky voice and breathy endings produce octave jumps | Two-pass pitch range per speaker; drop frames that jump more than an octave in 20 ms |
| **Voice data privacy** | Recordings are personal | Audio is kept only on the user's own device; the server's temporary copy is deleted after analysis; row-level security on scores and transcripts; "Delete all" in settings |
| **Losing recordings on the device** | Cleared browser data, an uninstall, or iPhone's 7-day rule for sites not on the home screen wipes the audio | Ask the browser for persistent storage; onboarding asks iPhone users to add the app to the home screen; "Save a copy" to Files or Downloads; scores and transcripts are on the server, so only the audio is ever lost |

---

# 2. UI

## 2.1 Screens and flow

**Three main screens, as tabs at the bottom** (changed 16 Dec):

| Tab | What it's for | What's on it |
|---|---|---|
| **Stage** | Practice | Greeting, this week's focus and day N of 7, today's exercise (Start, or ticked once passed), today's take (Record), the last take. Record, the scorecard and the exercise screens open from here, full screen, and come back to it |
| **Dashboard** | Progress | Current and longest streak with the week's dots, the focus week (metric, start score → latest), each metric's score over time (out of 10), past focus weeks, past takes that open their scorecard |
| **Profile** | Personalisation | Your name (the greeting), your 5 words (fed to the tonality judge), time zone, "Save recordings on this device" with space used and delete, sign out |

Other screens, outside the tabs:

1. Sign in (6-digit code)
2. Onboarding (Day 7): your 5 words (p.05), mic check (10 seconds of reading, noise and level check), baseline recording (2 minutes on a workbook p.03 question) and its scorecard, which announces the focus week
3. Record, Scorecard and Exercise, opened from Stage

First open:

```
Sign in → 5 words → Mic check → Baseline (2 min) → "Listening back..." → Scorecard
   → "This week's focus: Melody" → First exercise → Streak: day 1 → Stage
```

Daily routine (about 5 minutes):

```
Stage → Today's exercise (1-2 min) → pass → Daily recording (60-90 s) → Scorecard → Stage
                                     fail → "Try again" (up to 3 tries, the streak still needs a pass)
Each week → Performance → focus below 8: same focus · 8 or more: new weakest · 4th Performance: the one longest ago
```

## 2.2 Wireframes

**Stage** (was Home; the streak moved to Dashboard, tabs at the bottom)

```
┌──────────────────────────────────┐
│ Mic Drop                         │
│ Hey Aditya.                      │
│                                  │
│  THIS WEEK'S FOCUS  (day 3 of 7) │
│  ┌────────────────────────────┐  │
│  │ MELODY        4 → 6 ↑      │  │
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
│ [Stage]  [Dashboard]  [Profile]  │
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
│  Overall 6.4 / 10  (+0.8 ↑)      │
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
│  Word choice     not scored      │
│  Variety 0.68 · "really" ×7      │
│  Hedges 3/min · "I think" ×5     │
│                                  │
│  [ Transcript (fillers marked) ] │
│  [ Play ▶ ]  [ Save a copy ⤓ ]   │
│  (or: "Audio saved on your       │
│   iPhone")                       │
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

**Dashboard** (was Progress; scores are now out of 10)

```
┌──────────────────────────────────┐
│ Dashboard       [7d] [30d] [All] │
│                                  │
│  Longest streak 9 · Current 6    │
│                                  │
│ 10 ┤                    ●        │
│  8 ┤        ●   ●   ●            │  ← Melody
│  6 ┤    ●                        │
│  4 ┤●                            │
│    └─┬───┬───┬───┬───┬───┬──     │
│      W1  W2  W3  W4  W5  W6      │
│                                  │
│  Rate      8 ─────── 8           │
│  Pause     4 ↗────── 6           │
│  Melody    4 ↗↗───── 8  ★        │
│  Volume    6 ─────── 6           │
│  Tonality  5 ↗────── 6 (judged)  │
│                                  │
│  Focus weeks: Melody ✓ · Pause ✓ │
│  · Rate (now)                    │
└──────────────────────────────────┘
```

**Profile**

```
┌──────────────────────────────────┐
│ Profile                          │
│                                  │
│  Name          Aditya        ›   │
│  Your 5 words  calm, sure, …  ›  │
│  Time zone     India (IST)   ›   │
│                                  │
│  RECORDINGS                      │
│  Save on this device      [on]   │
│  142 MB used                     │
│  Delete older than 30 days       │
│                                  │
│  Sign out                        │
│ [Stage]  [Dashboard]  [Profile]  │
└──────────────────────────────────┘
```

## 2.3 Design direction

Backstage at an open mic: a near-black stage background, a warm spotlight yellow (#FFC83D) for the record button, the streak and wins, coral (#FF6B5B) for the weakest metric only, chunky rounded type; copy sounds like a friend hyping you up from the front row ("Mic's hot. Go." / "That pause? Chef's kiss." / "Flat as a Monday. Siren time."), never a teacher.

---

## Open questions (defaults used above)

1. Deadline: Sun 20 Dec assumed. If Fri 18, use the cut line in 1.7.
2. Budget: $0. Tonality uses Groq's free `openai/gpt-oss-120b`, with `qwen/qwen3.8-27b` as the fallback.
3. Focus: locked for a week (workbook p.13), not re-picked daily. Since #144, kept until a Performance scores it 8, for at most 4 Performances.
4. English only for v1; Hinglish later.
