-- #58: the app offers one exercise per metric; the rest stay in the library and aren't shown.
-- Stage and the scorecard's "Fix it" open the in_app exercise for a metric (web/src/lib/exercise/inApp.ts),
-- and /analyze refuses an exercise take whose exercise isn't in_app.
-- The 5, decided 19 Dec (#81): Pace lock, Swap the um, Siren, Spotlight Flight, Emotion range.
-- Production has no migrations table: apply this as plain SQL.
alter table public.exercises add column if not exists in_app boolean not null default false;

update public.exercises
set in_app = id in ('R1-pace-lock', 'P1-swap-the-um', 'M1-siren', 'V5-spotlight-flight', 'T5-emotion-range');
