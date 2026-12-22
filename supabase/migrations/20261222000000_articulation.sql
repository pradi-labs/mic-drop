-- #123: the tongue twister exercise, in a new Green Room group, Articulation.
-- Only exercises can be in it: scores and focus weeks keep their five metrics, so it never becomes
-- a score or a week's focus. The app shows the day's twister (web/src/lib/stage/twisters.ts) and
-- the analysis checks it (analysis/app/twister.py).
-- Safe before or after the code is live: older code lists only the five metrics.
-- Production has no migrations table: apply this as plain SQL.
alter table public.exercises drop constraint if exists exercises_metric_check;
alter table public.exercises add constraint exercises_metric_check
  check (metric in ('rate', 'pause', 'melody', 'volume', 'tonality', 'articulation'));

insert into public.exercises (id, metric, title, source, instruction, steps, duration_s, script, goal, check_type, check_params, basis, in_app, green_room) values
  ('A1-tongue-twister', 'articulation', 'Tongue twister', 'Traditional speech drill', 'Say today''s twister three times, clearly and at a good pace.', '["Read the twister slowly once, in your head or out loud.","Tap to start, then say it three times in a row.","Keep every word clear. Pick up the pace only as fast as you stay clean."]'::jsonb, 60, null, 'Goal: 85% clear, at 110+ words a minute.', 'tongue_twister', '{"times":3,"min_share":0.85,"min_pace_wpm":110}'::jsonb, 'measured', false, true)
on conflict (id) do update set
  metric = excluded.metric, title = excluded.title, source = excluded.source,
  instruction = excluded.instruction, steps = excluded.steps, duration_s = excluded.duration_s,
  script = excluded.script, goal = excluded.goal, check_type = excluded.check_type,
  check_params = excluded.check_params, basis = excluded.basis, in_app = excluded.in_app, green_room = excluded.green_room;
