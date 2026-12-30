-- Points (T240): a shop changes over to points and back without anybody losing one, prizes keep their rules, points go
-- back in parts and stamps whole, and another shop sees nothing.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(38);

insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kape-juan', 'Kapé Juan', 'food', 'live', 99900, now(), now()),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'live', 99900, now(), now());
insert into public.stamp_cards (tenant_id, status, stamps_needed, reward_kind, reward_amount, reward_title) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'on', 10, 'discount', 5000, '₱50 off'),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'on', 8, 'discount', 10000, '₱100 off');
insert into public.members (id, tenant_id, email, name, member_code) values
  ('ee000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'ana@example.com', 'Ana Reyes', 'KJ-4101'),
  ('ee000000-0000-0000-0000-000000000002', 'aaaaaaaa-1111-0000-0000-000000000000', 'ben@example.com', 'Ben Cruz', 'KJ-4102'),
  ('ee000000-0000-0000-0000-000000000003', 'aaaaaaaa-1111-0000-0000-000000000000', 'cara@example.com', 'Cara Lim', 'KJ-4103'),
  ('ee000000-0000-0000-0000-000000000009', 'bbbbbbbb-2222-0000-0000-000000000000', 'dan@example.com', 'Dan Perez', 'TA-4104');
insert into public.categories (id, tenant_id, name, icon) values
  ('ca000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'Coffee', '{"kind":"emoji","char":"☕"}');
insert into public.items (id, tenant_id, category_id, name, base_price) values
  ('16000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'ca000000-0000-0000-0000-000000000001', 'Barako', 9000);
insert into public.item_variants (id, tenant_id, item_id, combo_key) values
  ('1a000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', '16000000-0000-0000-0000-000000000001', '');
insert into public.orders (id, tenant_id, business_date, order_no, token, pickup_code, type, payment_method, status, customer_name, due_at, start_by, subtotal, total) values
  ('0de50000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', '2027-01-07', 1, 'tok-aaaa-0000-0001', 'K7QX', 'pickup', 'cash', 'completed', 'Ana Reyes', now(), now(), 50000, 50000),
  ('0de50000-0000-0000-0000-000000000002', 'aaaaaaaa-1111-0000-0000-000000000000', '2027-01-07', 2, 'tok-aaaa-0000-0002', 'K7QY', 'pickup', 'cash', 'completed', 'Ana Reyes', now(), now(), 50000, 50000);
insert into public.stamp_entries (tenant_id, member_id, kind, delta, reason_category) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'ee000000-0000-0000-0000-000000000001', 'given', 7, 'goodwill'),
  ('aaaaaaaa-1111-0000-0000-000000000000', 'ee000000-0000-0000-0000-000000000002', 'given', 1, 'goodwill'),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'ee000000-0000-0000-0000-000000000009', 'given', 5, 'goodwill');

create function pg_temp.ana() returns uuid language sql as $$ select 'ee000000-0000-0000-0000-000000000001'::uuid $$;
create function pg_temp.shop() returns uuid language sql as $$ select 'aaaaaaaa-1111-0000-0000-000000000000'::uuid $$;
create function pg_temp.o(p integer) returns uuid language sql as $$ select ('0de50000-0000-0000-0000-00000000000' || p)::uuid $$;
create function pg_temp.has(p integer) returns integer language sql as $$
  select coalesce(sum(delta), 0)::integer from public.stamp_entries where member_id = ('ee000000-0000-0000-0000-00000000000' || p)::uuid $$;
create function pg_temp.prize(p_points integer, p_amount integer default 5000) returns void language sql as $$
  insert into public.point_prizes (tenant_id, points, kind, amount, title) values (pg_temp.shop(), p_points, 'discount', p_amount, '₱50 off') $$;

set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);

-- ---- Changing over -----------------------------------------------------------------------------
select is((select unit from public.stamp_cards), 'stamp', 'a card counts stamps until the owner changes it');
select throws_ok($$ update public.stamp_cards set unit = 'point' $$, '23514', null, 'points need a rate');
select is(private.convert_loyalty('point', 50, 10), 2, 'two members have stamps to change');
select is(pg_temp.has(1), 70, '7 stamps become 70 points');
select is(pg_temp.has(2), 10, '1 stamp becomes 10');
select is(pg_temp.has(3), 0, 'nothing stays nothing');
select results_eq($$ select unit, pesos_per_point, points_per_stamp, stamps_needed, reward_title from public.stamp_cards $$,
  $$ values ('point', 50, 10, 10, '₱50 off') $$, 'the stamp card itself is kept');
select is(private.convert_loyalty('point', 20, 5), 0, 'changing over twice');
select is(pg_temp.has(1), 70, 'changes nothing');
select is((select pesos_per_point from public.stamp_cards), 50, 'not the rate either');

-- ---- Points come and go ------------------------------------------------------------------------
select lives_ok($$ insert into public.stamp_entries (tenant_id, member_id, kind, delta, unit, order_id) values (pg_temp.shop(), pg_temp.ana(), 'earned', 1200, 'point', pg_temp.o(1)) $$, 'a big order earns many points');
select throws_ok($$ insert into public.stamp_entries (tenant_id, member_id, kind, delta, unit, order_id) values (pg_temp.shop(), pg_temp.ana(), 'earned', 1200, 'point', pg_temp.o(1)) $$, '23505', null, 'an order earns once');
select throws_ok($$ insert into public.stamp_entries (tenant_id, member_id, kind, delta, reason_category) values (pg_temp.shop(), pg_temp.ana(), 'given', 51, 'goodwill') $$, '23514', null, 'stamps keep their limit');
select lives_ok($$ insert into public.stamp_entries (tenant_id, member_id, kind, delta, unit, order_id) values (pg_temp.shop(), pg_temp.ana(), 'reversed', -200, 'point', pg_temp.o(1)) $$, 'points go back');
select lives_ok($$ insert into public.stamp_entries (tenant_id, member_id, kind, delta, unit, order_id) values (pg_temp.shop(), pg_temp.ana(), 'reversed', -7, 'point', pg_temp.o(1)) $$, 'in parts');
select is(pg_temp.has(1), 1063, 'and the balance is still the sum');
select lives_ok($$ insert into public.stamp_entries (tenant_id, member_id, kind, delta, order_id) values (pg_temp.shop(), pg_temp.ana(), 'reversed', -1, pg_temp.o(2)) $$, 'a stamp goes back');
select throws_ok($$ insert into public.stamp_entries (tenant_id, member_id, kind, delta, order_id) values (pg_temp.shop(), pg_temp.ana(), 'reversed', -1, pg_temp.o(2)) $$, '23505', null, 'once');

-- ---- Prizes ------------------------------------------------------------------------------------
select lives_ok($$ select pg_temp.prize(50) $$, 'a prize for 50 points');
select throws_ok($$ select pg_temp.prize(50) $$, '23505', null, 'two prizes never need the same number');
select throws_ok($$ select pg_temp.prize(0) $$, '23514', null, 'a prize needs points');
select throws_ok($$ select pg_temp.prize(60, null) $$, '23514', null, 'pesos off needs an amount');
select throws_ok($$ insert into public.point_prizes (tenant_id, points, kind, title) values (pg_temp.shop(), 80, 'free_item', 'Free Barako') $$, '23514', null, 'a free item needs its item');
select lives_ok($$ insert into public.point_prizes (tenant_id, points, kind, item_id, variant_id, title) values (pg_temp.shop(), 80, 'free_item', '16000000-0000-0000-0000-000000000001', '1a000000-0000-0000-0000-000000000001', 'Free Barako') $$, 'a free coffee');
select throws_ok($$ delete from public.items where id = '16000000-0000-0000-0000-000000000001' $$, '23503', null, 'a prize item stays on the menu');
select throws_ok($$ update public.point_prizes set off_at = now() where kind = 'free_item' $$, '23514', null, 'taking a prize off frees its item');
select lives_ok($$ update public.point_prizes set off_at = now(), item_id = null, variant_id = null where kind = 'free_item' $$, 'like this');
select lives_ok($$ select pg_temp.prize(80) $$, 'and its number can be used again');
select lives_ok($$ update public.orders set prize_id = (select id from public.point_prizes where points = 50) where id = pg_temp.o(1) $$, 'an order remembers its prize');
select throws_ok($$ delete from public.point_prizes $$, '42501', null, 'the API never deletes a prize');

-- ---- Back to stamps ----------------------------------------------------------------------------
select is(private.convert_loyalty('stamp', null, null), 2, 'going back');
select is(pg_temp.has(1), 107, '1,062 points are 107 stamps, rounded up');
select is(pg_temp.has(2), 1, 'and 10 points are the 1 stamp again');
select results_eq($$ select unit, pesos_per_point from public.stamp_cards $$, $$ values ('stamp', 50) $$, 'the rate is kept for next time');

-- ---- Another shop ------------------------------------------------------------------------------
select set_config('app.tenant_id', 'bbbbbbbb-2222-0000-0000-000000000000', true);
select is(pg_temp.has(9), 5, 'the other shop never changed');
select is((select count(*) from public.point_prizes), 0::bigint, 'and sees no prizes of this one');
select throws_ok($$ select pg_temp.prize(30) $$, '42501', null, 'nor writes one there');
select set_config('app.tenant_id', '', true);
select is((select count(*) from public.point_prizes), 0::bigint, 'no shop, no prizes');
select * from finish();
rollback;
