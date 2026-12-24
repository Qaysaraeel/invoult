-- More for the superadmin page: one account in detail, accounts that need attention, and who the admins are.
-- Admins are not users, so they are left out of every count and list. Still no names of projects or files, and no chats: only counts.

-- Accounts as the page shows them. Only for the functions below.
create function public.admin_rows(p_ids uuid[]) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'email', a.email, 'name', f.display_name, 'created_at', a.created_at, 'last_sign_in_at', a.last_sign_in_at,
      'plan', p.id, 'quota', p.credits, 'extra', coalesce(m.extra, 0),
      -- A period that ended is renewed on the account's next use.
      'credits', case when m.period_end > now() then m.credits else p.credits end,
      'period_end', case when m.period_end > now() then m.period_end end,
      'requests', (select coalesce(sum(requests), 0) from public.ai_usage s where s.owner_id = a.id and s.day > current_date - 30)
    ) order by a.created_at desc, a.id), '[]')
  from auth.users a cross join lateral public.plan_of(a.id) p
    left join public.profiles f on f.user_id = a.id left join public.memberships m on m.owner_id = a.id
  where a.id = any (p_ids)
$$;

-- 60 days, so that 30 can be compared with the 30 before.
create or replace function public.admin_overview() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Jakarta')::date;
  ids uuid[] := (select array_agg(u.id) from auth.users u where not exists (select 1 from public.admins a where a.user_id = u.id));
begin
  perform public.require_admin();
  return jsonb_build_object(
    'accounts', coalesce(cardinality(ids), 0),
    'new_accounts', (select count(*) from auth.users where id = any (ids) and created_at > now() - interval '7 days'),
    'ai_accounts', (select count(distinct owner_id) from public.ai_usage where owner_id = any (ids) and day > today - 7),
    'telegram', (select count(*) from public.telegram_links where owner_id = any (ids) and chat_id is not null),
    'purchases', (select count(*) from public.purchases where owner_id = any (ids) and created_at > now() - interval '30 days'),
    'purchase_value', (select coalesce(sum(price), 0) from public.purchases where owner_id = any (ids) and created_at > now() - interval '30 days'),
    'plans', (select jsonb_object_agg(p.id, (select count(*) from unnest(ids) u where (public.plan_of(u)).id = p.id)) from public.plans p where p.id <> 'topup'),
    'days', (select jsonb_agg(jsonb_build_object('day', d::date, 'requests', (select coalesce(sum(requests), 0) from public.ai_usage where owner_id = any (ids) and day = d::date)) order by d)
      from generate_series(today - 59, today, interval '1 day') d));
end $$;

-- As before, with a filter on the plan.
drop function public.admin_accounts(text, integer);
create function public.admin_accounts(p_search text, p_offset integer, p_plan text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  term text := lower(trim(coalesce(p_search, '')));
begin
  perform public.require_admin();
  return (with found as (
    select u.id, u.created_at from auth.users u left join public.profiles f on f.user_id = u.id
    where not exists (select 1 from public.admins a where a.user_id = u.id)
      and (term = '' or strpos(lower(coalesce(u.email, '')), term) > 0 or strpos(lower(coalesce(f.display_name, '')), term) > 0)
      and (p_plan is null or (public.plan_of(u.id)).id = p_plan)
  ) select jsonb_build_object('total', (select count(*) from found),
    'rows', public.admin_rows(array(select id from found order by created_at desc, id limit 25 offset greatest(p_offset, 0)))));
end $$;

-- Paid plans that end within a week, and accounts with a tenth of their credits or less.
create function public.admin_attention() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return public.admin_rows(array(
    select m.owner_id from public.memberships m join public.plans p on p.id = m.plan_id
    where m.period_end > now() and not exists (select 1 from public.admins a where a.user_id = m.owner_id)
      and (m.credits + m.extra <= p.credits / 10 or (m.plan_id <> 'free' and m.period_end < now() + interval '7 days'))
    order by m.credits + m.extra, m.period_end limit 5));
end $$;

-- Null when the account no longer exists.
create function public.admin_account(p_account uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  perform public.require_admin();
  return public.admin_rows(array[p_account]) -> 0 || jsonb_build_object(
    'telegram', exists (select 1 from public.telegram_links where owner_id = p_account and chat_id is not null),
    'innovations', (select count(*) from public.innovations where owner_id = p_account),
    'competitions', (select count(*) from public.competitions where owner_id = p_account),
    'storage', (select coalesce(sum(size_bytes), 0) from public.attachments where owner_id = p_account),
    'days', (select jsonb_agg(jsonb_build_object('day', d::date, 'requests', coalesce(s.requests, 0)) order by d)
      from generate_series(today - 29, today, interval '1 day') d left join public.ai_usage s on s.owner_id = p_account and s.day = d::date),
    'purchases', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'plan', b.plan_id, 'price', b.price, 'created_at', b.created_at) order by b.created_at desc), '[]')
      from (select * from public.purchases where owner_id = p_account order by created_at desc limit 5) b));
end $$;

-- As before, 50 from an offset, for everything or for one account.
drop function public.admin_history();
create function public.admin_history(p_account uuid default null, p_offset integer default 0) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'action', l.action, 'plan', l.plan_id, 'detail', l.detail, 'created_at', l.created_at,
      'admin', a.email, 'target', t.email, 'target_id', l.target_id) order by l.id desc)
    from (select * from public.admin_log where p_account is null or target_id = p_account order by id desc limit 50 offset greatest(p_offset, 0)) l
    left join auth.users a on a.id = l.admin_id left join auth.users t on t.id = l.target_id), '[]');
end $$;

create function public.admin_admins() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return (select jsonb_agg(jsonb_build_object('id', u.id, 'email', u.email, 'name', f.display_name, 'created_at', a.created_at) order by a.created_at)
    from public.admins a join auth.users u on u.id = a.user_id left join public.profiles f on f.user_id = a.user_id);
end $$;

revoke execute on function public.admin_rows(uuid[]), public.admin_accounts(text, integer, text), public.admin_attention(), public.admin_account(uuid),
  public.admin_history(uuid, integer), public.admin_admins() from public, anon, authenticated;
grant execute on function public.admin_accounts(text, integer, text), public.admin_attention(), public.admin_account(uuid),
  public.admin_history(uuid, integer), public.admin_admins() to authenticated;
