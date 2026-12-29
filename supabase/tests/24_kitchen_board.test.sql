-- The Kitchen screen (T228): one more job in the team, and which lines of an order are done and who did them.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(16);

insert into auth.users (id, email) values
  ('11111111-0000-0000-0000-000000000001', 'kanto@test.local'),
  ('22222222-0000-0000-0000-000000000002', 'tala@test.local');
insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kanto-smash', 'Kanto Smash', 'food', 'live', 39900, now(), now()),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'live', 39900, now(), now());
insert into public.staff (id, tenant_id, role, name, avatar) values
  ('5e000000-0000-0000-0000-00000000000b', 'bbbbbbbb-2222-0000-0000-000000000000', 'kitchen', 'Dan Perez', '{"kind":"face"}');
insert into public.categories (id, tenant_id, name, icon) values
  ('ca000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'Burgers', '{"kind":"emoji","char":"🍔"}'),
  ('ca000000-0000-0000-0000-000000000002', 'bbbbbbbb-2222-0000-0000-000000000000', 'Shirts', '{"kind":"emoji","char":"👕"}');
insert into public.items (id, tenant_id, category_id, name, base_price) values
  ('16000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'ca000000-0000-0000-0000-000000000001', 'Classic Smash', 18900),
  ('16000000-0000-0000-0000-000000000002', 'bbbbbbbb-2222-0000-0000-000000000000', 'ca000000-0000-0000-0000-000000000002', 'Linen Shirt', 59900);
insert into public.orders (id, tenant_id, business_date, order_no, token, pickup_code, type, payment_method, customer_name, due_at, start_by, subtotal, total) values
  ('0de50000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', '2026-12-30', 1, 'tok-aaaa-0000-0001', 'K7QX', 'pickup', 'cash', 'Maya Santos', now(), now(), 18900, 18900),
  ('0de50000-0000-0000-0000-000000000002', 'bbbbbbbb-2222-0000-0000-000000000000', '2026-12-30', 1, 'tok-bbbb-0000-0001', 'T4RM', 'pickup', 'cash', 'Leo Cruz', now(), now(), 59900, 59900);
insert into public.order_lines (id, tenant_id, order_id, item_id, name, qty, unit_price, line_total) values
  ('17000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000001', '16000000-0000-0000-0000-000000000001', 'Classic Smash', 1, 18900, 18900),
  ('17000000-0000-0000-0000-000000000002', 'bbbbbbbb-2222-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000002', '16000000-0000-0000-0000-000000000002', 'Linen Shirt', 1, 59900, 59900);

set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);

-- ---- The job --------------------------------------------------------------------------------
select lives_ok(
  $$ insert into public.staff (id, tenant_id, role, name, avatar) values
    ('5e000000-0000-0000-0000-00000000000a', 'aaaaaaaa-1111-0000-0000-000000000000', 'kitchen', 'Carlo Diaz', '{"kind":"face"}') $$,
  'someone who only cooks'
);
select throws_ok(
  $$ insert into public.staff (tenant_id, role, name, avatar) values ('aaaaaaaa-1111-0000-0000-000000000000', 'packer', 'Dan', '{"kind":"face"}') $$,
  '23514', null, 'a packer is the same job, not another one'
);
select throws_ok(
  $$ insert into public.staff (tenant_id, role) values ('aaaaaaaa-1111-0000-0000-000000000000', 'kitchen') $$,
  '23514', null, 'and has a name and a face like everyone'
);

-- ---- Ticks ----------------------------------------------------------------------------------
select is(
  (select made_at from public.order_lines where id = '17000000-0000-0000-0000-000000000001'), null,
  'a new line still has to be made'
);
select lives_ok(
  $$ update public.order_lines set made_at = now(), made_by_staff = '5e000000-0000-0000-0000-00000000000a'
     where id = '17000000-0000-0000-0000-000000000001' $$,
  'the cook ticks it'
);
select is(
  (select s.name from public.order_lines l join public.staff s on s.id = l.made_by_staff
    where l.id = '17000000-0000-0000-0000-000000000001'), 'Carlo Diaz', 'and it says who'
);
select throws_ok(
  $$ update public.order_lines set made_at = null where id = '17000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'nobody made a line that is not made'
);
select lives_ok(
  $$ update public.order_lines set made_at = null, made_by_staff = null where id = '17000000-0000-0000-0000-000000000001' $$,
  'the tick is taken back'
);
select lives_ok(
  $$ update public.order_lines set made_at = now() where id = '17000000-0000-0000-0000-000000000001' $$,
  'Smart App PH helping leaves no person'
);
select throws_ok(
  $$ update public.order_lines set made_at = now(), made_by_staff = '5e000000-0000-0000-0000-00000000000b'
     where id = '17000000-0000-0000-0000-000000000001' $$,
  '23503', null, 'never a person of another shop'
);

-- ---- Another shop ---------------------------------------------------------------------------
update public.order_lines set made_at = now() where id = '17000000-0000-0000-0000-000000000002';
select is(
  (select count(*)::integer from public.order_lines where id = '17000000-0000-0000-0000-000000000002'), 0,
  'another shop''s line is not there'
);
select is((select count(*)::integer from public.staff where name = 'Dan Perez'), 0, 'nor its people');
reset role;
select is(
  (select made_at from public.order_lines where id = '17000000-0000-0000-0000-000000000002'), null,
  'and trying to tick it changed nothing'
);

-- ---- The database around it -----------------------------------------------------------------
select has_index('public', 'order_events', 'order_events_ready', 'today''s made orders are found by an index');
select has_index('public', 'order_lines', 'order_lines_made_by_staff', 'the link to the person has an index');
set local role anon;
select throws_ok($$ select made_at from public.order_lines $$, '42501', null, 'a visitor reads no lines');
reset role;

select * from finish();
rollback;
