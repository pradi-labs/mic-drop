-- #44 review: two takes analysed at the same moment could each start a focus week on the same
-- day. With this index the second insert fails; the analysis service logs it and keeps the first
-- (main._focus never fails a take), so the user still has one week.
create unique index focus_weeks_user_start_key on public.focus_weeks (user_id, start_date);
