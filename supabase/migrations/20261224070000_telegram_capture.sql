-- Recording competitions by sending them to the Telegram bot.
-- The bot's chat with the assistant, and the draft whose correction it is waiting for. Both are the owner's own rows.
alter table public.telegram_links
  add column conversation uuid,
  add column editing uuid references public.ai_drafts on delete set null,
  add foreign key (owner_id, conversation) references public.chats (owner_id, id) on delete set null (conversation);
grant update (conversation, editing) on public.telegram_links to authenticated;

-- Messages already taken, because Telegram repeats a message it is unsure about. Kept for two days.
create table public.telegram_messages (
  owner_id uuid not null default auth.uid() references public.telegram_links on delete cascade,
  chat_id bigint not null,
  message_id bigint not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, chat_id, message_id)
);
alter table public.telegram_messages enable row level security;
create policy "owner only" on public.telegram_messages for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.telegram_messages from anon, authenticated;
grant select, insert, delete on public.telegram_messages to authenticated;

create function public.telegram_owner(p_chat bigint) returns uuid language sql stable security definer set search_path = '' as $$
  select owner_id from public.telegram_links where chat_id = p_chat
$$;

-- Continues the transaction as the signed-in owner of a chat. From here row level security applies, exactly as on the website,
-- so nothing below can reach another account. Only a function that runs as its caller may change the role.
create function public.act_as_telegram_owner(p_chat bigint) returns void language plpgsql set search_path = '' as $$
declare
  target uuid := public.telegram_owner(p_chat);
begin
  if target is null then raise exception 'unlinked'; end if;
  perform set_config('request.jwt.claim.sub', target::text, true),
    set_config('request.jwt.claims', jsonb_build_object('sub', target, 'role', 'authenticated')::text, true),
    set_config('role', 'authenticated', true);
  if current_user <> 'authenticated' or (select auth.uid()) is distinct from target then raise exception 'Could not act as the owner.'; end if;
end $$;

-- A draft as the bot shows it. version changes with every edit, so a button never saves something the owner has not seen.
create function public.telegram_draft(d public.ai_drafts) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', d.id, 'status', d.status, 'proposal', d.proposal, 'version', (extract(epoch from d.updated_at) * 1000000)::bigint::text,
    'target', coalesce((select c.name from public.competitions c where c.id::text = d.proposal ->> 'competition_id'),
      (select i.name from public.innovations i where i.id::text = d.proposal ->> 'innovation_id'), ''))
$$;

-- Takes a message once and counts it. Null when it was taken before.
create function public.telegram_start(p_chat bigint, p_message bigint) returns jsonb language plpgsql set search_path = '' as $$
declare
  context jsonb;
begin
  perform public.act_as_telegram_owner(p_chat);
  delete from public.telegram_messages where created_at < now() - interval '2 days';
  insert into public.telegram_messages (chat_id, message_id) values (p_chat, p_message) on conflict do nothing;
  if not found then return null; end if;
  context := public.assistant_context();
  if not (context ->> 'enabled')::boolean then return jsonb_build_object('problem', 'off'); end if;
  if not public.start_ai_request() then return jsonb_build_object('problem', 'limit'); end if;
  return jsonb_build_object('context', context, 'editing', (select l.editing from public.telegram_links l), 'history', coalesce((
    select jsonb_agg(jsonb_build_object('role', x.role, 'text', x.text) order by x.id)
    from (select m.* from public.chat_messages m join public.telegram_links l on l.conversation = m.chat_id order by m.id desc limit 4) x), '[]'));
end $$;

-- Stores the answer: p_drafts holds {id, proposal}, where id is a waiting draft to replace or ''. All of it or none of it.
create function public.telegram_finish(p_chat bigint, p_text text, p_has_image boolean, p_reply text, p_drafts jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  item jsonb;
  draft uuid;
  drafts uuid[] := '{}';
  turn jsonb;
begin
  perform public.act_as_telegram_owner(p_chat);
  for item in select value from jsonb_array_elements(p_drafts) with ordinality order by ordinality loop
    update public.ai_drafts set proposal = item -> 'proposal' where id = nullif(item ->> 'id', '')::uuid and status = 'ready' returning id into draft;
    if draft is null then insert into public.ai_drafts (proposal) values (item -> 'proposal') returning id into draft; end if;
    drafts := drafts || draft;
  end loop;
  turn := public.add_chat_turn((select l.conversation from public.telegram_links l), 'Telegram', p_text, p_has_image, p_reply, drafts);
  update public.telegram_links set conversation = (turn ->> 'chat')::uuid, editing = null where owner_id = (select auth.uid());
  return coalesce((select jsonb_agg(public.telegram_draft(d) order by array_position(drafts, d.id)) from public.ai_drafts d where d.id = any (drafts)), '[]');
end $$;

-- What a button does: 'save', 'drop' or 'edit'. Null when there is no such draft; "changed" when it must be looked at again first.
create function public.telegram_press(p_chat bigint, p_action text, p_id uuid, p_version text) returns jsonb language plpgsql set search_path = '' as $$
declare
  draft public.ai_drafts;
  changed boolean := false;
begin
  perform public.act_as_telegram_owner(p_chat);
  select * into draft from public.ai_drafts where id = p_id for update;
  if draft.id is null then return null; end if;
  if draft.status = 'ready' then
    if p_action = 'drop' then
      update public.ai_drafts set status = 'discarded' where id = p_id;
    elsif p_action = 'edit' then
      update public.telegram_links set editing = p_id where owner_id = (select auth.uid());
    elsif public.telegram_draft(draft) ->> 'version' <> p_version then
      changed := true;
    else
      begin
        perform public.save_ai_draft(p_id, draft.proposal);
      exception when raise_exception then
        if sqlerrm <> 'draft_stale' then raise; end if;
        -- The competition has another deadline now: show that one next to the new one.
        update public.ai_drafts set proposal = proposal || jsonb_build_object('old_deadline', coalesce(
          (select c.deadline::text from public.competitions c where c.id = (draft.proposal ->> 'competition_id')::uuid), '')) where id = p_id;
        changed := true;
      end;
    end if;
    select * into draft from public.ai_drafts where id = p_id;
  end if;
  return public.telegram_draft(draft) || jsonb_build_object('changed', changed);
end $$;

revoke execute on function public.telegram_owner(bigint), public.act_as_telegram_owner(bigint), public.telegram_start(bigint, bigint),
  public.telegram_finish(bigint, text, boolean, text, jsonb), public.telegram_press(bigint, text, uuid, text) from public, anon, authenticated;
grant execute on function public.telegram_owner(bigint), public.act_as_telegram_owner(bigint), public.telegram_start(bigint, bigint),
  public.telegram_finish(bigint, text, boolean, text, jsonb), public.telegram_press(bigint, text, uuid, text) to service_role;
revoke execute on function public.telegram_draft(public.ai_drafts) from public, anon;
grant execute on function public.telegram_draft(public.ai_drafts) to authenticated;
