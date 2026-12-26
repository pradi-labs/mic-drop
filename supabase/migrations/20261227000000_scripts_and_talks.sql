-- Marked script (docs/prd-marked-script.md), step 1: scripts and their marks, and the talk from
-- Plan my prep, which was only in the browser until now. Both private to each person.

create table public.scripts (
  id uuid primary key,                -- made in the browser, so a save can be tried again safely
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  title text not null check (length(title) between 1 and 80),
  body text not null check (length(body) between 1 and 30000),
  -- [{"text", "cues": [], "pause": false, "why": null, "end": false}], in order. The web app
  -- checks it again when it reads it (web/src/lib/greenroom/script.ts).
  phrases jsonb not null default '[]'
    check (jsonb_typeof(phrases) = 'array' and length(phrases::text) <= 300000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.scripts (user_id, updated_at desc);

create function public.touch_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger scripts_updated_at before update on public.scripts
  for each row execute function public.touch_updated_at();

alter table public.scripts enable row level security;
revoke all on public.scripts from anon;
create policy "read own scripts" on public.scripts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "add own scripts" on public.scripts
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change own scripts" on public.scripts
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own scripts" on public.scripts
  for delete to authenticated using (user_id = (select auth.uid()));

-- When each person last asked the AI to mark a part, so one person can't use up the free allowance
-- everyone shares. Only claim_script_marking() touches it.
create table public.script_markings (
  user_id uuid primary key references public.profiles on delete cascade,
  asked timestamptz[] not null
);
alter table public.script_markings enable row level security;
revoke all on public.script_markings from anon, authenticated;

-- Takes one of the caller's 15 markings in any 24 hours (the longest script has five parts, so
-- that's three goes at it). False when there are none left. One statement, so two at once can't
-- both take the last one.
create function public.claim_script_marking() returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.script_markings as m (user_id, asked)
  values (auth.uid(), array[now()])
  on conflict (user_id) do update
    set asked = array(select t from unnest(m.asked) t where t > now() - interval '24 hours') || now()
    where (select count(*) from unnest(m.asked) t where t > now() - interval '24 hours') < 15;
  return found;
end;
$$;
revoke execute on function public.claim_script_marking() from public, anon;
grant execute on function public.claim_script_marking() to authenticated;

-- One talk each. starts_at is the clock time where the talk is, so it has no time zone.
create table public.talks (
  user_id uuid primary key default auth.uid() references public.profiles on delete cascade,
  title text not null check (length(title) between 1 and 60),
  kind text not null check (kind in ('Interview', 'Presentation', 'Toast', 'Pitch')),
  starts_at timestamp not null,
  minutes int not null check (minutes between 1 and 600),
  updated_at timestamptz not null default now()
);
create trigger talks_updated_at before update on public.talks
  for each row execute function public.touch_updated_at();

alter table public.talks enable row level security;
revoke all on public.talks from anon;
create policy "read own talk" on public.talks
  for select to authenticated using (user_id = (select auth.uid()));
create policy "add own talk" on public.talks
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change own talk" on public.talks
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own talk" on public.talks
  for delete to authenticated using (user_id = (select auth.uid()));
