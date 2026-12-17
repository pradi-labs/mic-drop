-- #57: scores go from 0 to 5 to 0 to 10, so a 10 is near-perfect only and every score has room
-- to improve (plan 1.4). Old takes are re-scored from their saved numbers by
-- `python -m app.rescore` (analysis/), which writes the UPDATE statements to apply after this.
alter table public.scores drop constraint scores_score_check;
alter table public.scores add constraint scores_score_check check (score between 0 and 10);
