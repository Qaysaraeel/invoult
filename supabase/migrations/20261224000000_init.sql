-- Invoult schema. Every row belongs to one owner; composite foreign keys keep relations inside that owner.

begin;

-- Tables ---------------------------------------------------------------------

-- New rows sort after existing ones; innovations negate it to sort first. Starts high to leave room for imported positions.
create sequence public.position_seq start 1000000;

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  display_name text not null check (char_length(display_name) <= 60),
  workspace_label text not null default 'Personal workspace' check (char_length(workspace_label) <= 60),
  prefs jsonb not null default '{}' check (jsonb_typeof(prefs) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.folders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  parent_id uuid,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 240),
  color text not null default 'blue' check (color in ('amber', 'blue', 'purple', 'green', 'coral', 'gray')),
  icon text not null default 'none' check (icon in ('none', 'layers', 'briefcase', 'code', 'image', 'globe', 'star')),
  position bigint not null default nextval('public.position_seq'),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, id),
  foreign key (owner_id, parent_id) references public.folders (owner_id, id)
);
create unique index folders_name_key on public.folders (owner_id, parent_id, lower(name)) nulls not distinct;

create table public.innovations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  folder_id uuid,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  short_description text not null default '' check (char_length(short_description) <= 120),
  status text not null default 'Planning' check (status in ('Planning', 'In development', 'Active', 'Completed', 'Archived')),
  color text not null default '#7184a5' check (color ~ '^#[0-9a-fA-F]{3,8}$'),
  position bigint not null default -nextval('public.position_seq'),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, id),
  foreign key (owner_id, folder_id) references public.folders (owner_id, id)
);
create unique index innovations_name_key on public.innovations (owner_id, lower(name));
create index on public.innovations (owner_id, folder_id);

create table public.innovation_sections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  innovation_id uuid not null,
  type text not null check (type in ('text', 'links', 'checklist', 'table', 'files', 'gallery')),
  title text not null check (btrim(title) <> ''),
  position bigint not null default nextval('public.position_seq'),
  builtin text check (builtin in ('about', 'quick-links')),
  payload jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, innovation_id, id),
  unique (owner_id, innovation_id, builtin),
  foreign key (owner_id, innovation_id) references public.innovations (owner_id, id) on delete cascade,
  -- coalesce: a missing key yields null, which a check constraint would accept.
  constraint innovation_sections_payload_check check (coalesce(case type
    when 'text' then jsonb_typeof(payload -> 'text') = 'string'
    when 'links' then jsonb_typeof(payload -> 'items') = 'array'
    when 'checklist' then jsonb_typeof(payload -> 'items') = 'array'
    when 'table' then jsonb_typeof(payload -> 'columns') = 'array' and jsonb_typeof(payload -> 'rows') = 'array'
    else payload = '{}'
  end, false))
);

create table public.competitions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (btrim(name) <> ''),
  organizer text not null default '',
  field text not null default '',
  deadline date,
  status text not null default 'Planning' check (status in ('Interested', 'Planning', 'Preparing', 'Submitted', 'Finalist', 'Won', 'Lost', 'Archived')),
  guidebook_url text not null default '' check (guidebook_url = '' or guidebook_url ~* '^https?://'),
  registration_url text not null default '' check (registration_url = '' or registration_url ~* '^https?://'),
  team text not null default '',
  notes text not null default '',
  gaps text not null default '',
  result_placement text not null default '',
  result_award text not null default '',
  result_certificate_url text not null default '' check (result_certificate_url = '' or result_certificate_url ~* '^https?://'),
  result_feedback text not null default '',
  result_evaluation text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, id)
);
create index on public.competitions (owner_id, deadline);

create table public.competition_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  competition_id uuid not null,
  innovation_id uuid,
  innovation_name_snapshot text not null default '',
  status text not null default 'Planning' check (status in ('Interested', 'Planning', 'Preparing', 'Submitted', 'Finalist', 'Won', 'Lost', 'Archived')),
  deadline_override date,
  team text not null default '',
  notes text not null default '',
  gaps text not null default '',
  result_placement text not null default '',
  result_award text not null default '',
  result_certificate_url text not null default '' check (result_certificate_url = '' or result_certificate_url ~* '^https?://'),
  result_feedback text not null default '',
  result_evaluation text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, id),
  -- Unlinked entries have a null innovation and never collide.
  unique (owner_id, competition_id, innovation_id),
  foreign key (owner_id, competition_id) references public.competitions (owner_id, id) on delete cascade,
  foreign key (owner_id, innovation_id) references public.innovations (owner_id, id) on delete set null (innovation_id)
);
create index on public.competition_entries (owner_id, competition_id);
create index on public.competition_entries (owner_id, innovation_id);

create table public.requirements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  competition_id uuid,
  entry_id uuid,
  text text not null check (btrim(text) <> ''),
  is_done boolean not null default false,
  position bigint not null default nextval('public.position_seq'),
  created_at timestamptz not null default now(),
  check (num_nonnulls(competition_id, entry_id) = 1),
  foreign key (owner_id, competition_id) references public.competitions (owner_id, id) on delete cascade,
  foreign key (owner_id, entry_id) references public.competition_entries (owner_id, id) on delete cascade
);
create index on public.requirements (owner_id, competition_id);
create index on public.requirements (owner_id, entry_id);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  competition_id uuid not null,
  name text not null check (btrim(name) <> ''),
  milestone_date date not null,
  created_at timestamptz not null default now(),
  foreign key (owner_id, competition_id) references public.competitions (owner_id, id) on delete cascade
);
create index on public.milestones (owner_id, competition_id);

-- A task or achievement has at most one scope. None means standalone (task) or historical (achievement).
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (btrim(name) <> ''),
  description text not null default '',
  status text not null default 'To Do' check (status in ('To Do', 'In Progress', 'Review', 'Done')),
  previous_active_status text check (previous_active_status in ('To Do', 'In Progress', 'Review')),
  priority text not null default 'Medium' check (priority in ('Low', 'Medium', 'High')),
  deadline date,
  innovation_id uuid,
  competition_id uuid,
  entry_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, id),
  check (num_nonnulls(innovation_id, competition_id, entry_id) <= 1),
  foreign key (owner_id, innovation_id) references public.innovations (owner_id, id) on delete set null (innovation_id),
  foreign key (owner_id, competition_id) references public.competitions (owner_id, id) on delete cascade,
  foreign key (owner_id, entry_id) references public.competition_entries (owner_id, id) on delete cascade
);
create index on public.tasks (owner_id, deadline);
create index on public.tasks (owner_id, innovation_id);
create index on public.tasks (owner_id, competition_id);
create index on public.tasks (owner_id, entry_id);

create table public.subtasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  task_id uuid not null,
  text text not null check (btrim(text) <> ''),
  is_done boolean not null default false,
  position bigint not null default nextval('public.position_seq'),
  created_at timestamptz not null default now(),
  foreign key (owner_id, task_id) references public.tasks (owner_id, id) on delete cascade
);
create index on public.subtasks (owner_id, task_id);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('file', 'link')),
  name text not null check (btrim(name) <> ''),
  mime_type text,
  size_bytes bigint check (size_bytes between 0 and 20971520),
  storage_path text,
  external_url text check (external_url ~* '^https?://'),
  innovation_id uuid,
  competition_id uuid,
  entry_id uuid,
  created_at timestamptz not null default now(),
  unique (owner_id, innovation_id, id),
  check (num_nonnulls(innovation_id, competition_id, entry_id) = 1),
  check (case kind
    when 'file' then storage_path is not null and size_bytes is not null and external_url is null
    else storage_path is null and external_url is not null
  end),
  -- A row can only point at its own object, so deleting it can never queue another file.
  check (storage_path = owner_id::text || '/' || id::text),
  foreign key (owner_id, innovation_id) references public.innovations (owner_id, id) on delete cascade,
  foreign key (owner_id, competition_id) references public.competitions (owner_id, id) on delete cascade,
  foreign key (owner_id, entry_id) references public.competition_entries (owner_id, id) on delete cascade
);
create index on public.attachments (owner_id, competition_id);
create index on public.attachments (owner_id, entry_id);

-- innovation_id is part of both keys, so a section can only use files of its own innovation.
create table public.section_attachments (
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  innovation_id uuid not null,
  section_id uuid not null,
  attachment_id uuid not null,
  position bigint not null default nextval('public.position_seq'),
  primary key (section_id, attachment_id),
  foreign key (owner_id, innovation_id, section_id) references public.innovation_sections (owner_id, innovation_id, id) on delete cascade,
  foreign key (owner_id, innovation_id, attachment_id) references public.attachments (owner_id, innovation_id, id) on delete cascade
);
create index on public.section_attachments (owner_id, innovation_id, attachment_id);

create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (btrim(name) <> ''),
  result text not null default '',
  achieved_date date,
  level text not null default 'Unspecified' check (level in ('Unspecified', 'School', 'District / city', 'Provincial', 'National', 'International', 'Other')),
  organizer text not null default '',
  award text not null default '',
  evidence_url text not null default '' check (evidence_url = '' or evidence_url ~* '^https?://'),
  notes text not null default '',
  archived boolean not null default false,
  from_result boolean not null default false,
  context_snapshot text not null default '',
  innovation_id uuid,
  competition_id uuid,
  entry_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(innovation_id, competition_id, entry_id) <= 1),
  foreign key (owner_id, innovation_id) references public.innovations (owner_id, id) on delete set null (innovation_id),
  foreign key (owner_id, competition_id) references public.competitions (owner_id, id) on delete set null (competition_id),
  foreign key (owner_id, entry_id) references public.competition_entries (owner_id, id) on delete set null (entry_id)
);
create unique index achievements_competition_result_key on public.achievements (competition_id) where from_result;
create unique index achievements_entry_result_key on public.achievements (entry_id) where from_result;
create index on public.achievements (owner_id, innovation_id);
create index on public.achievements (owner_id, competition_id);
create index on public.achievements (owner_id, entry_id);

-- Files whose metadata is gone. The app removes them through the Storage API, then deletes the row.
-- No foreign key to auth.users: deleting a user must still be able to queue that user's files.
create table public.storage_deletions (
  storage_path text primary key,
  owner_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  check (storage_path like owner_id::text || '/%')
);
create index on public.storage_deletions (owner_id);

-- Triggers -------------------------------------------------------------------

-- Pinning and reordering do not count as an edit for "Last updated".
create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
declare
  ignored constant text[] := array['position', 'pinned', 'updated_at'];
begin
  if to_jsonb(new) - ignored is distinct from to_jsonb(old) - ignored then
    new.updated_at := now();
  end if;
  return new;
end $$;

create function public.prevent_folder_cycle() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.parent_id is null then return new; end if;
  -- Serialise moves per owner; two concurrent moves could otherwise form a cycle together.
  perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text, 0));
  if exists (
    with recursive ancestors as (
      select f.id, f.parent_id from public.folders f where f.id = new.parent_id
      union
      select f.id, f.parent_id from public.folders f join ancestors a on f.id = a.parent_id
    )
    select 1 from ancestors where id = new.id
  ) or new.parent_id = new.id then
    raise exception 'A folder cannot be moved into itself or its descendants.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger prevent_folder_cycle before insert or update of parent_id on public.folders
  for each row execute function public.prevent_folder_cycle();

-- Runs once per innovation, so a deleted default section never comes back.
create function public.add_default_sections() returns trigger language plpgsql set search_path = '' as $$
begin
  insert into public.innovation_sections (owner_id, innovation_id, type, title, position, builtin, payload) values
    (new.owner_id, new.id, 'text', 'About this innovation', 0, 'about', jsonb_build_object('text', new.short_description)),
    (new.owner_id, new.id, 'links', 'Quick links', 1, 'quick-links', '{"items": []}');
  return null;
end $$;
create trigger add_default_sections after insert on public.innovations
  for each row execute function public.add_default_sections();

create function public.touch_innovation() returns trigger language plpgsql set search_path = '' as $$
begin
  update public.innovations set updated_at = now()
  where id = case tg_op when 'DELETE' then old.innovation_id else new.innovation_id end;
  return null;
end $$;
create trigger touch_innovation after insert or update or delete on public.innovation_sections
  for each row execute function public.touch_innovation();
create trigger touch_innovation after insert or update or delete on public.attachments
  for each row execute function public.touch_innovation();

-- The snapshot follows the innovation name while linked and stays as it was once unlinked.
create function public.snapshot_entry_innovation() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.innovation_id is not null then
    select i.name into new.innovation_name_snapshot from public.innovations i where i.id = new.innovation_id;
    -- An unknown id finds no name; leave the refusal to the foreign key.
    new.innovation_name_snapshot := coalesce(new.innovation_name_snapshot, '');
  end if;
  return new;
end $$;
create trigger snapshot_entry_innovation before insert or update of innovation_id on public.competition_entries
  for each row execute function public.snapshot_entry_innovation();

create function public.rename_entry_snapshots() returns trigger language plpgsql set search_path = '' as $$
begin
  update public.competition_entries set innovation_name_snapshot = new.name where innovation_id = new.id;
  return null;
end $$;
create trigger rename_entry_snapshots after update of name on public.innovations
  for each row when (old.name is distinct from new.name) execute function public.rename_entry_snapshots();

-- Achievements outlive their source, so its name is written down before the source goes.
create function public.keep_achievement_context() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'innovations' then
    update public.achievements set context_snapshot = old.name, innovation_id = null where innovation_id = old.id;
  elsif tg_table_name = 'competitions' then
    update public.achievements set context_snapshot = old.name, competition_id = null where competition_id = old.id;
    -- Entries are removed by the cascade, when this competition's name can no longer be read.
    update public.achievements a
      set context_snapshot = coalesce(nullif(e.innovation_name_snapshot, ''), 'Unlinked entry') || ' · ' || old.name, entry_id = null
      from public.competition_entries e where e.competition_id = old.id and a.entry_id = e.id;
  else
    update public.achievements a
      set context_snapshot = coalesce(nullif(old.innovation_name_snapshot, ''), 'Unlinked entry') || ' · ' || c.name, entry_id = null
      from public.competitions c where c.id = old.competition_id and a.entry_id = old.id;
  end if;
  return old;
end $$;
create trigger keep_achievement_context before delete on public.innovations
  for each row execute function public.keep_achievement_context();
create trigger keep_achievement_context before delete on public.competitions
  for each row execute function public.keep_achievement_context();
create trigger keep_achievement_context before delete on public.competition_entries
  for each row execute function public.keep_achievement_context();

create function public.queue_storage_deletion() returns trigger language plpgsql set search_path = '' as $$
begin
  insert into public.storage_deletions (storage_path, owner_id) values (old.storage_path, old.owner_id)
  on conflict do nothing;
  return null;
end $$;
create trigger queue_storage_deletion after delete on public.attachments
  for each row when (old.storage_path is not null) execute function public.queue_storage_deletion();

-- Functions called by the app. They run as the caller, so row level security still applies. ---------

create function public.delete_folder(p_id uuid) returns void language plpgsql set search_path = '' as $$
declare
  target public.folders;
begin
  select * into target from public.folders where id = p_id for update;
  if not found then raise exception 'This item no longer exists.' using errcode = 'P0002'; end if;
  if exists (
    select 1 from public.folders child
    join public.folders sibling on sibling.owner_id = child.owner_id
      and sibling.parent_id is not distinct from target.parent_id
      and lower(sibling.name) = lower(child.name) and sibling.id not in (child.id, p_id)
    where child.parent_id = p_id
  ) then
    raise exception 'Move or rename conflicting subfolders before deleting.' using errcode = '23505';
  end if;
  -- A child may share the deleted folder's own name; free that name first.
  update public.folders set name = left(p_id::text, 80) where id = p_id;
  update public.folders set parent_id = target.parent_id where parent_id = p_id;
  update public.innovations set folder_id = target.parent_id where folder_id = p_id;
  delete from public.folders where id = p_id;
end $$;

create function public.swap_position(p_table text, p_a uuid, p_b uuid) returns void language plpgsql set search_path = '' as $$
declare
  changed integer;
begin
  if p_table not in ('folders', 'innovations', 'innovation_sections', 'requirements', 'subtasks') then
    raise exception 'Unsupported table.' using errcode = '22023';
  end if;
  execute format(
    'update public.%1$I t set position = o.position from public.%1$I o
     where (t.id = $1 and o.id = $2) or (t.id = $2 and o.id = $1)', p_table) using p_a, p_b;
  get diagnostics changed = row_count;
  if changed <> 2 then raise exception 'This item no longer exists.' using errcode = 'P0002'; end if;
end $$;

-- Links every given innovation to every given competition and copies the general requirements.
create function public.link_entries(p_competition_ids uuid[], p_innovation_ids uuid[]) returns integer language plpgsql set search_path = '' as $$
declare
  created integer;
begin
  with added as (
    insert into public.competition_entries (competition_id, innovation_id)
    select c, i from unnest(p_competition_ids) c cross join unnest(p_innovation_ids) i
    on conflict (owner_id, competition_id, innovation_id) do nothing
    returning id, competition_id
  ), copied as (
    insert into public.requirements (entry_id, text, position)
    select added.id, r.text, r.position from added join public.requirements r on r.competition_id = added.competition_id
  )
  select count(*) into created from added;
  return created;
end $$;

-- Access ---------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['folders', 'innovations', 'innovation_sections', 'competitions', 'competition_entries',
    'requirements', 'milestones', 'tasks', 'subtasks', 'attachments', 'section_attachments', 'achievements',
    'storage_deletions', 'profiles'] loop
    execute format('alter table public.%I enable row level security', t);
    -- "for all" covers select, insert, update and delete.
    execute format('create policy "owner only" on public.%1$I for all to authenticated
      using (%2$I = (select auth.uid())) with check (%2$I = (select auth.uid()))',
      t, case t when 'profiles' then 'user_id' else 'owner_id' end);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
  foreach t in array array['profiles', 'folders', 'innovations', 'innovation_sections', 'competitions',
    'competition_entries', 'tasks', 'achievements'] loop
    execute format('create trigger touch_updated_at before update on public.%I
      for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

revoke all on sequence public.position_seq from anon;
grant usage on sequence public.position_seq to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.delete_folder(uuid), public.swap_position(text, uuid, uuid),
  public.link_entries(uuid[], uuid[]) to authenticated;

-- Storage: private bucket, one top-level folder per owner.
insert into storage.buckets (id, name, public, file_size_limit) values ('attachments', 'attachments', false, 20971520);
create policy "attachments owner only" on storage.objects for all to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
