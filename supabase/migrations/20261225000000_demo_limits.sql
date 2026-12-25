-- Limits that keep a public demo inside the free quotas of Groq and Supabase, which all accounts share.
-- One row, only changed in the SQL editor: update public.demo_limits set ai_total = 200;
create table public.demo_limits (
  only_row boolean primary key default true check (only_row),
  -- AI requests per day, WIB.
  ai_per_account integer not null default 20 check (ai_per_account >= 0),
  ai_total integer not null default 80 check (ai_total >= 0),
  -- Stored files. The last upload may pass these by one file.
  bytes_per_account bigint not null default 52428800 check (bytes_per_account >= 0),
  bytes_total bigint not null default 838860800 check (bytes_total >= 0)
);
insert into public.demo_limits default values;
alter table public.demo_limits enable row level security;
revoke all on public.demo_limits from anon, authenticated;

-- Counts one request; false when today's limit of the account, or of all accounts together, is reached.
-- shortcut: requests at the same moment can pass ai_total by a few, take a lock when it must be exact.
create or replace function public.start_ai_request() returns boolean language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Jakarta')::date;
  l public.demo_limits;
begin
  select * into l from public.demo_limits;
  if l.ai_per_account < 1 or (select coalesce(sum(requests), 0) from public.ai_usage where day = today) >= l.ai_total then return false; end if;
  insert into public.ai_usage as u (owner_id, day, requests) values ((select auth.uid()), today, 1)
    on conflict (owner_id, day) do update set requests = u.requests + 1 where u.requests < l.ai_per_account;
  return found;
end $$;

-- As before, but each plan and the top-up once per 30 days, so simulated payments cannot refill credits without end.
create or replace function public.buy_demo(p_item text) returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.memberships := public.my_membership();
  item public.plans;
begin
  select * into item from public.plans where id = p_item and id <> 'free';
  -- Also when the same request arrives twice.
  if item.id is null or item.id = m.plan_id then raise exception 'This plan cannot be chosen now.'; end if;
  if exists (select from public.purchases where owner_id = m.owner_id and plan_id = item.id and created_at > now() - interval '30 days') then
    raise exception 'demo_bought';
  end if;
  if item.id = 'topup' then
    update public.memberships set extra = extra + item.credits where owner_id = m.owner_id;
  else
    update public.memberships set plan_id = item.id, credits = item.credits, period_end = now() + interval '30 days' where owner_id = m.owner_id;
  end if;
  insert into public.purchases (owner_id, plan_id, price, credits) values (m.owner_id, item.id, item.price, item.credits);
end $$;

-- Whether the caller may store another file. Reads the stored files themselves, because metadata rows can be left out.
create function public.has_storage_room() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint) filter (where (storage.foldername(o.name))[1] = (select auth.uid())::text), 0) < (select bytes_per_account from public.demo_limits)
    and coalesce(sum((o.metadata ->> 'size')::bigint), 0) < (select bytes_total from public.demo_limits)
  from storage.objects o where o.bucket_id = 'attachments'
$$;
revoke execute on function public.has_storage_room() from public, anon;
grant execute on function public.has_storage_room() to authenticated;
-- Update too: otherwise a tiny file could be replaced by a large one.
create policy "attachments room to add" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'attachments' or (select public.has_storage_room()));
create policy "attachments room to replace" on storage.objects as restrictive for update to authenticated
  using (true) with check (bucket_id <> 'attachments' or (select public.has_storage_room()));
