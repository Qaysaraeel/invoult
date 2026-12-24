-- When a task was finished. Older tasks and older backups have no date, and none is guessed.
alter table public.tasks add column completed_at timestamptz;
create function public.stamp_completed() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- A restored task brings its own created_at, so only a task made right now is stamped.
    if new.status = 'Done' and new.created_at = now() then new.completed_at := now(); end if;
  elsif new.status is distinct from old.status then
    new.completed_at := case when new.status = 'Done' then now() end;
  end if;
  return new;
end $$;
revoke execute on function public.stamp_completed() from public, anon;
create trigger stamp_completed before insert or update on public.tasks for each row execute function public.stamp_completed();

-- One summary per week. facts holds the numbers and dates counted by our code; text is written by the AI, and '' while it is being made.
create table public.weekly_summaries (
  owner_id uuid not null references auth.users on delete cascade,
  week date not null check (extract(isodow from week) = 1),
  facts jsonb not null default '{}',
  text text not null default '' check (char_length(text) <= 2000),
  created_at timestamptz not null default now(),
  primary key (owner_id, week)
);
alter table public.weekly_summaries enable row level security;
create policy "owner only" on public.weekly_summaries for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.weekly_summaries from anon, authenticated;
grant select, delete on public.weekly_summaries to authenticated;

-- Everything below is only for the weekly function, which has no signed-in owner. It reaches no table directly.

-- What a summary needs, per account that turned the assistant on: everyone without one for this week, or only p_owner.
create function public.weekly_targets(p_day date, p_owner uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'owner', p.user_id, 'language', coalesce(p.prefs ->> 'language', 'en'),
    'chat', (select l.chat_id from public.telegram_links l where l.owner_id = p.user_id and l.reminders),
    'competitions', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'deadline', c.deadline, 'status', c.status))
      from public.competitions c where c.owner_id = p.user_id), '[]'),
    'entries', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'competition_id', e.competition_id, 'name', coalesce(i.name, e.innovation_name_snapshot),
        'deadline_override', e.deadline_override, 'status', e.status))
      from public.competition_entries e left join public.innovations i on i.id = e.innovation_id and i.owner_id = e.owner_id where e.owner_id = p.user_id), '[]'),
    'milestones', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'competition_id', m.competition_id, 'name', m.name, 'milestone_date', m.milestone_date))
      from public.milestones m where m.owner_id = p.user_id), '[]'),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'deadline', k.deadline, 'status', k.status, 'priority', k.priority))
      from public.tasks k where k.owner_id = p.user_id and k.status <> 'Done'), '[]'),
    'done', coalesce((select jsonb_agg(k.name order by k.completed_at desc)
      from public.tasks k where k.owner_id = p.user_id and k.status = 'Done' and (k.completed_at at time zone 'Asia/Jakarta')::date >= p_day - 7), '[]')
  )), '[]')
  from public.profiles p
  where p.prefs -> 'assistant' = 'true'::jsonb and case when p_owner is null
    then not exists (select 1 from public.weekly_summaries w where w.owner_id = p.user_id and w.week = date_trunc('week', p_day)::date and w.text <> '')
    else p.user_id = p_owner end
$$;

-- True for the one run that may write this week's summary. A run that stopped halfway gives up its place after 3 minutes.
create function public.start_weekly(p_owner uuid, p_day date) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  insert into public.weekly_summaries as w (owner_id, week) values (p_owner, date_trunc('week', p_day)::date)
    on conflict (owner_id, week) do update set created_at = now() where w.text = '' and w.created_at < now() - interval '3 minutes';
  return found;
end $$;
-- Stores the summary, or gives the place back when p_text is ''.
create function public.finish_weekly(p_owner uuid, p_day date, p_facts jsonb, p_text text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_text = '' then
    delete from public.weekly_summaries where owner_id = p_owner and week = date_trunc('week', p_day)::date and text = '';
  else
    update public.weekly_summaries set facts = p_facts, text = p_text, created_at = now()
      where owner_id = p_owner and week = date_trunc('week', p_day)::date and text = '';
  end if;
end $$;

revoke execute on function public.weekly_targets(date, uuid), public.start_weekly(uuid, date), public.finish_weekly(uuid, date, jsonb, text) from public, anon, authenticated;
grant execute on function public.weekly_targets(date, uuid), public.start_weekly(uuid, date), public.finish_weekly(uuid, date, jsonb, text) to service_role;
