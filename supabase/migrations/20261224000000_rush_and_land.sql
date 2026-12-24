-- #134: Rush and Land replaces Pace lock as the app's rate of speech exercise.
-- Apply this AFTER the code is live: older code can't show the cards or check them. Newer code
-- works either way, and keeps offering Pace lock until this runs.
-- Pace lock's row stays, so past takes and streaks keep theirs; the app just stops offering it.
-- Production has no migrations table: apply this as plain SQL.

-- {"taps": when each story card was tapped, in seconds from the start of the take, "words": how many
-- words each card has}. Only this exercise's takes have it.
alter table public.recordings add column if not exists marks jsonb;

update public.exercises set in_app = false, green_room = false where id = 'R1-pace-lock';

insert into public.exercises (id, metric, title, source, instruction, steps, duration_s, script, goal, check_type, check_params, basis, in_app, green_room) values
  ('R5-rush-and-land', 'rate', 'Rush and Land', 'Storytelling practice', 'Rush the details, then slow right down for the moments that matter.', '["Read a short story. The look of each line tells you the speed.","Then tell a longer one in your own style, on eight cards. The words are there for you.","Go fast through the details and the energy. Slow down for the big moments."]'::jsonb, 300, null, 'Goal: fast cards quicker than your usual, and 2 of 3 big moments 20% slower.', 'rush_and_land', '{"cards":[{"name":"The scene","speed":"fast"},{"name":"The plan","speed":"fast"},{"name":"What went wrong","speed":"slow"},{"name":"Why it mattered","speed":"fast"},{"name":"What you did","speed":"fast"},{"name":"The turning point","speed":"slow"},{"name":"The ending","speed":"fast"},{"name":"What it taught you","speed":"slow"}],"min_s":120,"min_slow":2,"min_fast":3,"min_slower_pct":20,"fast_ratio":1.1,"max_fast_wpm":160,"default_fast_wpm":125}'::jsonb, 'measured', true, true)
on conflict (id) do update set
  metric = excluded.metric, title = excluded.title, source = excluded.source,
  instruction = excluded.instruction, steps = excluded.steps, duration_s = excluded.duration_s,
  script = excluded.script, goal = excluded.goal, check_type = excluded.check_type,
  check_params = excluded.check_params, basis = excluded.basis, in_app = excluded.in_app, green_room = excluded.green_room;
