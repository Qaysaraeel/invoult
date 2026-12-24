-- Drafts proposed by the assistant. Nothing in them reaches the workspace until save_ai_draft is called.
create table public.ai_drafts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  status text not null default 'ready' check (status in ('ready', 'saved', 'discarded')),
  proposal jsonb not null check (jsonb_typeof(proposal) = 'object'),
  -- The competition or task that was saved, so a repeated save can answer the same.
  saved_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.ai_drafts (owner_id, status);
alter table public.ai_drafts enable row level security;
create policy "owner only" on public.ai_drafts for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.ai_drafts from anon, authenticated;
grant select, insert, update, delete on public.ai_drafts to authenticated;
create trigger touch_updated_at before update on public.ai_drafts for each row execute function public.touch_updated_at();

-- Requests per day. Owners can read their count, and only start_ai_request changes it.
create table public.ai_usage (
  owner_id uuid not null references auth.users on delete cascade,
  day date not null,
  requests integer not null,
  primary key (owner_id, day)
);
alter table public.ai_usage enable row level security;
create policy "owner only" on public.ai_usage for select to authenticated using (owner_id = (select auth.uid()));
revoke all on public.ai_usage from anon, authenticated;
grant select on public.ai_usage to authenticated;

-- Counts one request; false when today's limit is reached.
create function public.start_ai_request() returns boolean language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ai_usage as u (owner_id, day, requests)
    values ((select auth.uid()), (now() at time zone 'Asia/Jakarta')::date, 1)
    on conflict (owner_id, day) do update set requests = u.requests + 1 where u.requests < 50;
  return found;
end $$;

-- What the assistant may know: names, dates, statuses and notes, never files, results or section contents.
create function public.assistant_context() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'enabled', coalesce((select p.prefs -> 'assistant' = 'true'::jsonb from public.profiles p where p.user_id = (select auth.uid())), false),
    'language', (select p.prefs ->> 'language' from public.profiles p where p.user_id = (select auth.uid())),
    'competitions', coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'organizer', c.organizer, 'field', c.field, 'status', c.status, 'deadline', c.deadline, 'notes', left(c.notes, 500),
      'milestones', coalesce((select jsonb_agg(jsonb_build_object('name', m.name, 'date', m.milestone_date) order by m.milestone_date)
        from public.milestones m where m.competition_id = c.id), '[]'),
      'requirements', coalesce((select jsonb_agg(jsonb_build_object('text', r.text, 'done', r.is_done) order by r.position)
        from public.requirements r where r.competition_id = c.id), '[]'),
      'entries', coalesce((select jsonb_agg(jsonb_build_object('innovation', e.innovation_name_snapshot, 'status', e.status, 'deadline', coalesce(e.deadline_override, c.deadline)))
        from public.competition_entries e where e.competition_id = c.id), '[]')
      ) order by c.created_at) from public.competitions c), '[]'),
    'innovations', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'description', i.short_description, 'status', i.status) order by i.position)
      from public.innovations i), '[]'),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('name', k.name, 'status', k.status, 'priority', k.priority, 'deadline', k.deadline,
        'for', coalesce(c.name, i.name)) order by k.deadline)
      from public.tasks k left join public.competition_entries e on e.id = k.entry_id
      left join public.competitions c on c.id = coalesce(k.competition_id, e.competition_id) left join public.innovations i on i.id = k.innovation_id
      where k.status <> 'Done'), '[]'),
    'drafts', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'proposal', d.proposal) order by d.created_at)
      from public.ai_drafts d where d.status = 'ready'), '[]')
  )
$$;

-- Writes a checked draft to the workspace, once. All of it is saved or none of it.
create function public.save_ai_draft(p_id uuid, p_proposal jsonb) returns uuid language plpgsql set search_path = '' as $$
declare
  draft public.ai_drafts;
  current_deadline date;
  target uuid;
  new_deadline date := nullif(p_proposal ->> 'deadline', '')::date;
  extra text := btrim(coalesce(p_proposal ->> 'notes', ''));
begin
  select * into draft from public.ai_drafts where id = p_id for update;
  if draft.status = 'saved' then return draft.saved_id; end if;
  if draft.status is distinct from 'ready' then raise exception 'This item no longer exists.'; end if;

  case p_proposal ->> 'kind'
    when 'new_competition' then
      insert into public.competitions (name, organizer, field, deadline, registration_url, guidebook_url, notes)
        values (p_proposal ->> 'name', coalesce(p_proposal ->> 'organizer', ''), coalesce(p_proposal ->> 'field', ''), new_deadline,
          coalesce(p_proposal ->> 'registration_url', ''), coalesce(p_proposal ->> 'guidebook_url', ''), extra)
        returning id into target;
    when 'update_competition' then
      select id, deadline into target, current_deadline from public.competitions
        where id = nullif(p_proposal ->> 'competition_id', '')::uuid for update;
      if target is null then raise exception 'This item no longer exists.'; end if;
      -- old_deadline is what the owner saw next to the new one.
      if new_deadline is not null and current_deadline is distinct from nullif(p_proposal ->> 'old_deadline', '')::date then
        raise exception 'draft_stale';
      end if;
      update public.competitions set deadline = coalesce(new_deadline, deadline),
        notes = case when extra = '' then notes when notes = '' then extra else notes || E'\n\n' || extra end
        where id = target;
    when 'task' then
      insert into public.tasks (name, description, priority, deadline, competition_id, entry_id, innovation_id)
        values (p_proposal ->> 'name', coalesce(p_proposal ->> 'description', ''), coalesce(p_proposal ->> 'priority', 'Medium'), new_deadline,
          nullif(p_proposal ->> 'competition_id', '')::uuid, nullif(p_proposal ->> 'entry_id', '')::uuid, nullif(p_proposal ->> 'innovation_id', '')::uuid)
        returning id into target;
    else raise exception 'Unknown draft.' using errcode = '22023';
  end case;

  if p_proposal ->> 'kind' <> 'task' then
    insert into public.milestones (competition_id, name, milestone_date)
      select target, m ->> 'name', (m ->> 'date')::date from jsonb_array_elements(p_proposal -> 'milestones') m;
    insert into public.requirements (competition_id, text)
      select target, r from jsonb_array_elements_text(p_proposal -> 'requirements') with ordinality x(r, n) order by n;
  end if;

  update public.ai_drafts set status = 'saved', saved_id = target, proposal = p_proposal where id = p_id;
  return target;
end $$;

revoke execute on function public.start_ai_request(), public.assistant_context(), public.save_ai_draft(uuid, jsonb) from public, anon;
grant execute on function public.start_ai_request(), public.assistant_context(), public.save_ai_draft(uuid, jsonb) to authenticated;
