-- Run once per project, after the telegram function is deployed. Replace PROJECT_REF first.
-- 01:00 UTC is 08:00 WIB. The later runs only reach accounts the first one missed.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Generated here, so nobody has to see or copy it.
select vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'reminder_secret')
where not exists (select 1 from vault.secrets where name = 'reminder_secret');

select cron.schedule('telegram-reminders', '0,15,30 1 * * *', $$
  select net.http_post(
    url := 'https://PROJECT_REF.supabase.co/functions/v1/telegram',
    headers := jsonb_build_object('content-type', 'application/json',
      'x-reminder-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000)
$$);
