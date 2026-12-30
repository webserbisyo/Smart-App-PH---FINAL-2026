-- Stock counts (T235): an order takes its items once and gives them back once, a count keeps what open orders hold, a
-- size that ran out is told, and another shop sees nothing.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(54);

insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kanto-smash', 'Kanto Smash', 'food', 'live', 99900, now(), now()),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'live', 99900, now(), now());
insert into public.staff (id, tenant_id, role, name, avatar) values
  ('5e000000-0000-0000-0000-00000000000a', 'aaaaaaaa-1111-0000-0000-000000000000', 'manager', 'Grace Lim', '{"kind":"face"}'),
  ('5e000000-0000-0000-0000-00000000000b', 'bbbbbbbb-2222-0000-0000-000000000000', 'manager', 'Dan Perez', '{"kind":"face"}');
insert into public.categories (id, tenant_id, name, icon) values
  ('ca000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'Drinks', '{"kind":"emoji","char":"🥤"}'),
  ('ca000000-0000-0000-0000-000000000002', 'bbbbbbbb-2222-0000-0000-000000000000', 'Shirts', '{"kind":"emoji","char":"👕"}');
insert into public.items (id, tenant_id, category_id, name, base_price) values
  ('16000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'ca000000-0000-0000-0000-000000000001', 'Soda in Can', 5000),
  ('16000000-0000-0000-0000-000000000002', 'bbbbbbbb-2222-0000-0000-000000000000', 'ca000000-0000-0000-0000-000000000002', 'Linen Shirt', 59900);
insert into public.item_variants (id, tenant_id, item_id, combo_key) values
  ('1a000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', '16000000-0000-0000-0000-000000000001', ''),
  ('1a000000-0000-0000-0000-000000000003', 'aaaaaaaa-1111-0000-0000-000000000000', '16000000-0000-0000-0000-000000000001', 'big'),
  ('1a000000-0000-0000-0000-000000000002', 'bbbbbbbb-2222-0000-0000-000000000000', '16000000-0000-0000-0000-000000000002', '');

-- Short names for the calls below.
create function pg_temp.v(p integer) returns uuid language sql as $$ select ('1a000000-0000-0000-0000-00000000000' || p)::uuid $$;
create function pg_temp.o(p integer) returns uuid language sql as $$ select ('0de50000-0000-0000-0000-00000000000' || p)::uuid $$;
create function pg_temp.place(p_order integer, p_qty integer, p_status text default 'placed') returns void language sql as $$
  insert into public.orders (id, tenant_id, business_date, order_no, token, pickup_code, type, payment_method, status, customer_name, due_at, start_by, subtotal, total)
  values (pg_temp.o(p_order), 'aaaaaaaa-1111-0000-0000-000000000000', '2027-01-06', p_order, 'tok-aaaa-0000-000' || p_order, 'K7QX', 'pickup', 'cash', p_status, 'Maya Santos', now(), now(), 5000 * p_qty, 5000 * p_qty);
  insert into public.order_lines (tenant_id, order_id, item_id, variant_id, name, qty, unit_price, line_total)
  values ('aaaaaaaa-1111-0000-0000-000000000000', pg_temp.o(p_order), '16000000-0000-0000-0000-000000000001', pg_temp.v(1), 'Soda in Can', p_qty, 5000, 5000 * p_qty)
$$;
create function pg_temp.left_of(p integer) returns integer language sql as $$ select available from public.stock_units where variant_id = pg_temp.v(p) $$;
create function pg_temp.taken(p_order integer) returns integer language sql as $$
  select -coalesce(sum(delta), 0)::integer from public.stock_moves where order_id = pg_temp.o(p_order) $$;
create function pg_temp.counted(p_shelf integer, p_seen integer) returns integer language sql as $$
  select private.count_stock(pg_temp.v(1), p_shelf, p_seen, 'staff', '5e000000-0000-0000-0000-00000000000a', clock_timestamp()) $$;
create function pg_temp.settled(p_order integer, p_pro boolean default true, p_gone text default 'none') returns bigint language sql as $$
  select count(*) from private.settle_stock(pg_temp.o(p_order), p_pro, p_gone) $$;

set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);

-- ---- Nothing is counted yet -------------------------------------------------------------------
select pg_temp.place(1, 2);
select is(pg_temp.settled(1), 0::bigint, 'a size nobody counts is never short');
select is((select count(*) from public.stock_moves), 0::bigint, 'and nothing is written down');
select is(private.add_stock(pg_temp.v(1), 5, 'staff', '5e000000-0000-0000-0000-00000000000a'), null, 'stock is added only to what is counted');

-- ---- The first count ---------------------------------------------------------------------------
select is(pg_temp.counted(20, null), 18, '20 on the shelf, 2 of them promised to an open order');
select is(pg_temp.taken(1), 2, 'the open order holds its 2 from now on');
select is((select counting from public.stock_units where variant_id = pg_temp.v(1)), true, 'it is counted now');
select is(pg_temp.settled(1), 0::bigint, 'settling the same order again');
select is(pg_temp.left_of(1), 18, 'changes nothing');

-- ---- Orders ------------------------------------------------------------------------------------
select pg_temp.place(2, 5);
select is(pg_temp.settled(2), 0::bigint, 'five more');
select is(pg_temp.left_of(1), 13, 'come off');
update public.order_lines set qty = 3, line_total = 3 * unit_price where order_id = pg_temp.o(2);
select pg_temp.settled(2);
select is(pg_temp.left_of(1), 15, 'an order made smaller gives 2 back');
update public.order_lines set qty = 6, line_total = 6 * unit_price where order_id = pg_temp.o(2);
select pg_temp.settled(2);
select is(pg_temp.left_of(1), 12, 'and a bigger one takes 3 more');
update public.orders set status = 'cancelled', cancel_reason = 'other' where id = pg_temp.o(2);
select pg_temp.settled(2);
select is(pg_temp.left_of(1), 18, 'a cancelled order gives everything back');
select pg_temp.settled(2);
select is(pg_temp.left_of(1), 18, 'once');
select is(pg_temp.taken(2), 0, 'and holds nothing any more');

-- ---- What was made already does not go back ----------------------------------------------------
select pg_temp.place(3, 4);
select pg_temp.settled(3);
update public.order_lines set made_at = now() where order_id = pg_temp.o(3);
update public.orders set status = 'cancelled', cancel_reason = 'other' where id = pg_temp.o(3);
select pg_temp.settled(3, true, 'made');
select is(pg_temp.left_of(1), 14, 'the 4 that were made are gone');
select is(pg_temp.taken(3), 4, 'and the order keeps them on its name');
select pg_temp.place(4, 1);
select pg_temp.settled(4);
update public.orders set status = 'expired' where id = pg_temp.o(4);
select pg_temp.settled(4, true, 'made');
select is(pg_temp.left_of(1), 14, 'what was not made yet does go back');
select throws_ok($$ select private.settle_stock(pg_temp.o(4), true, 'some') $$, '22023', null, 'only the ways we know');
select throws_ok($$ select private.settle_stock(pg_temp.o(9), true) $$, 'P0002', null, 'an order that is not there');

-- ---- Running out -------------------------------------------------------------------------------
select pg_temp.place(5, 14);
select is(pg_temp.settled(5), 0::bigint, 'the last ones can all be sold');
select is(pg_temp.left_of(1), 0, 'none left');
select pg_temp.place(6, 2);
select results_eq(
  $$ select variant_id, available from private.settle_stock(pg_temp.o(6), true) $$,
  $$ values (pg_temp.v(1), -2) $$, 'an order that takes more is told which size, and by how many');
update public.order_lines set qty = 1, line_total = 1 * unit_price where order_id = pg_temp.o(6);
select is(pg_temp.settled(6), 0::bigint, 'taking less of it is never refused, even below zero');

-- ---- Counting again ----------------------------------------------------------------------------
-- Open now: order 1 (2), 5 (14) and 6 (1), nothing made, so the shelf holds 17 more than what is left: 16.
select is(private.stock_held(pg_temp.v(1)), 17, 'open orders still take 17 from the shelf');
select is(pg_temp.counted(30, 99), null, 'somebody sold one while you counted: look again');
select is(pg_temp.left_of(1), -1, 'and nothing was saved');
select is(pg_temp.counted(30, 16), 13, 'the shelf less what is promised');
select is((select delta from public.stock_moves where kind = 'counted' order by at desc limit 1), 14, 'and by how much it was off');
update public.orders set status = 'ready' where id = pg_temp.o(5);
select is(private.stock_held(pg_temp.v(1)), 3, 'an order that is ready took its items off the shelf');
select is(pg_temp.counted(16, 16), 13, 'the same count changes nothing');

-- ---- New stock ---------------------------------------------------------------------------------
select is(private.add_stock(pg_temp.v(1), 10, 'support', null), 23, 'ten came in');
select pg_temp.place(7, 30, 'completed');
select pg_temp.settled(7);
select is(pg_temp.left_of(1), -7, 'sold anyway, further than there was');
select is(private.add_stock(pg_temp.v(1), 10, 'staff', '5e000000-0000-0000-0000-00000000000a'), 7, 'ten came to a shelf that was empty, 3 of them promised');
select is((select delta from public.stock_moves where kind = 'corrected'), 4, 'the shelf was put at empty first');
select throws_ok($$ select private.add_stock(pg_temp.v(1), 0, 'support', null) $$, '22023', null, 'never nothing');
select throws_ok($$ select private.count_stock(pg_temp.v(1), -1, 10, 'support', null, now()) $$, '22023', null, 'never less than nothing');

-- ---- Not counted for a while -------------------------------------------------------------------
select private.stop_stock(array[pg_temp.v(1)]);
select pg_temp.place(8, 3);
select pg_temp.settled(8);
select is(pg_temp.left_of(1), 7, 'an order takes nothing while nobody counts');
select is(pg_temp.counted(12, null), 6, 'counted again: 12 less the 6 that open orders hold');
select is(pg_temp.taken(8), 3, 'and that order holds its 3 again');
update public.orders set status = 'cancelled', cancel_reason = 'other' where id = pg_temp.o(8);
select pg_temp.settled(8);
select is(pg_temp.left_of(1), 9, 'so cancelling it gives them back');
select pg_temp.place(9, 2, 'completed');
select private.settle_stock(pg_temp.o(9), true, 'none', now() - interval '1 hour');
select is(pg_temp.left_of(1), 9, 'sold without internet before the last count: that count saw the shelf without it');
select private.settle_stock(pg_temp.o(9), true, 'none', clock_timestamp());
select is(pg_temp.left_of(1), 7, 'sold after it: these come off now');
select is(pg_temp.settled(1, false), 0::bigint, 'back to Starter');
select is((select counting from public.stock_units where variant_id = pg_temp.v(1)), false, 'what it sells is not counted any more');

-- ---- The rows themselves -----------------------------------------------------------------------
select throws_ok($$ insert into public.stock_moves (tenant_id, variant_id, kind, delta, available_after, by)
  values ('aaaaaaaa-1111-0000-0000-000000000000', pg_temp.v(1), 'sold', -1, 1, 'support') $$, '23514', null, 'a sale has its order');
select throws_ok($$ insert into public.stock_moves (tenant_id, variant_id, kind, delta, available_after)
  values ('aaaaaaaa-1111-0000-0000-000000000000', pg_temp.v(1), 'received', 1, 1) $$, '23514', null, 'somebody took the delivery');
select throws_ok($$ update public.stock_moves set delta = 1 $$, '42501', null, 'a move is never edited');
select throws_ok($$ delete from public.stock_moves $$, '42501', null, 'or deleted');
select throws_ok($$ delete from public.stock_units $$, '42501', null, 'and a size keeps its history');

-- ---- The wall ----------------------------------------------------------------------------------
select throws_ok($$ select private.count_stock(pg_temp.v(2), 5, null, 'support', null, now()) $$, '23503', null, 'a size of another shop');
select set_config('app.tenant_id', 'bbbbbbbb-2222-0000-0000-000000000000', true);
select is((select count(*) from public.stock_units) + (select count(*) from public.stock_moves), 0::bigint, 'another shop sees none of it');
select is(private.add_stock(pg_temp.v(1), 5, 'support', null), null, 'and adds nothing to it');

reset role;
set local role app_admin;
select is((select count(*) from private.stock_differences()), 0::bigint, 'every number is the sum of its moves');
reset role;
select * from finish();
rollback;
