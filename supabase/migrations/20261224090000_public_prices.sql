-- The landing page shows prices to visitors, so plans can be read without signing in. Everything else stays closed.
create policy "anyone" on public.plans for select to anon using (true);
grant select on public.plans to anon;
