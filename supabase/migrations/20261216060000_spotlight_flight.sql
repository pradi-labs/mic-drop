-- Spotlight Flight (plan 1.5a, "Volume flyer"): the Volume exercise as a game. The mic mark flies
-- on your voice while you read an 80-second stand-up story, one gap per line at the volume it
-- wants; clear 70% of the lines and two thirds of the punchlines to pass. It's played and checked on the phone with no
-- recording, so the web app saves the round itself, which needs an insert rule for game rows.

insert into public.exercises (id, metric, title, source, instruction, steps, duration_s, script, goal, check_type, check_params, basis)
values (
  'V5-spotlight-flight',
  'volume',
  'Spotlight Flight',
  'Mic Drop game (plan 1.5a)',
  'Read a short stand-up story aloud and fly the mic on your voice: louder lifts it, softer lowers it.',
  '["Say \"one, two, three\" softly, then loudly, so the game learns your voice.", "Read each line as it comes up: CAPITAL words go high and loud, asides go low.", "Hold the end of every sentence right to the last word."]',
  80,
  null,
  'Goal: clear 7 in 10 lines, including two thirds of the punchlines.',
  'game',
  '{"pass_share": 0.7, "punchline_share": 0.67}',
  'measured'
)
on conflict (id) do nothing;

-- Only a game's own result, for yourself, with no recording behind it. Checked takes still come
-- only from the analysis service.
create policy "save own game results" on public.exercise_sessions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and recording_id is null
    and exercise_id in (select id from public.exercises where check_type = 'game')
  );
