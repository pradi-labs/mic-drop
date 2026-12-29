-- #158: Siren is done with sentences now, not on "ooo". The check is the same,
-- your range over the whole take, but the goal goes from 10 semitones to 8: in speech, 10 needs a
-- slide of more than an octave on every sentence. Past takes keep the result they got.
-- Apply this AFTER the code is live, or the old screen gets the new steps.
-- Production has no migrations table: apply this as plain SQL.
update public.exercises set
  source = 'Singing and voice-therapy warm-up',
  instruction = 'Slide your voice up through one sentence, then down through the next.',
  steps = '["Read each sentence as it appears. The next one comes by itself.", "On “Go up”, start low and climb all the way to your highest.", "On “Come down”, start high and slide to your lowest. Make it bigger than feels normal."]'::jsonb,
  duration_s = 180,
  goal = 'Goal: 8 or more semitones of range.',
  check_params = '{"min_semitones":8,"low_pct":10,"high_pct":90}'::jsonb
where id = 'M1-siren';
