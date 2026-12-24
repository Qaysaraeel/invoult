-- Conversations with the assistant. Only text is kept: images are read once and never stored.
create table public.chats (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (btrim(title) <> '' and char_length(title) <= 80),
  created_at timestamptz not null default now(),
  -- The last message. Renaming does not move a chat to the top.
  updated_at timestamptz not null default now(),
  unique (owner_id, id)
);
create index on public.chats (owner_id, updated_at desc);

create table public.chat_messages (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  chat_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  text text not null check (char_length(text) <= 20000),
  has_image boolean not null default false,
  draft_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  foreign key (owner_id, chat_id) references public.chats (owner_id, id) on delete cascade
);
create index on public.chat_messages (owner_id, chat_id, id);

do $$
declare t text;
begin
  foreach t in array array['chats', 'chat_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "owner only" on public.%I for all to authenticated
      using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Stores a question with its answer, in a new chat when p_chat is null.
create function public.add_chat_turn(p_chat uuid, p_title text, p_text text, p_has_image boolean, p_reply text, p_drafts uuid[])
returns jsonb language plpgsql set search_path = '' as $$
declare
  target uuid;
  question bigint;
begin
  if p_chat is null then
    insert into public.chats (title) values (p_title) returning id into target;
  else
    update public.chats set updated_at = now() where id = p_chat returning id into target;
    if target is null then raise exception 'chat_gone'; end if;
  end if;
  insert into public.chat_messages (chat_id, role, text, has_image) values (target, 'user', p_text, p_has_image) returning id into question;
  insert into public.chat_messages (chat_id, role, text, draft_ids) values (target, 'assistant', p_reply, p_drafts);
  return jsonb_build_object('chat', target, 'message', question);
end $$;

-- 50 chats, last used first. A search looks in titles and messages.
create function public.list_chats(p_search text, p_offset integer) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'updated_at', x.updated_at) order by x.updated_at desc, x.id), '[]')
  from (
    select c.* from public.chats c
    where p_search = '' or strpos(lower(c.title), lower(p_search)) > 0
      or exists (select 1 from public.chat_messages m where m.chat_id = c.id and strpos(lower(m.text), lower(p_search)) > 0)
    order by c.updated_at desc, c.id limit 50 offset p_offset
  ) x
$$;

-- The newest 50 messages, or the 50 before p_before, with the drafts as they are now. Null when there is no such chat.
create function public.read_chat(p_id uuid, p_before bigint) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('title', c.title, 'messages', coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'role', x.role, 'text', x.text, 'has_image', x.has_image, 'drafts', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'status', d.status, 'proposal', d.proposal, 'saved_id', d.saved_id, 'updated_at', d.updated_at) order by d.created_at)
      from public.ai_drafts d where d.id = any (x.draft_ids)), '[]')) order by x.id)
    from (
      select * from public.chat_messages m where m.chat_id = c.id and (p_before is null or m.id < p_before) order by m.id desc limit 50
    ) x), '[]'))
  from public.chats c where c.id = p_id
$$;

revoke execute on function public.add_chat_turn(uuid, text, text, boolean, text, uuid[]), public.list_chats(text, integer), public.read_chat(uuid, bigint) from public, anon;
grant execute on function public.add_chat_turn(uuid, text, text, boolean, text, uuid[]), public.list_chats(text, integer), public.read_chat(uuid, bigint) to authenticated;
