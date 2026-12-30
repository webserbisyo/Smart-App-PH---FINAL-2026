-- Staff logins (T227): a person, their one PIN, the devices let in and who is on them. One shop's rows never open
-- another's, a login never points at two people, and every "who did it" is one person or one login.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(60);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-0000-0000-0000-000000000001', 'kanto@test.local', '{"full_name":"Kiko Reyes"}'),
  ('22222222-0000-0000-0000-000000000002', 'tala@test.local', '{"full_name":"Tala Cruz"}');
insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kanto-smash', 'Kanto Smash', 'food', 'live', 39900, now(), now()),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'live', 39900, now(), now());
insert into public.tenant_members (tenant_id, user_id, role) values
  ('aaaaaaaa-1111-0000-0000-000000000000', '11111111-0000-0000-0000-000000000001', 'owner'),
  ('bbbbbbbb-2222-0000-0000-000000000000', '22222222-0000-0000-0000-000000000002', 'owner');
insert into public.shop_settings (tenant_id) values
  ('aaaaaaaa-1111-0000-0000-000000000000'), ('bbbbbbbb-2222-0000-0000-000000000000') on conflict do nothing;

-- ---- The people -----------------------------------------------------------------------------
set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);
select ok(private.owner_staff_id() is not null, 'the owner has a row, with no name of its own');
select lives_ok(
  $$ insert into public.staff (id, tenant_id, role, name, avatar) values
    ('5e000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'cashier', 'Jen Flores', '{"kind":"face"}'),
    ('5e000000-0000-0000-0000-000000000002', 'aaaaaaaa-1111-0000-0000-000000000000', 'manager', 'Marco Diaz', '{"kind":"initials"}') $$,
  'a cashier and a manager'
);
select throws_ok(
  $$ insert into public.staff (tenant_id, role, name, avatar) values ('aaaaaaaa-1111-0000-0000-000000000000', 'boss', 'Bea', '{"kind":"initials"}') $$,
  '23514', null, 'only a job we know'
);
select throws_ok(
  $$ insert into public.staff (tenant_id, role, name) values ('aaaaaaaa-1111-0000-0000-000000000000', 'cashier', 'Bea') $$,
  '23514', null, 'a person needs a face'
);
select throws_ok(
  $$ insert into public.staff (tenant_id, role, name, avatar) values ('aaaaaaaa-1111-0000-0000-000000000000', 'cashier', 'Bea', '{"kind":"photo"}') $$,
  '23514', null, 'a ready-made face or initials, never a file'
);
select throws_ok(
  $$ insert into public.staff (tenant_id, role, name, avatar) values ('aaaaaaaa-1111-0000-0000-000000000000', 'cashier', ' Bea', '{"kind":"initials"}') $$,
  '23514', null, 'a name has no spaces around it'
);
select throws_ok(
  $$ update public.staff set name = 'Kiko' where role = 'owner' $$,
  '23514', null, 'the owner''s name stays on the owner''s login'
);
select throws_ok(
  $$ update public.staff set off_at = now() where role = 'owner' $$,
  '23514', null, 'the owner is never turned off'
);
select throws_ok(
  $$ insert into public.staff (tenant_id, role, name, avatar) values ('aaaaaaaa-1111-0000-0000-000000000000', 'cashier', 'JEN FLORES', '{"kind":"initials"}') $$,
  '23505', null, 'two people who can log in never share a name'
);
select throws_ok(
  $$ insert into public.staff (tenant_id, role, name, avatar) values ('bbbbbbbb-2222-0000-0000-000000000000', 'cashier', 'Spy', '{"kind":"initials"}') $$,
  '42501', null, 'never a person in another shop'
);
select throws_ok($$ delete from public.staff $$, '42501', null, 'a person is turned off, never deleted');
select throws_ok(
  $$ update public.staff set tenant_id = 'bbbbbbbb-2222-0000-0000-000000000000' $$,
  '42501', null, 'a person never moves to another shop'
);

-- The owner's face: this shop's owner, their name and picture, nothing else.
select results_eq(
  $$ select full_name from private.owner_face() $$, $$ values ('Kiko Reyes'::text) $$,
  'the tablet can show the owner of its own shop'
);
select set_config('app.tenant_id', '', true);
select is((select count(*)::integer from private.owner_face()), 0, 'no shop, no owner');
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);

-- ---- PINs -----------------------------------------------------------------------------------
select lives_ok(
  $$ insert into public.staff_pins (staff_id, tenant_id, kind, pin_hash, expires_at) values
    ('5e000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'starter', repeat('h', 40), now() + interval '1 day') $$,
  'a first PIN that ends'
);
select throws_ok(
  $$ insert into public.staff_pins (staff_id, tenant_id, kind, pin_hash) values
    ('5e000000-0000-0000-0000-000000000002', 'aaaaaaaa-1111-0000-0000-000000000000', 'starter', repeat('h', 40)) $$,
  '23514', null, 'a first PIN always ends'
);
select throws_ok(
  $$ insert into public.staff_pins (staff_id, tenant_id, kind, pin_hash) values
    ('5e000000-0000-0000-0000-000000000002', 'aaaaaaaa-1111-0000-0000-000000000000', 'own', '4821') $$,
  '23514', null, 'four plain numbers are never kept'
);
select throws_ok(
  $$ insert into public.staff_pins (staff_id, tenant_id, kind, pin_hash) values
    ('5e000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'own', repeat('h', 40)) $$,
  '23505', null, 'one PIN per person'
);
select throws_ok(
  $$ update public.staff_pins set fails = 6 $$, '23514', null, 'five tries, never six'
);

-- ---- Devices --------------------------------------------------------------------------------
select lives_ok(
  $$ insert into public.shop_devices (id, tenant_id, kind, name, staff_id, token_hash, link_hash, link_expires_at) values
    ('de000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'shared', 'Counter tablet', null, repeat('a', 43), null, null),
    ('de000000-0000-0000-0000-000000000002', 'aaaaaaaa-1111-0000-0000-000000000000', 'own', null, '5e000000-0000-0000-0000-000000000001', null, repeat('b', 43), now() + interval '15 minutes') $$,
  'the counter tablet, and a link for one phone'
);
create function pg_temp.device(p text) returns text language sql as $$
  select format('insert into public.shop_devices (tenant_id, kind, name, staff_id, token_hash, link_hash, link_expires_at)
    values (''aaaaaaaa-1111-0000-0000-000000000000'', %s)', p)
$$;
select throws_ok(pg_temp.device($$'shared', null, null, repeat('c', 43), null, null$$), '23514', null, 'a shared device has a name');
select throws_ok(pg_temp.device($$'shared', 'Tablet', '5e000000-0000-0000-0000-000000000001', repeat('c', 43), null, null$$), '23514', null, 'and nobody''s name on it');
select throws_ok(pg_temp.device($$'own', null, null, repeat('c', 43), null, null$$), '23514', null, 'an own phone has a person');
select throws_ok(pg_temp.device($$'own', 'Jen', '5e000000-0000-0000-0000-000000000001', repeat('c', 43), null, null$$), '23514', null, 'and is named after them, not twice');
select throws_ok(pg_temp.device($$'shared', 'Tablet', null, null, null, null$$), '23514', null, 'a device has a token or a link');
select lives_ok(pg_temp.device($$'shared', 'Tablet', null, repeat('e', 43), repeat('f', 43), now()$$), 'or both, until someone logged in (T242)');
select throws_ok(pg_temp.device($$'shared', 'Tablet', null, null, repeat('d', 43), null$$), '23514', null, 'a link always ends');
select throws_ok(pg_temp.device($$'shared', 'Tablet', null, 'the-token-itself', null, null$$), '23514', null, 'only a hash is kept');
select throws_ok(pg_temp.device($$'own', null, '5e000000-0000-0000-0000-00000000000f', repeat('c', 43), null, null$$), '23503', null, 'the person is of this shop');
select throws_ok(
  $$ update public.shop_devices set staff_id = '5e000000-0000-0000-0000-000000000002' where kind = 'own' $$,
  '42501', null, 'a phone never moves to another person'
);
select throws_ok($$ delete from public.shop_devices $$, '42501', null, 'a device is logged out, not deleted, by the app');

-- ---- Logins ---------------------------------------------------------------------------------
select lives_ok(
  $$ insert into public.staff_sessions (tenant_id, staff_id, device_id, kind, token_hash, expires_at) values
    ('aaaaaaaa-1111-0000-0000-000000000000', '5e000000-0000-0000-0000-000000000001', 'de000000-0000-0000-0000-000000000001', 'in', repeat('s', 43), now() + interval '1 hour') $$,
  'Jen is on the tablet'
);
select throws_ok(
  $$ insert into public.staff_sessions (tenant_id, staff_id, device_id, kind, token_hash, expires_at) values
    ('aaaaaaaa-1111-0000-0000-000000000000', '5e000000-0000-0000-0000-000000000002', 'de000000-0000-0000-0000-000000000001', 'in', repeat('t', 43), now() + interval '1 hour') $$,
  '23505', null, 'one person at a time on a device'
);
select lives_ok($$ update public.staff_sessions set ended_at = now() $$, 'Jen locks it');
select lives_ok(
  $$ insert into public.staff_sessions (tenant_id, staff_id, device_id, kind, token_hash, expires_at) values
    ('aaaaaaaa-1111-0000-0000-000000000000', '5e000000-0000-0000-0000-000000000002', 'de000000-0000-0000-0000-000000000001', 'in', repeat('t', 43), now() + interval '1 hour') $$,
  'then Marco is on it'
);
select throws_ok(
  $$ update public.staff_sessions set staff_id = '5e000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'a login never turns into someone else''s'
);
select throws_ok(
  $$ update public.staff_sessions set expires_at = now() + interval '1 year' $$,
  '42501', null, 'and never gets longer'
);

-- ---- Another shop ---------------------------------------------------------------------------
select set_config('app.tenant_id', 'bbbbbbbb-2222-0000-0000-000000000000', true);
select is((select count(*)::integer from public.staff), 0, 'another shop sees no people');
select is((select count(*)::integer from public.staff_pins), 0, 'no PINs');
select is((select count(*)::integer from public.shop_devices), 0, 'no devices');
select is((select count(*)::integer from public.staff_sessions), 0, 'no logins');
select results_eq($$ select full_name from private.owner_face() $$, $$ values ('Tala Cruz'::text) $$, 'and only its own owner');
select throws_ok(
  $$ insert into public.staff_pins (staff_id, tenant_id, kind, pin_hash) values
    ('5e000000-0000-0000-0000-000000000002', 'bbbbbbbb-2222-0000-0000-000000000000', 'own', repeat('h', 40)) $$,
  '23503', null, 'a PIN never points at another shop''s person'
);

-- ---- Who did it: one person or one login ----------------------------------------------------
reset role;
create function pg_temp.one_who(p_table text) returns text language sql as $$
  select string_agg(conname, ',') from pg_constraint
  where conrelid = ('public.' || p_table)::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%num_nonnulls(%staff%'
$$;
select is(pg_temp.one_who('payment_proofs'), 'payment_proofs_one_decider', 'a photo is decided by one');
select is(pg_temp.one_who('reward_claims'), 'reward_claims_one_giver', 'a prize is given by one');
select is(pg_temp.one_who('stamp_entries'), 'stamp_entries_one_actor', 'a stamp is given by one');
select is(pg_temp.one_who('member_changes'), 'member_changes_one_actor', 'a member is changed by one');

-- ---- A write sent twice ---------------------------------------------------------------------
set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);
select set_config('app.user_id', '11111111-0000-0000-0000-000000000001', true);
select lives_ok(
  $$ insert into public.request_keys (user_id, key, route) values
    ('11111111-0000-0000-0000-000000000001', '4e000000-0000-0000-0000-000000000001', 'POST /x') on conflict (user_id, key) do nothing $$,
  'the API that runs before this migration still writes its keys'
);
select set_config('app.user_id', '', true);
select set_config('app.staff_id', '5e000000-0000-0000-0000-000000000001', true);
select is((select count(*)::integer from public.request_keys), 0, 'a person never reads the owner''s keys');
select lives_ok(
  $$ insert into public.request_keys (staff_id, key, route) values
    ('5e000000-0000-0000-0000-000000000001', '4e000000-0000-0000-0000-000000000001', 'POST /x') $$,
  'and has their own, also for the same key'
);
select throws_ok(
  $$ insert into public.request_keys (staff_id, key, route) values
    ('5e000000-0000-0000-0000-000000000002', '4e000000-0000-0000-0000-000000000002', 'POST /x') $$,
  '42501', null, 'never in someone else''s name'
);
select throws_ok(
  $$ insert into public.request_keys (staff_id, key, route) values
    ('5e000000-0000-0000-0000-000000000001', '4e000000-0000-0000-0000-000000000001', 'POST /x') $$,
  '23505', null, 'the same tap once'
);

-- ---- The limit and the log ------------------------------------------------------------------
select is((select cashier_limit from public.shop_settings), 'small', 'a shop starts with the small limit');
select throws_ok($$ update public.shop_settings set cashier_limit = '20000' $$, '23514', null, 'a rule we know, not an amount');
select lives_ok($$ update public.shop_settings set cashier_limit = 'ask' $$, 'the owner picks another one');
select lives_ok(
  $$ insert into public.shop_log (tenant_id, by, staff_id, action, subject)
    select 'aaaaaaaa-1111-0000-0000-000000000000', 'staff', private.owner_staff_id(), 'person_added', 'Jen Flores' $$,
  'the log knows team changes'
);
select throws_ok(
  $$ insert into public.shop_log (tenant_id, by, staff_id, action, subject)
    select 'aaaaaaaa-1111-0000-0000-000000000000', 'staff', private.owner_staff_id(), 'person_deleted', 'Jen Flores' $$,
  '23514', null, 'and nothing it has no words for'
);
select lives_ok(
  $$ insert into public.shop_log (tenant_id, by, staff_id, action)
    select 'aaaaaaaa-1111-0000-0000-000000000000', 'staff', private.owner_staff_id(), 'shop_paused' $$,
  'who paused the shop, about nothing else'
);
select throws_ok(
  $$ insert into public.shop_log (tenant_id, by, staff_id, action, subject)
    select 'aaaaaaaa-1111-0000-0000-000000000000', 'staff', private.owner_staff_id(), 'shop_busy', 'x' $$,
  '23514', 'new row for relation "shop_log" violates check constraint "shop_log_shape"', 'so it never carries a subject'
);
select throws_ok($$ delete from public.shop_log $$, '42501', null, 'nobody at the shop can clean the log');

select * from finish();
rollback;
