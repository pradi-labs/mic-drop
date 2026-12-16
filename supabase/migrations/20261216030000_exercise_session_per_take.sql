-- #40: one exercise session per take, so the analysis service can upsert on recording_id
-- (a retry overwrites the row instead of adding a second one for the same day).
create unique index exercise_sessions_recording_id_key on public.exercise_sessions (recording_id);
