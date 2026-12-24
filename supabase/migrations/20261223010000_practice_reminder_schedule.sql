-- Every 5 minutes, ask the analysis service to send the reminders that are due. When nobody is
-- due it makes no request, so most runs cost nothing.
--
-- Needs two secrets in Supabase (Vault), added by hand and never in git. Until they're there,
-- nothing is sent:
--   analysis_url    the analysis service's address, no slash at the end
--   analysis_token  the same value as ANALYSIS_TOKEN
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('practice-reminders', '*/5 * * * *', $$
  select net.http_post(
    url := u.decrypted_secret || '/reminders/send',
    headers := jsonb_build_object('Content-Type', 'application/json', 'X-Analysis-Token', t.decrypted_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  from vault.decrypted_secrets u, vault.decrypted_secrets t
  where u.name = 'analysis_url' and t.name = 'analysis_token'
    and exists (select 1 from public.reminders_due());
$$);
