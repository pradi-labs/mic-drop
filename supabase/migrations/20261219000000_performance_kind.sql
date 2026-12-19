-- #83: the weekly Performance gets its own take kind. Its weakest metric becomes next week's
-- focus (analysis/app/focus.py), saved ahead with next Monday as start_date.
alter table public.recordings drop constraint recordings_kind_check;
alter table public.recordings add constraint recordings_kind_check
  check (kind in ('baseline', 'daily', 'performance', 'exercise', 'mic_check', 'emotion'));
