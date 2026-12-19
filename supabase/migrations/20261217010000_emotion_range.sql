-- Emotion range: the tonality exercise. You read the same 3 neutral sentences in a flat voice,
-- then in 3 emotions, and the analysis service scores how far and how differently each emotion
-- moved your voice from the flat take.
--
-- Security model, same as the rest of the schema:
-- * emotions and emotion_sentences are content: any signed-in user can read them.
-- * The browser creates its own emotion session (status 'recording', no scores) and tags each
--   take on its recordings row. Everything scored is written only by the analysis service.
-- * A take can only point at a session of the same user: the foreign keys include user_id.
-- * Emotion takes never write to `scores` and never start a focus week: 'emotion' is not one
--   of the scored kinds in analysis/app/focus.py.

-- ---------- Content (same for everyone) ----------
create table public.emotions (
  id text primary key,                               -- 'angry'
  label text not null,                               -- 'Angry'
  category text not null check (category in ('high_energy', 'low_energy', 'social')),
  arousal numeric not null check (arousal between -1 and 1),
  valence numeric not null check (valence between -1 and 1),
  cue text not null,                                 -- the one line shown while recording
  ml_label text,                                     -- the speech emotion model's label, if it has one
  reference_profile jsonb not null                   -- expected change from the neutral take, per feature
);

create table public.emotion_sentences (
  id text primary key,                               -- 's01'
  text text not null,
  syllables smallint not null check (syllables > 0)  -- for the speaking rate, counted by build-seed
);

-- ---------- Sessions and takes ----------
create table public.emotion_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  sentence_ids text[] not null check (cardinality(sentence_ids) between 2 and 3),
  emotions text[] not null check (cardinality(emotions) = 3),
  local_date date not null,                          -- in the user's timezone, set by the browser
  status text not null default 'recording'
    check (status in ('recording', 'scoring', 'done', 'failed')),
  range_score smallint check (range_score between 0 and 10),
  distinctness smallint check (distinctness between 0 and 10),
  result jsonb,                                      -- per emotion: score, reason, tip, deltas
  error text,
  scoring_started_at timestamptz,                    -- a run stuck in 'scoring' can be retried after a while
  analyzer_version text,
  created_at timestamptz not null default now(),
  unique (id, user_id)                               -- so takes can point at (session, user)
);
create index on public.emotion_sessions (user_id, created_at desc);

create table public.emotion_takes (
  id uuid primary key default gen_random_uuid(),
  recording_id uuid not null unique references public.recordings on delete cascade,
  session_id uuid not null,
  user_id uuid not null references public.profiles on delete cascade,
  emotion text not null,                             -- 'neutral' or an emotions.id
  features jsonb,                                    -- flat named numbers, for scoring now and labelling later
  ml jsonb,                                          -- the speech emotion model's answer; null while it's off
  score smallint check (score between 0 and 10),     -- null for the neutral take
  detail jsonb,
  created_at timestamptz not null default now(),
  foreign key (session_id, user_id) references public.emotion_sessions (id, user_id) on delete cascade
);
create index on public.emotion_takes (session_id);

-- ---------- Recordings: the new kind, and each take's session and emotion ----------
alter table public.recordings drop constraint recordings_kind_check;
alter table public.recordings add constraint recordings_kind_check
  check (kind in ('baseline', 'daily', 'exercise', 'mic_check', 'emotion'));
alter table public.recordings
  add column emotion_session_id uuid,
  add column emotion text,
  add constraint recordings_emotion_session_fkey foreign key (emotion_session_id, user_id)
    references public.emotion_sessions (id, user_id) on delete cascade,
  add constraint recordings_emotion_tagged check (
    kind <> 'emotion' or (emotion_session_id is not null and emotion is not null)
  );
create index on public.recordings (emotion_session_id) where emotion_session_id is not null;

-- ---------- Row-level security ----------
alter table public.emotions enable row level security;
alter table public.emotion_sentences enable row level security;
alter table public.emotion_sessions enable row level security;
alter table public.emotion_takes enable row level security;

create policy "read emotions" on public.emotions for select to authenticated using (true);
create policy "read emotion sentences" on public.emotion_sentences for select to authenticated using (true);

create policy "read own emotion sessions" on public.emotion_sessions
  for select to authenticated using (user_id = (select auth.uid()));
-- The browser starts its own session, unscored. It can't update or delete it afterwards.
create policy "start own emotion session" on public.emotion_sessions
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'recording'
    and range_score is null
    and distinctness is null
    and result is null
    and error is null
    and scoring_started_at is null
    and analyzer_version is null
  );

create policy "read own emotion takes" on public.emotion_takes
  for select to authenticated using (user_id = (select auth.uid()));
