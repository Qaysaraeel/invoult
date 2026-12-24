-- Replaces everything the caller owns with the given rows, or changes nothing. Used by restore, import, demo and clear.
-- p_data holds one array per table, plus "profile". Every delete and update names the owner: the API refuses them without WHERE.
create function public.replace_workspace(p_data jsonb) returns void language plpgsql set search_path = '' as $$
declare
  owner uuid := (select auth.uid());
  t text;
  cols text;
  inserted bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(owner::text, 0));

  delete from public.achievements where owner_id = owner;
  delete from public.tasks where owner_id = owner;
  delete from public.competitions where owner_id = owner;
  delete from public.innovations where owner_id = owner;
  delete from public.folders where owner_id = owner;

  foreach t in array array['folders', 'innovations', 'innovation_sections', 'competitions', 'competition_entries',
    'requirements', 'milestones', 'tasks', 'subtasks', 'attachments', 'section_attachments', 'achievements'] loop
    if t = 'innovation_sections' then
      -- New innovations just received their default sections; the data brings its own.
      delete from public.innovation_sections where owner_id = owner;
    end if;
    select string_agg(quote_ident(a.attname), ', ') into cols from pg_catalog.pg_attribute a
      where a.attrelid = format('public.%I', t)::regclass and a.attnum > 0 and not a.attisdropped and a.attname <> 'owner_id';
    execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_recordset(null::public.%1$I, $1)', t, cols)
      using p_data -> t;
    get diagnostics inserted = row_count;
    if inserted is distinct from jsonb_array_length(p_data -> t) then
      raise exception 'Incomplete data for %.', t using errcode = '22023';
    end if;
  end loop;

  -- The folder trigger cannot see a cycle whose rows arrive in one statement.
  if exists (
    with recursive reached as (
      select f.id from public.folders f where f.owner_id = owner and f.parent_id is null
      union
      select f.id from public.folders f join reached r on f.parent_id = r.id where f.owner_id = owner
    )
    select 1 from public.folders f where f.owner_id = owner and f.id not in (select r.id from reached r)
  ) then
    raise exception 'A folder cannot be moved into itself or its descendants.' using errcode = '23514';
  end if;

  -- Adding sections, files and subtasks marked their parents as edited just now.
  update public.innovations i set updated_at = r.updated_at
    from jsonb_populate_recordset(null::public.innovations, p_data -> 'innovations') r where i.id = r.id and i.owner_id = owner;
  update public.tasks k set updated_at = r.updated_at
    from jsonb_populate_recordset(null::public.tasks, p_data -> 'tasks') r where k.id = r.id and k.owner_id = owner;

  update public.profiles set display_name = p_data #>> '{profile,display_name}',
    workspace_label = p_data #>> '{profile,workspace_label}', prefs = p_data #> '{profile,prefs}'
    where user_id = owner;
end $$;
revoke execute on function public.replace_workspace(jsonb) from public, anon;
grant execute on function public.replace_workspace(jsonb) to authenticated;
