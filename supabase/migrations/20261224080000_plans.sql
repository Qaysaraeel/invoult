-- Plans and AI credits. Payments are a demo: buy_demo gives a plan or credits for free, and must be removed before real money is involved.
-- The only place with prices and limits. 'topup' is not a plan: its credits never expire.
create table public.plans (
  id text primary key check (id in ('free', 'student', 'ambis', 'topup')),
  position smallint not null unique,
  -- Rupiah per 30 days, or once for 'topup'.
  price integer not null check (price >= 0),
  credits integer not null check (credits > 0),
  -- Chats last used longer ago are hidden. Null shows all of them.
  history_days integer check (history_days > 0),
  telegram boolean not null default false,
  weekly boolean not null default false
);
insert into public.plans (id, position, price, credits, history_days, telegram, weekly) values
  ('free', 1, 0, 30, 30, false, false), ('student', 2, 19000, 150, null, true, false),
  ('ambis', 3, 49000, 400, null, true, true), ('topup', 4, 7000, 50, null, false, false);

-- One row per account, made on first use. Without one, or after period_end, an account is on the free plan.
create table public.memberships (
  owner_id uuid primary key references auth.users on delete cascade,
  plan_id text not null references public.plans check (plan_id <> 'topup'),
  period_end timestamptz not null,
  credits integer not null check (credits >= 0),
  extra integer not null default 0 check (extra >= 0)
);
create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  plan_id text not null references public.plans,
  -- As they were at the time.
  price integer not null,
  credits integer not null,
  is_demo boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.purchases (owner_id, created_at desc);

alter table public.plans enable row level security;
alter table public.memberships enable row level security;
alter table public.purchases enable row level security;
create policy "everyone signed in" on public.plans for select to authenticated using (true);
create policy "owner only" on public.memberships for select to authenticated using (owner_id = (select auth.uid()));
create policy "owner only" on public.purchases for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.plans, public.memberships, public.purchases from anon, authenticated;
-- Read only: everything is changed by the functions below.
grant select on public.plans, public.memberships, public.purchases to authenticated;

create function public.plan_of(p_owner uuid) returns public.plans language sql stable set search_path = '' as $$
  select p from public.plans p
  where p.id = coalesce((select m.plan_id from public.memberships m where m.owner_id = p_owner and m.period_end > now()), 'free')
$$;
create function public.history_start(p_owner uuid) returns timestamptz language sql stable set search_path = '' as $$
  select coalesce(now() - make_interval(days => (public.plan_of(p_owner)).history_days), '-infinity')
$$;

-- Locks and returns the caller's row, in the period that runs now. Only for the functions below.
create function public.my_membership() returns public.memberships language plpgsql security definer set search_path = '' as $$
declare
  m public.memberships;
  free public.plans;
begin
  select * into free from public.plans where id = 'free';
  insert into public.memberships (owner_id, plan_id, period_end, credits)
    values ((select auth.uid()), 'free', now() + interval '30 days', free.credits) on conflict do nothing;
  select * into m from public.memberships where owner_id = (select auth.uid()) for update;
  if m.period_end <= now() then
    update public.memberships set plan_id = 'free', credits = free.credits,
      period_end = m.period_end + interval '30 days' * (floor(extract(epoch from now() - m.period_end) / 2592000) + 1)
      where owner_id = m.owner_id returning * into m;
  end if;
  return m;
end $$;

create function public.my_plan() returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m public.memberships := public.my_membership();
begin
  return (select jsonb_build_object('plan', p.id, 'credits', m.credits, 'quota', p.credits, 'extra', m.extra, 'period_end', m.period_end,
    'history_days', p.history_days, 'telegram', p.telegram, 'weekly', p.weekly,
    'hidden_chats', (select count(*) from public.chats c where c.owner_id = m.owner_id and c.updated_at < public.history_start(m.owner_id)))
    from public.plans p where p.id = m.plan_id);
end $$;

-- Pays for one message before the AI reads it: 1 credit, or 2 with an image. Monthly credits go first.
-- Returns what was taken, or a problem: 'credits' or 'limit' (start_ai_request).
create function public.start_ai_message(p_image boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m public.memberships := public.my_membership();
  cost integer := case when p_image then 2 else 1 end;
  monthly integer := least(m.credits, cost);
begin
  if m.credits + m.extra < cost then return jsonb_build_object('problem', 'credits'); end if;
  if not public.start_ai_request() then return jsonb_build_object('problem', 'limit'); end if;
  update public.memberships set credits = credits - monthly, extra = extra - (cost - monthly) where owner_id = m.owner_id;
  return jsonb_build_object('owner', m.owner_id, 'credits', monthly, 'extra', cost - monthly);
end $$;
-- Gives back what start_ai_message took, when there was no answer. Only the server may: an owner could fill their own credits with it.
create function public.refund_ai_message(p_charge jsonb) returns void language sql security definer set search_path = '' as $$
  -- Never above the quota, in case a new period started meanwhile.
  update public.memberships m set extra = m.extra + (p_charge ->> 'extra')::integer,
    credits = greatest(m.credits, least(m.credits + (p_charge ->> 'credits')::integer, (select p.credits from public.plans p where p.id = m.plan_id)))
    where m.owner_id = (p_charge ->> 'owner')::uuid
$$;

-- A plan starts a new period with its own credits. Top-up credits stay.
create function public.buy_demo(p_item text) returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.memberships := public.my_membership();
  item public.plans;
begin
  select * into item from public.plans where id = p_item and id <> 'free';
  -- Also when the same request arrives twice.
  if item.id is null or item.id = m.plan_id then raise exception 'This plan cannot be chosen now.'; end if;
  if item.id = 'topup' then
    update public.memberships set extra = extra + item.credits where owner_id = m.owner_id;
  else
    update public.memberships set plan_id = item.id, credits = item.credits, period_end = now() + interval '30 days' where owner_id = m.owner_id;
  end if;
  insert into public.purchases (owner_id, plan_id, price, credits) values (m.owner_id, item.id, item.price, item.credits);
end $$;

revoke execute on function public.plan_of(uuid), public.history_start(uuid), public.my_membership(), public.my_plan(), public.start_ai_message(boolean),
  public.refund_ai_message(jsonb), public.buy_demo(text) from public, anon, authenticated;
grant execute on function public.plan_of(uuid), public.history_start(uuid), public.my_plan(), public.start_ai_message(boolean), public.buy_demo(text) to authenticated;
grant execute on function public.refund_ai_message(jsonb) to service_role;

-- The functions below are as before, with the plan added.

-- 50 chats, last used first. A search looks in titles and messages.
create or replace function public.list_chats(p_search text, p_offset integer) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'updated_at', x.updated_at) order by x.updated_at desc, x.id), '[]')
  from (
    select c.* from public.chats c
    where c.updated_at >= public.history_start((select auth.uid())) and (p_search = '' or strpos(lower(c.title), lower(p_search)) > 0
      or exists (select 1 from public.chat_messages m where m.chat_id = c.id and strpos(lower(m.text), lower(p_search)) > 0))
    order by c.updated_at desc, c.id limit 50 offset p_offset
  ) x
$$;

-- What a reminder needs, per linked account whose plan has Telegram: everyone still waiting for p_day, or only p_owner.
create or replace function public.reminder_targets(p_day date, p_owner uuid) returns jsonb language sql stable security definer set search_path = '' as $$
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
  where l.chat_id is not null and (public.plan_of(l.owner_id)).telegram and case when p_owner is null
    then l.reminders and not exists (select 1 from public.reminder_log r where r.owner_id = l.owner_id and r.day = p_day)
    else l.owner_id = p_owner end
$$;

-- What a summary needs, per account that turned the assistant on and whose plan has it: everyone without one for this week, or only p_owner.
create or replace function public.weekly_targets(p_day date, p_owner uuid) returns jsonb language sql stable security definer set search_path = '' as $$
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
  where p.prefs -> 'assistant' = 'true'::jsonb and (public.plan_of(p.user_id)).weekly and case when p_owner is null
    then not exists (select 1 from public.weekly_summaries w where w.owner_id = p.user_id and w.week = date_trunc('week', p_day)::date and w.text <> '')
    else p.user_id = p_owner end
$$;

-- Takes a message once and pays for it. Null when it was taken before.
drop function public.telegram_start(bigint, bigint);
create function public.telegram_start(p_chat bigint, p_message bigint, p_image boolean default false) returns jsonb language plpgsql set search_path = '' as $$
declare
  context jsonb;
  charge jsonb;
begin
  perform public.act_as_telegram_owner(p_chat);
  delete from public.telegram_messages where created_at < now() - interval '2 days';
  insert into public.telegram_messages (chat_id, message_id) values (p_chat, p_message) on conflict do nothing;
  if not found then return null; end if;
  context := public.assistant_context();
  if not (context ->> 'enabled')::boolean then return jsonb_build_object('problem', 'off'); end if;
  if not (public.plan_of((select auth.uid()))).telegram then return jsonb_build_object('problem', 'plan'); end if;
  charge := public.start_ai_message(p_image);
  if charge ? 'problem' then return charge; end if;
  return jsonb_build_object('context', context, 'charge', charge, 'editing', (select l.editing from public.telegram_links l), 'history', coalesce((
    select jsonb_agg(jsonb_build_object('role', x.role, 'text', x.text) order by x.id)
    from (select m.* from public.chat_messages m join public.telegram_links l on l.conversation = m.chat_id order by m.id desc limit 4) x), '[]'));
end $$;
revoke execute on function public.telegram_start(bigint, bigint, boolean) from public, anon, authenticated;
grant execute on function public.telegram_start(bigint, bigint, boolean) to service_role;
