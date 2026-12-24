-- Practice reminder: one time a day, set in Profile, sent as a push notification.
-- The analysis service sends them (analysis/app/reminders.py). The next migration schedules it.

alter table public.profiles
  add column reminder_time time,      -- in the user's own time zone; null = off
  add column reminder_sent_on date;   -- the last day handled. Server only: not granted below

grant update (reminder_time) on public.profiles to authenticated;

-- One row per browser that said yes to notifications. The browser reaches it only through the
-- two functions below, so nobody can read an endpoint back, not even their own.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- An endpoint belongs to the browser, not the person: if someone else signs in there, it moves
-- to them, so the last person's reminders stop showing on it.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (me, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  -- Ten devices is plenty; the oldest go first.
  delete from public.push_subscriptions
  where id in (
    select id from public.push_subscriptions where user_id = me order by created_at desc, id offset 10
  );
end;
$$;

create function public.delete_push_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

-- The clock on someone's wall. A zone Postgres doesn't know (users can write that column) falls
-- back to India, like the app, instead of stopping everyone's reminders.
create function public.wall_clock(p_zone text, p_at timestamptz)
returns timestamp
language plpgsql
stable
set search_path = ''
as $$
begin
  return p_at at time zone p_zone;
exception when others then
  return p_at at time zone 'Asia/Kolkata';
end;
$$;

-- Picking a time that has already gone today starts tomorrow, not right now.
create function public.reminder_time_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.reminder_time is not null then
    new.reminder_sent_on := (public.wall_clock(new.timezone, now()) - new.reminder_time::interval)::date;
  end if;
  return new;
end;
$$;

create trigger on_reminder_time_changed
  before update on public.profiles
  for each row
  when (old.reminder_time is distinct from new.reminder_time or old.timezone is distinct from new.timezone)
  execute function public.reminder_time_changed();

-- Whose time came in the last hour (room for a failed run) and hasn't been handled. `day` is the day the reminder
-- belongs to, so one set for 23:58 and sent at 00:01 still counts for the day before.
-- Someone who already passed an exercise that day is left out.
create function public.reminders_due(p_at timestamptz default now())
returns table (user_id uuid, day date)
language sql
stable
set search_path = ''
as $$
  select p.id, t.day
  from public.profiles p
  cross join lateral (select public.wall_clock(p.timezone, p_at) as wall) w
  cross join lateral (select (w.wall - p.reminder_time::interval)::date as day) t
  where p.reminder_time is not null
    and w.wall - (t.day + p.reminder_time) < interval '1 hour'
    and (p.reminder_sent_on is null or p.reminder_sent_on < t.day)
    and exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
    and not exists (
      select 1 from public.exercise_sessions e
      where e.user_id = p.id and e.passed and e.local_date = t.day
    );
$$;

-- Marks them handled and returns where to send. Marking comes first, so two runs at once never
-- remind anyone twice. has_streak: they passed an exercise the day before.
create function public.claim_reminders(p_at timestamptz default now())
returns table (subscription_id uuid, endpoint text, p256dh text, auth text, has_streak boolean)
language sql
set search_path = ''
as $$
  with claimed as (
    update public.profiles p
    set reminder_sent_on = d.day
    from public.reminders_due(p_at) d
    where p.id = d.user_id
      and (p.reminder_sent_on is null or p.reminder_sent_on < d.day)
    returning p.id, d.day
  )
  select s.id, s.endpoint, s.p256dh, s.auth,
         exists (
           select 1 from public.exercise_sessions e
           where e.user_id = c.id and e.passed and e.local_date = c.day - 1
         )
  from claimed c
  join public.push_subscriptions s on s.user_id = c.id;
$$;

revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
revoke execute on function public.delete_push_subscription(text) from public, anon;
revoke execute on function public.reminders_due(timestamptz) from public, anon, authenticated;
revoke execute on function public.claim_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
grant execute on function public.delete_push_subscription(text) to authenticated;
grant execute on function public.reminders_due(timestamptz) to service_role;
grant execute on function public.claim_reminders(timestamptz) to service_role;
