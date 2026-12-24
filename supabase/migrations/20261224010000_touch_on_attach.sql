-- Attaching a file to a section, or detaching it, counts as an edit of the innovation.
create trigger touch_innovation after insert or delete on public.section_attachments
  for each row execute function public.touch_innovation();

-- Editing a subtask counts as an edit of its task.
create function public.touch_task() returns trigger language plpgsql set search_path = '' as $$
begin
  update public.tasks set updated_at = now()
  where id = case tg_op when 'DELETE' then old.task_id else new.task_id end;
  return null;
end $$;
revoke execute on function public.touch_task() from public, anon;
create trigger touch_task after insert or update or delete on public.subtasks
  for each row execute function public.touch_task();
