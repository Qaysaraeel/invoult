-- One Telegram chat per account. Only a hash of the one-time code is stored.
create table public.telegram_links (
  owner_id uuid primary key references auth.users on delete cascade,
  chat_id bigint unique,
  reminders boolean not null default true,
  code_hash text unique,
  code_expires_at timestamptz
);
-- The days a reminder was sent, so a repeated run never sends it twice.
create table public.reminder_log (
  owner_id uuid not null references auth.users on delete cascade,
  day date not null,
  primary key (owner_id, day)
);
alter table public.telegram_links enable row level security;
alter table public.reminder_log enable row level security;
create policy "owner only" on public.telegram_links for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owner only" on public.reminder_log for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.telegram_links, public.reminder_log from anon, authenticated;
-- A chat is only ever linked through a code, so chat_id cannot be written.
grant select, delete, update (reminders) on public.telegram_links to authenticated;
grant select on public.reminder_log to authenticated;

-- A new code for the signed-in owner. It replaces the previous one.
create function public.create_telegram_code() returns text language plpgsql security definer set search_path = '' as $$
declare
  code text := replace(gen_random_uuid()::text, '-', '');
begin
  insert into public.telegram_links as l (owner_id, code_hash, code_expires_at)
    values ((select auth.uid()), encode(sha256(code::bytea), 'hex'), now() + interval '10 minutes')
    on conflict (owner_id) do update set code_hash = excluded.code_hash, code_expires_at = excluded.code_expires_at;
  return code;
end $$;

-- Everything below is only for the telegram function, which has no signed-in owner. It reaches no table directly.

-- The language of the account linked to a chat, or null when there is none.
create function public.telegram_language(p_chat bigint) returns text language sql stable security definer set search_path = '' as $$
  select coalesce(p.prefs ->> 'language', 'en') from public.telegram_links l left join public.profiles p on p.user_id = l.owner_id where l.chat_id = p_chat
$$;

create function public.link_telegram(p_code text, p_chat bigint) returns text language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  select owner_id into target from public.telegram_links
    where code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex') and code_expires_at > now() for update;
  if target is null then
    -- Telegram repeats a message it is unsure about, after the code was used.
    return case when exists (select 1 from public.telegram_links where chat_id = p_chat) then 'linked' else 'expired' end;
  end if;
  if exists (select 1 from public.telegram_links where chat_id = p_chat and owner_id <> target) then return 'taken'; end if;
  update public.telegram_links set chat_id = p_chat, code_hash = null, code_expires_at = null where owner_id = target;
  return 'linked';
end $$;

create function public.unlink_telegram(p_chat bigint) returns void language sql security definer set search_path = '' as $$
  delete from public.telegram_links where chat_id = p_chat
$$;

-- What a reminder needs, per linked account: everyone still waiting for p_day, or only p_owner.
create function public.reminder_targets(p_day date, p_owner uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'owner', l.owner_id, 'chat', l.chat_id, 'language', coalesce(p.prefs ->> 'language', 'en'),
    'competitions', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'deadline', c.deadline, 'status', c.status))
      from public.competitions c where c.owner_id = l.owner_id), '[]'),
    'entries', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'competition_id', e.competition_id, 'name', coalesce(i.name, e.innovation_name_snapshot),
        'deadline_override', e.deadline_override, 'status', e.status))
      from public.competition_entries e left join public.innovations i on i.id = e.innovation_id and i.owner_id = e.owner_id where e.owner_id = l.owner_id), '[]'),
    'milestones', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'competition_id', m.competition_id, 'name', m.name, 'milestone_date', m.milestone_date))
      from public.milestones m where m.owner_id = l.owner_id), '[]'),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'deadline', k.deadline, 'status', k.status))
      from public.tasks k where k.owner_id = l.owner_id and k.status <> 'Done'), '[]')
  )), '[]')
  from public.telegram_links l left join public.profiles p on p.user_id = l.owner_id
  where l.chat_id is not null and case when p_owner is null
    then l.reminders and not exists (select 1 from public.reminder_log r where r.owner_id = l.owner_id and r.day = p_day)
    else l.owner_id = p_owner end
$$;

-- True for the one run that may send this day's reminder.
create function public.claim_reminder(p_owner uuid, p_day date) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  insert into public.reminder_log (owner_id, day) values (p_owner, p_day) on conflict do nothing;
  return found;
end $$;
-- Telegram refused the message, so a later run may try again.
create function public.release_reminder(p_owner uuid, p_day date) returns void language sql security definer set search_path = '' as $$
  delete from public.reminder_log where owner_id = p_owner and day = p_day
$$;

-- Whether a call comes from our own schedule (supabase/telegram-schedule.sql).
create function public.is_reminder_secret(p_secret text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from vault.decrypted_secrets where name = 'reminder_secret' and decrypted_secret = p_secret);
end $$;

revoke execute on function public.create_telegram_code() from public, anon;
grant execute on function public.create_telegram_code() to authenticated;
revoke execute on function public.telegram_language(bigint), public.link_telegram(text, bigint), public.unlink_telegram(bigint), public.reminder_targets(date, uuid),
  public.claim_reminder(uuid, date), public.release_reminder(uuid, date), public.is_reminder_secret(text) from public, anon, authenticated;
grant execute on function public.telegram_language(bigint), public.link_telegram(text, bigint), public.unlink_telegram(bigint), public.reminder_targets(date, uuid),
  public.claim_reminder(uuid, date), public.release_reminder(uuid, date), public.is_reminder_secret(text) to service_role;
