-- Run once per project, after telegram-schedule.sql and after the weekly function is deployed. Replace PROJECT_REF first.
-- Mondays from 08:05 to 08:55 WIB. Each run continues where the AI service's limit per minute stopped the one before.
select cron.schedule('weekly-summaries', '5-55/10 1 * * 1', $$
  select net.http_post(
    url := 'https://PROJECT_REF.supabase.co/functions/v1/weekly',
    headers := jsonb_build_object('content-type', 'application/json',
      'x-reminder-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
$$);
