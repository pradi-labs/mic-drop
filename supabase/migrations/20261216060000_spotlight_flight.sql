-- Spotlight Flight (plan 1.5a, "Volume flyer"): the Volume exercise as a game. The mic mark flies
-- on your voice through 10 gaps; clear 7 to pass. It's played and checked on the phone with no
-- recording, so the web app saves the round itself, which needs an insert rule for game rows.

insert into public.exercises (id, metric, title, source, instruction, steps, duration_s, script, goal, check_type, check_params, basis)
values (
  'V5-spotlight-flight',
  'volume',
  'Spotlight Flight',
  'Mic Drop game (plan 1.5a)',
  'Fly the mic through the gaps with your voice: louder lifts it, softer lowers it.',
  '["Say \"one, two, three\" softly, then loudly, so the game learns your voice.", "Keep talking the whole way: low gaps want your soft voice, high ones your loud voice.", "Hold the long gaps with the same energy to the very end."]',
  60,
  null,
  'Goal: clear 7 of the 10 gaps.',
  'game',
  '{"gates": 10, "pass": 7}',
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
