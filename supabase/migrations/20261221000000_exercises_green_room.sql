-- #81: the Green Room lists the app's 5 exercises (in_app, #58) plus extras from the library.
-- An extra is listed only when the analysis can check it: Land the last word (end_drop) and
-- Land it down (falling_endings). /analyze accepts a take for any green_room exercise.
-- Every in_app exercise is in the Green Room too, so the constraint keeps the two in step.
-- Production has no migrations table: apply this as plain SQL.
alter table public.exercises add column if not exists green_room boolean not null default false;

update public.exercises
set green_room = in_app or id in ('V2-land-the-last-word', 'T2-land-it-down');

alter table public.exercises drop constraint if exists exercises_in_app_is_green_room;
alter table public.exercises add constraint exercises_in_app_is_green_room check (green_room or not in_app);
