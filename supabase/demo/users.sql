-- 26 made-up users for showing the superadmin page. Not a migration: run it by hand, only in a project without real users.
-- Nobody can sign in as them (no password, no identity), nothing is sent to them (reminders and assistant are off), and running it again starts over.
-- To remove them, run only the two deletes.
delete from public.admin_log l using auth.users u where u.id = l.target_id and u.email like '%@demo.invoult.test';
delete from auth.users where email like '%@demo.invoult.test';

do $$
declare
  p record;
  owner uuid;
  item public.plans;
  today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  -- joined: days ago. seen: hours since the last sign-in. ends: days until the paid plan ends. pace: AI messages on a busy day.
  for p in select * from (values
    (1, 'Nadira Putri', 'ambis', 58, 3, 3, 61, 0, 9, true), (2, 'Bagas Pratama', 'ambis', 55, 7, 21, 214, 0, 8, true),
    (3, 'Salsabila Rahma', 'student', 53, 20, 5, 12, 0, 5, true), (4, 'Raka Aditya', 'free', 51, 30, null, 0, 0, 2, false),
    (5, 'Citra Lestari', 'student', 48, 5, 18, 88, 50, 5, true), (6, 'Fajar Nugroho', 'free', 46, 190, null, 30, 0, 0, false),
    (7, 'Aulia Zahra', 'ambis', 43, 2, 26, 318, 0, 7, true), (8, 'Dimas Saputra', 'student', 40, 11, 12, 47, 0, 4, false),
    (9, 'Keisha Maharani', 'free', 37, 52, null, 9, 0, 1, false), (10, 'Rizky Ramadhan', 'student', 34, 9, 27, 121, 0, 4, true),
    (11, 'Hana Safitri', 'free', 32, 26, null, 2, 0, 2, false), (12, 'Yoga Permana', 'ambis', 29, 4, 2, 145, 100, 8, true),
    (13, 'Intan Permata', 'free', 27, 75, null, 21, 0, 1, false), (14, 'Galih Wicaksono', 'student', 25, 16, 6, 70, 0, 4, false),
    (15, 'Meisya Anindita', 'free', 22, 12, null, 14, 20, 1, false), (16, 'Arkan Maulana', 'student', 19, 6, 11, 99, 0, 4, true),
    (17, 'Tiara Kusuma', 'free', 17, 41, null, 17, 0, 1, false), (18, 'Naufal Hakim', 'ambis', 14, 1, 16, 262, 0, 9, true),
    (19, 'Vania Larasati', 'student', 12, 8, 18, 109, 0, 4, false), (20, 'Iqbal Firmansyah', 'free', 9, 33, null, 24, 0, 1, false),
    (21, 'Zahwa Amelia', 'student', 8, 10, 22, 128, 0, 3, true), (22, 'Reyhan Akbar', 'free', 6, 15, null, 19, 0, 2, false),
    (23, 'Shafa Kirana', 'free', 4, 22, null, 25, 0, 1, false), (24, 'Daffa Alfarizi', 'student', 3, 5, 27, 139, 0, 4, false),
    (25, 'Nayla Azzahra', 'free', 2, 18, null, 27, 0, 1, false), (26, 'Bima Santoso', 'free', 1, 2, null, 28, 0, 2, false)
  ) v (n, name, plan, joined, seen, ends, credits, extra, pace, telegram) loop
    owner := gen_random_uuid();
    -- The sign-in server cannot read rows whose text columns are null.
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, confirmation_token, recovery_token, email_change, email_change_token_new,
        raw_app_meta_data, raw_user_meta_data, email_confirmed_at, created_at, updated_at, last_sign_in_at)
      values (owner, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', replace(lower(p.name), ' ', '.') || '@demo.invoult.test', '', '', '', '', '',
        '{"demo": true}', '{}', now() - make_interval(days => p.joined), now() - make_interval(days => p.joined), now(), now() - make_interval(hours => p.seen));
    insert into public.profiles (user_id, display_name, prefs) values (owner, p.name, '{"language": "id"}');
    select * into item from public.plans where id = p.plan;
    insert into public.memberships (owner_id, plan_id, period_end, credits, extra)
      values (owner, p.plan, now() + make_interval(days => coalesce(p.ends, 30 - p.joined % 30)), least(p.credits, item.credits), p.extra);
    if p.plan <> 'free' then
      insert into public.purchases (owner_id, plan_id, price, credits, created_at) values (owner, item.id, item.price, item.credits, now() - make_interval(days => least(30 - p.ends, p.joined), mins => p.n * 7));
    end if;
    if p.extra in (50, 100) then
      insert into public.purchases (owner_id, plan_id, price, credits, created_at) select owner, 'topup', t.price, t.credits, now() - make_interval(days => g) from public.plans t, generate_series(1, p.extra / 50) g where t.id = 'topup';
    end if;
    -- Fewer messages at the start and at weekends. The numbers are the same on every run.
    insert into public.ai_usage (owner_id, day, requests)
      select owner, d::date, r from generate_series(today - p.joined, today, interval '1 day') d,
        lateral (select round(p.pace * (0.35 + 0.65 * (60 - (today - d::date)) / 60.0) * (case when extract(isodow from d) > 5 then 0.5 else 1 end) * ((p.n * 7 + (today - d::date) * 5) % 9) / 6.0)::integer) x (r)
      where r > 0;
    -- Not a real chat, and without reminders nothing is ever sent to it.
    if p.telegram then insert into public.telegram_links (owner_id, chat_id, reminders) values (owner, -p.n, false); end if;
    insert into public.innovations (owner_id, name) select owner, 'Karya ' || g from generate_series(1, 1 + p.n % 4) g;
    insert into public.competitions (owner_id, name) select owner, 'Lomba ' || g from generate_series(1, p.n % 5) g;
  end loop;
end $$;

-- One gift of the superadmin, as the history shows it.
insert into public.admin_log (admin_id, action, target_id, detail, created_at)
  select (select user_id from public.admins order by created_at limit 1), 'account', u.id, jsonb_build_object('extra', x.extra, 'reason', x.reason), now() - x.ago
  from (values ('meisya.anindita', 20, 'Contoh: kredit pengganti karena AI gagal menjawab', interval '3 days')) x (who, extra, reason, ago)
  join auth.users u on u.email = x.who || '@demo.invoult.test';

select (select count(*) from auth.users where email like '%@demo.invoult.test') as users, (select sum(requests) from public.ai_usage a join auth.users u on u.id = a.owner_id where u.email like '%@demo.invoult.test') as messages,
  (select count(*) from public.purchases b join auth.users u on u.id = b.owner_id where u.email like '%@demo.invoult.test') as purchases;
