-- The internal superadmin page. An admin sees accounts, plans and usage counts, never projects, files or chats.
-- There is no function that makes someone an admin: rows are added in the SQL editor, see docs/pemasangan.md.
create table public.admins (
  user_id uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
-- What admins changed. Nothing in the app can edit or delete it.
create table public.admin_log (
  id bigint generated always as identity primary key,
  admin_id uuid references auth.users on delete set null,
  action text not null check (action in ('account', 'plan')),
  target_id uuid references auth.users on delete set null,
  plan_id text references public.plans,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.admin_log (created_at desc);
alter table public.admins enable row level security;
alter table public.admin_log enable row level security;
revoke all on public.admins, public.admin_log from anon, authenticated;

create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()))
$$;
create function public.require_admin() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only for admins.' using errcode = '42501'; end if;
end $$;

create function public.admin_overview() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  perform public.require_admin();
  return jsonb_build_object(
    'accounts', (select count(*) from auth.users),
    'new_accounts', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'ai_accounts', (select count(distinct owner_id) from public.ai_usage where day > today - 7),
    'telegram', (select count(*) from public.telegram_links where chat_id is not null),
    'purchases', (select count(*) from public.purchases where created_at > now() - interval '30 days'),
    'purchase_value', (select coalesce(sum(price), 0) from public.purchases where created_at > now() - interval '30 days'),
    'plans', (select jsonb_object_agg(p.id, (select count(*) from auth.users u where (public.plan_of(u.id)).id = p.id)) from public.plans p where p.id <> 'topup'),
    'days', (select jsonb_agg(jsonb_build_object('day', d::date, 'requests', (select coalesce(sum(requests), 0) from public.ai_usage where day = d::date)) order by d)
      from generate_series(today - 13, today, interval '1 day') d));
end $$;

-- 25 accounts from an offset, newest first.
create function public.admin_accounts(p_search text, p_offset integer) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  term text := lower(trim(coalesce(p_search, '')));
begin
  perform public.require_admin();
  return (with found as (
    select u.id, u.email, u.created_at, u.last_sign_in_at, f.display_name from auth.users u left join public.profiles f on f.user_id = u.id
    where term = '' or strpos(lower(coalesce(u.email, '')), term) > 0 or strpos(lower(coalesce(f.display_name, '')), term) > 0
  ), page as (select * from found order by created_at desc, id limit 25 offset greatest(p_offset, 0))
  select jsonb_build_object('total', (select count(*) from found), 'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'id', a.id, 'email', a.email, 'name', a.display_name, 'created_at', a.created_at, 'last_sign_in_at', a.last_sign_in_at,
      'plan', p.id, 'quota', p.credits, 'extra', coalesce(m.extra, 0),
      -- A period that ended is renewed on the account's next use.
      'credits', case when m.period_end > now() then m.credits else p.credits end,
      'period_end', case when m.period_end > now() then m.period_end end,
      'requests', (select coalesce(sum(requests), 0) from public.ai_usage s where s.owner_id = a.id and s.day > current_date - 30)
    ) order by a.created_at desc, a.id)
    from page a cross join lateral public.plan_of(a.id) p left join public.memberships m on m.owner_id = a.id), '[]')));
end $$;

-- Starts a plan for 30 days, adds credits that do not expire, or both. Not a purchase, so it is only in the log.
create function public.admin_change_account(p_account uuid, p_plan text, p_extra integer, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare
  item public.plans;
  extra_credits integer := coalesce(p_extra, 0);
begin
  perform public.require_admin();
  if p_plan is null and extra_credits = 0 then raise exception 'Nothing to change.'; end if;
  if extra_credits not between 0 and 1000 then raise exception 'Between 0 and 1000 credits.'; end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 1 and 200 then raise exception 'A reason is required.'; end if;
  if not exists (select 1 from auth.users where id = p_account) then raise exception 'This item no longer exists.'; end if;
  select * into item from public.plans where id = coalesce(p_plan, 'free') and id <> 'topup';
  if item.id is null then raise exception 'Unknown plan.'; end if;
  insert into public.memberships (owner_id, plan_id, period_end, credits, extra)
    values (p_account, item.id, now() + interval '30 days', item.credits, extra_credits)
    on conflict (owner_id) do update set extra = public.memberships.extra + extra_credits,
      plan_id = case when p_plan is null then public.memberships.plan_id else excluded.plan_id end,
      period_end = case when p_plan is null then public.memberships.period_end else excluded.period_end end,
      credits = case when p_plan is null then public.memberships.credits else excluded.credits end;
  insert into public.admin_log (admin_id, action, target_id, plan_id, detail)
    values ((select auth.uid()), 'account', p_account, p_plan, jsonb_build_object('extra', extra_credits, 'reason', trim(p_reason)));
end $$;

-- Applies to the landing page at once, and to accounts from their next period. What each plan includes besides these numbers stays fixed.
create function public.admin_change_plan(p_plan text, p_price integer, p_credits integer, p_history_days integer) returns void language plpgsql security definer set search_path = '' as $$
declare
  old public.plans;
begin
  perform public.require_admin();
  select * into old from public.plans where id = p_plan for update;
  if old.id is null then raise exception 'Unknown plan.'; end if;
  if p_price is null or p_price not between 0 and 10000000 or (p_price = 0) <> (p_plan = 'free') then raise exception 'This price is not possible.'; end if;
  if p_credits is null or p_credits not between 1 and 10000 or p_history_days not between 1 and 3650 then raise exception 'This number is not possible.'; end if;
  update public.plans set price = p_price, credits = p_credits, history_days = case when id = 'topup' then null else p_history_days end where id = p_plan;
  insert into public.admin_log (admin_id, action, plan_id, detail) values ((select auth.uid()), 'plan', p_plan, jsonb_build_object(
    'before', jsonb_build_object('price', old.price, 'credits', old.credits, 'history_days', old.history_days),
    'after', jsonb_build_object('price', p_price, 'credits', p_credits, 'history_days', p_history_days)));
end $$;

create function public.admin_history() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'action', l.action, 'plan', l.plan_id, 'detail', l.detail, 'created_at', l.created_at,
      'admin', a.email, 'target', t.email) order by l.id desc)
    from (select * from public.admin_log order by id desc limit 50) l
    left join auth.users a on a.id = l.admin_id left join auth.users t on t.id = l.target_id), '[]');
end $$;

revoke execute on function public.is_admin(), public.require_admin(), public.admin_overview(), public.admin_accounts(text, integer),
  public.admin_change_account(uuid, text, integer, text), public.admin_change_plan(text, integer, integer, integer), public.admin_history() from public, anon, authenticated;
grant execute on function public.is_admin(), public.admin_overview(), public.admin_accounts(text, integer),
  public.admin_change_account(uuid, text, integer, text), public.admin_change_plan(text, integer, integer, integer), public.admin_history() to authenticated;
