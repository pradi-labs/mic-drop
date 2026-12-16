-- Sign-in handoff: on iPhone the home screen app and Safari keep separate cookies, and an email
-- link always opens in Safari. The app that asked for the link puts a random key in it
-- (/auth/handoff/<key>). Safari can't use the link's one-time code (PKCE: the secret that goes with
-- it is only in the app), so it leaves the code here under that key, and the app, still waiting
-- on "Check your email", takes it and signs itself in.
--
-- Safe to expose: the code is useless without that secret, a key is 64 random hex characters,
-- each code can be taken once, and rows older than 15 minutes are ignored and cleared.
create table public.sign_in_handoffs (
  nonce text primary key check (nonce ~ '^[0-9a-f]{64}$'),
  code text not null check (length(code) between 1 and 512),
  created_at timestamptz not null default now()
);
alter table public.sign_in_handoffs enable row level security;  -- no policies: functions only

create function public.handoff_put(p_nonce text, p_code text) returns void
language sql security definer set search_path = '' as $$
  delete from public.sign_in_handoffs where created_at < now() - interval '15 minutes';
  insert into public.sign_in_handoffs (nonce, code) values (p_nonce, p_code)
  on conflict (nonce) do nothing;
$$;

create function public.handoff_take(p_nonce text) returns text
language sql security definer set search_path = '' as $$
  delete from public.sign_in_handoffs
  where nonce = p_nonce and created_at > now() - interval '15 minutes'
  returning code;
$$;

revoke all on function public.handoff_put(text, text) from public;
revoke all on function public.handoff_take(text) from public;
grant execute on function public.handoff_put(text, text) to anon, authenticated;
grant execute on function public.handoff_take(text) to anon, authenticated;
