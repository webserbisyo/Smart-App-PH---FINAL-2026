-- Downpayment in Settings and on orders (T195).
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(10);

insert into public.tenants (id, slug, name, kind, stage, price_monthly) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kanto-smash', 'Kanto Smash', 'food', 'setting_up', 39900),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'setting_up', 39900);
insert into public.shop_settings (tenant_id) values
  ('aaaaaaaa-1111-0000-0000-000000000000'),
  ('bbbbbbbb-2222-0000-0000-000000000000');
insert into public.orders (id, tenant_id, business_date, order_no, token, pickup_code, type, payment_method, customer_name, due_at, start_by, subtotal, total) values
  ('aaaaaaaa-0d00-0000-0000-000000000000', 'aaaaaaaa-1111-0000-0000-000000000000', '2026-12-24', 1, 'tok-aaaa-0000-0001', 'K7QX', 'pickup', 'gcash', 'Maya Santos', '2026-12-26 12:30+08', '2026-12-26 11:30+08', 269700, 269700);

select ok(
  (select downpayment_kind is null and downpayment_value is null from public.shop_settings where tenant_id = 'aaaaaaaa-1111-0000-0000-000000000000'),
  'a shop starts with no downpayment: full payment'
);
select ok(
  (select downpayment is null and balance_method is null from public.orders where id = 'aaaaaaaa-0d00-0000-0000-000000000000'),
  'an order starts with nothing to pay ahead'
);

set local role postgres;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);
set local role app_api;

select lives_ok(
  $$ update public.shop_settings set downpayment_kind = 'percent', downpayment_value = 50 $$,
  'the shop asks for half ahead'
);
select lives_ok(
  $$ update public.shop_settings set downpayment_kind = 'amount', downpayment_value = 100000 $$,
  'or for a set amount'
);
select throws_ok(
  $$ update public.shop_settings set downpayment_kind = 'percent', downpayment_value = 100 $$,
  '23514', NULL, 'a percent stays between 5 and 95'
);
select throws_ok(
  $$ update public.shop_settings set downpayment_kind = 'percent', downpayment_value = null $$,
  '23514', NULL, 'a kind needs its value'
);
select lives_ok(
  $$ update public.orders set downpayment = 134900, paid_amount = 134900, balance_method = 'cash' $$,
  'an order keeps its downpayment and how the rest was paid'
);
select throws_ok(
  $$ update public.orders set downpayment = 0 $$,
  '23514', NULL, 'a downpayment is above zero or not there'
);
select throws_ok(
  $$ update public.orders set balance_method = 'card' $$,
  '23514', NULL, 'the rest is paid one of our ways only'
);

set local role postgres;
select is(
  (select count(*)::integer from public.shop_settings where tenant_id = 'bbbbbbbb-2222-0000-0000-000000000000' and downpayment_kind is null),
  1,
  'another shop is not touched'
);

select * from finish();
rollback;
