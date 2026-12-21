-- #116: a Performance's focus starts on the day of the Performance, not the next Monday.
-- Rows saved before this start on a later Monday: move each to the day its Performance was
-- taken (the user's own day). Earliest first, so a row moving back frees its Monday for the
-- next one. A row whose day is already taken stays where it is.
do $$
declare r record;
begin
  for r in
    select f.id, f.user_id, (rec.created_at at time zone coalesce(p.timezone, 'Asia/Kolkata'))::date as on_day
    from public.focus_weeks f
    join public.recordings rec on rec.id = f.baseline_recording_id and rec.kind = 'performance'
    left join public.profiles p on p.id = f.user_id
    where f.start_date > (rec.created_at at time zone coalesce(p.timezone, 'Asia/Kolkata'))::date
    order by f.start_date
  loop
    update public.focus_weeks set start_date = r.on_day
    where id = r.id
      and not exists (select 1 from public.focus_weeks g where g.user_id = r.user_id and g.start_date = r.on_day);
  end loop;
end $$;
