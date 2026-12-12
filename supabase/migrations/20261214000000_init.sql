-- Mic Drop v1 schema. Source: docs/plan.md section 1.6.
-- Run once in the Supabase SQL editor (or `supabase db push`).
--
-- Security model:
-- * Every user table has user_id and row-level security: you only ever see your own rows.
-- * The browser can create recordings and its calibration taps. Scores, analyses and
--   exercise results are written only by the analysis service, using the service-role key
--   (which bypasses RLS), so a user can't give themselves a 5.
-- Change from the plan: analyses also carries user_id, so its security rule is one line.

-- ---------- Profiles ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  five_words text[] not null default '{}',          -- workbook p.05
  timezone text not null default 'Asia/Kolkata',
  onboarded_at timestamptz,                         -- set when onboarding finishes
  created_at timestamptz not null default now()
);

-- A profile row appears as soon as someone signs in for the first time.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, split_part(new.email, '@', 1));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Content (same for everyone) ----------
create table public.prompts (
  id text primary key,                               -- 'wb-superpower'
  text text not null,
  category text not null check (category in ('warmup', 'interview', 'pitch', 'story')),
  source text
);

create table public.exercises (
  id text primary key,                               -- 'M1-siren'
  metric text not null check (metric in ('rate', 'pause', 'melody', 'volume', 'tonality')),
  title text not null,
  source text not null,
  instruction text not null,                         -- the one line on the exercise card
  steps jsonb not null,
  duration_s int not null,
  script text,                                       -- passage to read aloud, if any
  goal text not null,                                -- "Goal: 10 or more semitones of range."
  check_type text not null,
  check_params jsonb not null default '{}',
  basis text not null default 'measured' check (basis in ('measured', 'judgement'))
);

-- ---------- Recordings and results ----------
create table public.recordings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null check (kind in ('baseline', 'daily', 'exercise', 'mic_check')),
  prompt_id text references public.prompts,
  exercise_id text references public.exercises,
  tmp_audio_path text,              -- temporary server copy; null once analysis deletes it
  saved_device_id text,             -- random id per browser install; null if not saved on device
  saved_device_label text,          -- "iPhone", "MacBook", for display
  duration_s numeric,
  mime_type text,
  device text,                      -- user agent, for iPhone vs laptop comparisons
  status text not null default 'uploaded'
    check (status in ('uploaded', 'processing', 'done', 'failed')),
  error text,
  created_at timestamptz not null default now()
);
create index on public.recordings (user_id, created_at desc);

create table public.analyses (
  recording_id uuid primary key references public.recordings on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  transcript jsonb,                 -- words with start/end, fillers flagged
  features jsonb,                   -- wpm, pauses, semitone SD, end drops, word choice counts...
  pitch_track jsonb,                -- semitones every 20 ms
  analyzer_version text not null,
  created_at timestamptz not null default now()
);

create table public.scores (
  id uuid primary key default gen_random_uuid(),
  recording_id uuid not null references public.recordings on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  metric text not null check (metric in ('rate', 'pause', 'melody', 'volume', 'tonality')),
  score smallint check (score between 0 and 5),     -- null = couldn't be scored
  value numeric,                    -- the measured number (152 wpm); null for tonality
  basis text not null check (basis in ('measured', 'judgement')),
  detail jsonb,                     -- deductions, reasons, quotes
  user_agrees boolean,              -- the calibration tap
  created_at timestamptz not null default now(),
  unique (recording_id, metric)
);
create index on public.scores (user_id, metric, created_at);

create table public.focus_weeks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  metric text not null check (metric in ('rate', 'pause', 'melody', 'volume', 'tonality')),
  start_date date not null,
  baseline_recording_id uuid references public.recordings,
  created_at timestamptz not null default now()
);
create index on public.focus_weeks (user_id, start_date desc);

create table public.exercise_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  exercise_id text not null references public.exercises,
  recording_id uuid references public.recordings on delete set null,
  local_date date not null,         -- in the user's timezone
  passed boolean,
  result jsonb,                     -- the check's numbers
  created_at timestamptz not null default now()
);
create index on public.exercise_sessions (user_id, local_date desc);

-- ---------- Row-level security ----------
alter table public.profiles enable row level security;
alter table public.prompts enable row level security;
alter table public.exercises enable row level security;
alter table public.recordings enable row level security;
alter table public.analyses enable row level security;
alter table public.scores enable row level security;
alter table public.focus_weeks enable row level security;
alter table public.exercise_sessions enable row level security;

-- Content: any signed-in user can read; nobody edits from the app.
create policy "read prompts" on public.prompts for select to authenticated using (true);
create policy "read exercises" on public.exercises for select to authenticated using (true);

-- Profiles: read and edit your own.
create policy "read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "update own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Recordings: create, read and update your own (status and device fields).
create policy "read own recordings" on public.recordings
  for select to authenticated using (user_id = (select auth.uid()));
create policy "create own recordings" on public.recordings
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update own recordings" on public.recordings
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own recordings" on public.recordings
  for delete to authenticated using (user_id = (select auth.uid()));

-- Results: read only. Written by the analysis service.
create policy "read own analyses" on public.analyses
  for select to authenticated using (user_id = (select auth.uid()));
create policy "read own scores" on public.scores
  for select to authenticated using (user_id = (select auth.uid()));
create policy "read own focus weeks" on public.focus_weeks
  for select to authenticated using (user_id = (select auth.uid()));
create policy "read own exercise sessions" on public.exercise_sessions
  for select to authenticated using (user_id = (select auth.uid()));

-- The one thing a user may change on a score: the agree / disagree tap.
create policy "tap own scores" on public.scores
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke update on public.scores from authenticated;
grant update (user_agrees) on public.scores to authenticated;

-- Profiles: users may not change their own id or created_at.
revoke update on public.profiles from authenticated;
grant update (display_name, five_words, timezone, onboarded_at) on public.profiles to authenticated;

-- ---------- Streaks (computed, never stored) ----------
-- A day counts if any exercise was passed that day. A streak survives until the
-- end of the next day, so "current" is the run that ended today or yesterday.
create view public.streaks with (security_invoker = true) as
with days as (
  select distinct user_id, local_date
  from public.exercise_sessions
  where passed
),
islands as (
  select user_id, local_date,
         local_date - (row_number() over (partition by user_id order by local_date))::int as grp
  from days
),
runs as (
  select user_id, max(local_date) as end_date, count(*)::int as length
  from islands
  group by user_id, grp
)
select r.user_id,
       coalesce(max(r.length) filter (
         where r.end_date >= (now() at time zone p.timezone)::date - 1
       ), 0) as current_streak,
       max(r.length) as longest_streak,
       max(r.end_date) as last_done
from runs r
join public.profiles p on p.id = r.user_id
group by r.user_id, p.timezone;

-- ---------- Temporary audio storage ----------
-- Private bucket. Files live at tmp/{user_id}/{recording_id}.{ext} only until analysis
-- finishes; the analysis service deletes them. Audio is kept on the user's device.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recordings', 'recordings', false, 26214400,
        array['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-m4a'])
on conflict (id) do nothing;

create policy "upload own temp audio" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'recordings'
    and (storage.foldername(name))[1] = 'tmp'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
create policy "read own temp audio" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'recordings'
    and (storage.foldername(name))[1] = 'tmp'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
