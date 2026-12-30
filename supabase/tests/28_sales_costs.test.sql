-- The Sales page (T233): an item's cost and the week's goal are optional, never below nothing, and another shop never
-- reads or changes them.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(14);

insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kanto-smash', 'Kanto Smash', 'food', 'live', 99900, now(), now()),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'live', 99900, now(), now());
insert into public.shop_settings (tenant_id) values
  ('aaaaaaaa-1111-0000-0000-000000000000'), ('bbbbbbbb-2222-0000-0000-000000000000');
insert into public.categories (id, tenant_id, name, icon) values
  ('ca000000-0000-0000-0000-00000000000a', 'aaaaaaaa-1111-0000-0000-000000000000', 'Burgers', '{"set":"streamline","name":"burger"}'),
  ('ca000000-0000-0000-0000-00000000000b', 'bbbbbbbb-2222-0000-0000-000000000000', 'Shirts', '{"set":"streamline","name":"shirt"}');
insert into public.items (id, tenant_id, category_id, name, base_price) values
  ('17e00000-0000-0000-0000-00000000000a', 'aaaaaaaa-1111-0000-0000-000000000000', 'ca000000-0000-0000-0000-00000000000a', 'Classic Smash', 14900),
  ('17e00000-0000-0000-0000-00000000000b', 'bbbbbbbb-2222-0000-0000-000000000000', 'ca000000-0000-0000-0000-00000000000b', 'Basic Tee', 59900);
insert into public.item_variants (id, tenant_id, item_id, combo_key) values
  ('5a000000-0000-0000-0000-00000000000a', 'aaaaaaaa-1111-0000-0000-000000000000', '17e00000-0000-0000-0000-00000000000a', ''),
  ('5a000000-0000-0000-0000-00000000000b', 'bbbbbbbb-2222-0000-0000-000000000000', '17e00000-0000-0000-0000-00000000000b', '');
insert into public.orders (id, tenant_id, business_date, order_no, token, pickup_code, type, payment_method, payment_status,
  status, customer_name, due_at, start_by, subtotal, discount, total) values
  ('0de50000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', '2027-01-04', 1, 'tok-aaaa-0000-0001', 'K7QX', 'walk_in', 'cash', 'unpaid', 'placed', 'Maya Santos', now(), now(), 14900, 0, 14900);

set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);

create function pg_temp.line(p_cost text) returns text language sql as $$
  select format('insert into public.order_lines (tenant_id, order_id, item_id, variant_id, name, qty, unit_price, line_total, unit_cost) values (%L, %L, %L, %L, %L, 1, 14900, 14900, %s)',
    'aaaaaaaa-1111-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000001', '17e00000-0000-0000-0000-00000000000a',
    '5a000000-0000-0000-0000-00000000000a', 'Classic Smash', p_cost)
$$;

select is((select cost from public.item_variants), null, 'nobody typed a cost yet: empty, not free');
select lives_ok($$ update public.item_variants set cost = 6200 $$, 'a cost is typed');
select lives_ok($$ update public.item_variants set cost = 0 $$, 'free is a real cost');
select throws_ok($$ update public.item_variants set cost = -1 $$, '23514', null, 'never below nothing');
select lives_ok($$ update public.item_variants set cost = null $$, 'a cost can be cleared');

select lives_ok(pg_temp.line('null'), 'a sale without a typed cost');
select lives_ok(pg_temp.line('6200'), 'a sale keeps the cost of its moment');
select throws_ok(pg_temp.line('-1'), '23514', null, 'never below nothing on a sale');

select is((select week_goal from public.shop_settings), null, 'no goal until the owner sets one');
select lives_ok($$ update public.shop_settings set week_goal = 5000000 $$, 'a goal');
select throws_ok($$ update public.shop_settings set week_goal = 0 $$, '23514', null, 'a goal of nothing is no goal');

update public.item_variants set cost = 6200;
select set_config('app.tenant_id', 'bbbbbbbb-2222-0000-0000-000000000000', true);
select is((select count(*)::int from public.item_variants where cost is not null), 0, 'another shop reads no cost of ours');
update public.item_variants set cost = 100;
update public.shop_settings set week_goal = 700000;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);
select is((select cost from public.item_variants), 6200, 'and changes none');
select is((select week_goal from public.shop_settings), 5000000, 'nor our goal');

select * from finish();
rollback;
