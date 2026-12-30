-- Vouchers (T241): one code at a time, a gift that is whole, one use for an order, history that stays, and another shop sees
-- nothing.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(24);

insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kape-juan', 'Kapé Juan', 'food', 'live', 99900, now(), now()),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'live', 99900, now(), now());
insert into public.categories (id, tenant_id, name, icon) values
  ('ca000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'Coffee', '{"kind":"emoji","char":"☕"}');
insert into public.items (id, tenant_id, category_id, name, base_price) values
  ('16000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'ca000000-0000-0000-0000-000000000001', 'Barako', 9000);
insert into public.item_variants (id, tenant_id, item_id, combo_key) values
  ('1a000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', '16000000-0000-0000-0000-000000000001', '');
insert into public.orders (id, tenant_id, business_date, order_no, token, pickup_code, type, payment_method, status, customer_name, due_at, start_by, subtotal, discount, total) values
  ('0de50000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', '2027-01-09', 1, 'tok-aaaa-0000-0001', 'K7QX', 'pickup', 'cash', 'completed', 'Ana Reyes', now(), now(), 50000, 5000, 45000),
  ('0de50000-0000-0000-0000-000000000009', 'bbbbbbbb-2222-0000-0000-000000000000', '2027-01-09', 1, 'tok-bbbb-0000-0001', 'K7QY', 'pickup', 'cash', 'completed', 'Dan Perez', now(), now(), 50000, 0, 50000);
insert into public.vouchers (id, tenant_id, code, kind, amount, title) values
  ('50000000-0000-0000-0000-000000000009', 'bbbbbbbb-2222-0000-0000-000000000000', 'TALA50', 'pesos', 5000, '₱50 off');

create function pg_temp.shop() returns uuid language sql as $$ select 'aaaaaaaa-1111-0000-0000-000000000000'::uuid $$;
create function pg_temp.add(p_code text, p_kind text, p_amount integer default null, p_percent integer default null, p_most integer default null, p_item uuid default null, p_variant uuid default null) returns void language sql as $$
  insert into public.vouchers (tenant_id, code, kind, amount, percent, most, item_id, variant_id, title)
  values (pg_temp.shop(), p_code, p_kind, p_amount, p_percent, p_most, p_item, p_variant, 'A gift') $$;

set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);

-- ---- What a voucher is -------------------------------------------------------------------------
select lives_ok($$ select pg_temp.add('KANTO50', 'pesos', 5000) $$, 'pesos off');
select throws_ok($$ select pg_temp.add('KANTO50', 'delivery') $$, '23505', null, 'one code at a time');
select throws_ok($$ select pg_temp.add('kanto', 'delivery') $$, '23514', null, 'a code is capitals and numbers');
select throws_ok($$ select pg_temp.add('K5', 'delivery') $$, '23514', null, 'and not too short');
select throws_ok($$ select pg_temp.add('NONE', 'pesos') $$, '23514', null, 'pesos off needs an amount');
select throws_ok($$ select pg_temp.add('TEN', 'percent', null, 10) $$, '23514', null, 'a percent needs its most');
select throws_ok($$ select pg_temp.add('TEN', 'percent', null, 101, 5000) $$, '23514', null, 'never over 100 percent');
select throws_ok($$ select pg_temp.add('TEN', 'percent', 5000, 10, 5000) $$, '23514', null, 'one gift, not two');
select lives_ok($$ select pg_temp.add('TEN', 'percent', null, 10, 5000) $$, 'a percent with its most');
select throws_ok($$ select pg_temp.add('LIBRE', 'item') $$, '23514', null, 'a free item says which');
select lives_ok($$ select pg_temp.add('LIBRE', 'item', null, null, null, '16000000-0000-0000-0000-000000000001', '1a000000-0000-0000-0000-000000000001') $$, 'a free item with its size');
select throws_ok($$ delete from public.items where id = '16000000-0000-0000-0000-000000000001' $$, '23503', null, 'its item stays on the menu');
select lives_ok($$ update public.vouchers set removed_at = now(), item_id = null, variant_id = null where code = 'LIBRE' $$, 'removed, it lets the item go');
select lives_ok($$ select pg_temp.add('LIBRE', 'delivery') $$, 'and its code is free again');

-- ---- Using one ---------------------------------------------------------------------------------
create function pg_temp.use_it(p_order uuid, p_code text) returns void language sql as $$
  insert into public.voucher_uses (order_id, tenant_id, voucher_id, amount)
  select p_order, pg_temp.shop(), id, 5000 from public.vouchers where code = p_code and removed_at is null $$;
select lives_ok($$ select pg_temp.use_it('0de50000-0000-0000-0000-000000000001', 'KANTO50') $$, 'an order uses one');
select throws_ok($$ select pg_temp.use_it('0de50000-0000-0000-0000-000000000001', 'TEN') $$, '23505', null, 'never two');
select throws_ok($$ select pg_temp.use_it('0de50000-0000-0000-0000-000000000009', 'TEN') $$, '23503', null, 'nor an order of another shop');
select throws_ok($$ insert into public.voucher_uses (order_id, tenant_id, voucher_id, amount) values ('0de50000-0000-0000-0000-000000000001', pg_temp.shop(), '50000000-0000-0000-0000-000000000009', 0) $$, null, null, 'nor their voucher');
select throws_ok($$ update public.voucher_uses set voucher_id = null $$, '42501', null, 'which voucher it was never changes');
select throws_ok($$ delete from public.voucher_uses $$, '42501', null, 'a use stays');
select throws_ok($$ delete from public.vouchers $$, '42501', null, 'and so does a voucher');

-- ---- Another shop ------------------------------------------------------------------------------
select is((select count(*)::integer from public.vouchers where code = 'TALA50'), 0, 'their vouchers are theirs');
select set_config('app.tenant_id', 'bbbbbbbb-2222-0000-0000-000000000000', true);
select is((select count(*)::integer from public.voucher_uses), 0, 'and they see no use of ours');
select throws_ok($$ select pg_temp.add('MINE', 'delivery') $$, '42501', null, 'nor can they add one to our shop');

select * from finish();
rollback;
