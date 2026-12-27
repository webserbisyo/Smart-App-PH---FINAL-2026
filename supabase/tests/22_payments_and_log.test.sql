-- Payments and the activity log (T226): every peso has a row that nobody can change, the copy on the order always
-- equals its rows, and old orders are copied right whatever happened to them.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(43);

insert into auth.users (id, email) values
  ('11111111-0000-0000-0000-000000000001', 'kanto@test.local'),
  ('22222222-0000-0000-0000-000000000002', 'tala@test.local');
insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kanto-smash', 'Kanto Smash', 'food', 'live', 39900, now(), now()),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'live', 39900, now(), now());
insert into public.tenant_members (tenant_id, user_id, role) values
  ('aaaaaaaa-1111-0000-0000-000000000000', '11111111-0000-0000-0000-000000000001', 'owner'),
  ('bbbbbbbb-2222-0000-0000-000000000000', '22222222-0000-0000-0000-000000000002', 'owner');
insert into public.payment_accounts (id, tenant_id, method, account_name, account_number, sort) values
  ('acc00000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'gcash', 'Kanto', '0917 000 0001', 0);
insert into public.categories (id, tenant_id, name, icon, sort) values
  ('ca000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'Burgers', '{"kind":"emoji","char":"🍔"}', 0);
insert into public.items (id, tenant_id, category_id, name, base_price, sort) values
  ('16000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'ca000000-0000-0000-0000-000000000001', 'Kanto Burger', 18900, 0);

-- Old orders, as the app left them before this table. Number, what happened:
create function pg_temp.old_order(p_no integer, p_set text) returns uuid language plpgsql as $$
declare v uuid := ('0de50000-0000-0000-0000-' || lpad(p_no::text, 12, '0'))::uuid;
begin
  insert into public.orders (id, tenant_id, business_date, order_no, token, pickup_code, type, payment_method,
    customer_name, placed_at, due_at, start_by, last_step_at, subtotal, total)
  values (v, 'aaaaaaaa-1111-0000-0000-000000000000', '2026-12-20', p_no, 'token-of-old-order-' || lpad(p_no::text, 3, '0'),
    'AB2' || p_no % 8 + 2, 'pickup', 'cash', 'Ana', '2026-12-20 09:00+08', '2026-12-20 10:00+08',
    '2026-12-20 09:40+08', '2026-12-20 09:00+08', 50000, 50000);
  if p_set <> '' then execute format('update public.orders set %s where id = %L', p_set, v); end if;
  return v;
end $$;

select pg_temp.old_order(1, '');                                            -- not paid
select pg_temp.old_order(2, $$ payment_status = 'paid', paid_amount = 50000, status = 'completed',
  last_step_at = '2026-12-20 10:05+08' $$);                                 -- cash at pickup
select pg_temp.old_order(3, $$ payment_method = 'gcash', payment_status = 'paid', paid_amount = 50000,
  payment_account_id = 'acc00000-0000-0000-0000-000000000001' $$);          -- GCash with an approved photo
insert into public.payment_proofs (id, tenant_id, order_id, reference_no, status, decided_at) values
  ('9400f000-0000-0000-0000-000000000003', 'aaaaaaaa-1111-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000003', '7001', 'approved', '2026-12-20 09:15+08');
select pg_temp.old_order(4, $$ payment_method = 'gcash', payment_status = 'paid', paid_amount = 50000,
  downpayment = 20000, balance_method = 'cash', status = 'completed', last_step_at = '2026-12-20 10:05+08' $$); -- downpayment, rest in cash
select pg_temp.old_order(5, $$ payment_method = 'gcash', payment_status = 'unpaid', paid_amount = 20000,
  downpayment = 20000 $$);                                                  -- downpayment only
select pg_temp.old_order(6, $$ payment_status = 'refunded', paid_amount = 50000, refund_amount = 50000,
  refund_reason = 'No stock', refunded_at = '2026-12-20 09:30+08', status = 'cancelled', cancel_reason = 'No stock' $$);
select pg_temp.old_order(7, $$ payment_method = 'gcash', payment_status = 'refunded', paid_amount = 50000,
  downpayment = 20000, balance_method = 'cash', refund_amount = 50000, refund_reason = 'Closed',
  refunded_at = '2026-12-20 09:30+08', status = 'cancelled', cancel_reason = 'Closed' $$);   -- both parts went back
select pg_temp.old_order(8, $$ payment_status = 'paid', paid_amount = 50000, subtotal = 30000, total = 30000 $$); -- change still owed
select pg_temp.old_order(9, $$ payment_status = 'refunded', paid_amount = 50000, subtotal = 30000, total = 30000,
  refund_amount = 30000, refund_reason = 'Late', refunded_at = '2026-12-20 09:30+08', status = 'cancelled',
  cancel_reason = 'Late' $$);                                               -- the old rule gave back only the new total
select pg_temp.old_order(10, $$ payment_status = 'paid', paid_amount = 0, subtotal = 0, total = 0 $$);     -- a free prize

select is((select count(*)::integer from private.order_payment_differences('-infinity')), 8, 'orders with money and no rows are found');
select is(private.copy_order_payments('-infinity'), 14, 'one row for each amount that came in or went back');
select is((select count(*)::integer from private.order_payment_differences('-infinity')), 0, 'and now every order matches, 0 differences');
select is(private.copy_order_payments('-infinity'), 0, 'copying again adds nothing');

create function pg_temp.rows_of(p_no integer) returns text language sql as $$
  select string_agg(kind || ' ' || method || ' ' || amount || coalesce(' ' || cause, ''), ', ' order by at, kind desc, amount)
  from public.order_payments where order_id = ('0de50000-0000-0000-0000-' || lpad(p_no::text, 12, '0'))::uuid
$$;
select is(pg_temp.rows_of(1), null, 'nothing paid, no row');
select is(pg_temp.rows_of(2), 'payment cash 50000', 'cash');
select is(pg_temp.rows_of(4), 'payment gcash 20000, payment cash 30000', 'a downpayment and the rest keep their own way to pay');
select is(pg_temp.rows_of(5), 'payment gcash 20000', 'a downpayment alone');
select is(pg_temp.rows_of(6), 'payment cash 50000, give_back cash 50000 cancelled', 'a cancelled order gave it back');
select is(pg_temp.rows_of(7), 'payment gcash 20000, payment cash 30000, give_back gcash 20000 cancelled, give_back cash 30000 cancelled', 'each part goes back the way it came');
select is(pg_temp.rows_of(8), 'payment cash 50000', 'change still owed is not given back yet');
select is(pg_temp.rows_of(9), 'payment cash 50000, give_back cash 30000 cancelled', 'an old cancel keeps what it said');
select is(pg_temp.rows_of(10), null, 'a free order has no money');
select results_eq(
  $$ select proof_id, account_id, at, by from public.order_payments where order_id = '0de50000-0000-0000-0000-000000000003' $$,
  $$ values ('9400f000-0000-0000-0000-000000000003'::uuid, 'acc00000-0000-0000-0000-000000000001'::uuid, '2026-12-20 09:15+08'::timestamptz, 'copied'::text) $$,
  'a GCash payment keeps its photo, its account and when it was approved'
);

-- Money an older version of the app took while the new one goes live is found and copied too.
update public.orders set paid_amount = 50000, payment_status = 'paid', balance_method = 'maya' where order_no = 5;
select is(private.copy_order_payments('-infinity'), 1, 'only the missing part is copied');
select is(pg_temp.rows_of(5), 'payment gcash 20000, payment maya 30000', 'with the way it was paid');

-- The people.
select is((select count(*)::integer from public.staff), 0, 'a shop made after the migration has no person yet');
set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);
select isnt(private.owner_staff_id(), null, 'the owner gets a row the first time it is needed');
select is(private.owner_staff_id(), (select id from public.staff), 'and keeps it');
select throws_ok($$ insert into public.staff (tenant_id) values ('aaaaaaaa-1111-0000-0000-000000000000') $$,
  '42501', NULL, 'the app does not add people here');
reset role;
select throws_ok($$ insert into public.staff (tenant_id) values ('aaaaaaaa-1111-0000-0000-000000000000') $$,
  '23505', NULL, 'one owner for each shop');

-- What a payment can say.
set local role app_api;
create function pg_temp.pay(p_cols text, p_vals text) returns text language sql as $$
  select format('insert into public.order_payments (tenant_id, order_id, by, staff_id, %s) select %L, %L, ''staff'', private.owner_staff_id(), %s',
    p_cols, 'aaaaaaaa-1111-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000001', p_vals)
$$;
select lives_ok(pg_temp.pay('kind, method, amount', $$ 'payment', 'cash', 20000 $$), 'money came in');
select throws_ok(pg_temp.pay('kind, method, amount', $$ 'payment', 'cash', 0 $$), '23514', NULL, 'an amount is above zero');
select throws_ok(pg_temp.pay('kind, method, amount', $$ 'give_back', 'cash', 100 $$), '23514', NULL, 'money going back says why');
select throws_ok(pg_temp.pay('kind, method, amount, cause', $$ 'payment', 'cash', 100, 'cancelled' $$), '23514', NULL, 'money coming in has no such reason');
select throws_ok(pg_temp.pay('kind, method, amount', $$ 'payment', 'points', 100 $$), '23514', NULL, 'only the ways to pay we know');
select throws_ok(pg_temp.pay('kind, method, amount, account_id', $$ 'payment', 'cash', 100, 'acc00000-0000-0000-0000-000000000001'::uuid $$),
  '23514', NULL, 'cash goes to no account');
select throws_ok(pg_temp.pay('kind, method, amount, proof_id', $$ 'payment', 'gcash', 100, '9400f000-0000-0000-0000-000000000003'::uuid $$),
  '23505', NULL, 'one photo pays once');
select throws_ok(
  $$ insert into public.order_payments (tenant_id, order_id, kind, method, amount, by) values ('aaaaaaaa-1111-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000001', 'payment', 'cash', 100, 'staff') $$,
  '23514', NULL, 'a person''s payment names the person');
select throws_ok(
  $$ insert into public.order_payments (tenant_id, order_id, kind, method, amount, by) values ('aaaaaaaa-1111-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000001', 'payment', 'cash', 100, 'copied') $$,
  '42501', NULL, 'a shop can not write a copied row');
select throws_ok($$ update public.order_payments set amount = 1 $$, '42501', NULL, 'nobody edits a payment');
select throws_ok($$ delete from public.order_payments $$, '42501', NULL, 'nobody deletes a payment');
select throws_ok($$ select private.copy_order_payments('-infinity') $$, '42501', NULL, 'the copy is ours to run');

-- The log.
select lives_ok($$ insert into public.shop_log (tenant_id, by, staff_id, action, item_id, subject, amount_before, amount_after)
  values ('aaaaaaaa-1111-0000-0000-000000000000', 'staff', private.owner_staff_id(), 'price_changed', '16000000-0000-0000-0000-000000000001', 'Kanto Burger', 18900, 19900) $$, 'a price before and after');
select throws_ok($$ insert into public.shop_log (tenant_id, by, action, subject) values ('aaaaaaaa-1111-0000-0000-000000000000', 'support', 'price_changed', 'Kanto Burger') $$,
  '23514', NULL, 'a price change has both prices');
select throws_ok($$ insert into public.shop_log (tenant_id, by, action, amount_before, amount_after) values ('aaaaaaaa-1111-0000-0000-000000000000', 'support', 'order_changed', 5, 6) $$,
  '23514', NULL, 'an order change names the order');
select throws_ok($$ update public.shop_log set subject = 'x' $$, '42501', NULL, 'nobody edits the log');
select throws_ok($$ delete from public.shop_log $$, '42501', NULL, 'nobody deletes from the log');

-- Another shop.
select set_config('app.tenant_id', 'bbbbbbbb-2222-0000-0000-000000000000', true);
select is((select count(*)::integer from public.order_payments) + (select count(*)::integer from public.shop_log), 0, 'another shop reads nothing');
select throws_ok(
  $$ insert into public.order_payments (tenant_id, order_id, kind, method, amount, by) values ('aaaaaaaa-1111-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000001', 'payment', 'cash', 100, 'support') $$,
  '42501', NULL, 'and writes nothing');
reset role;

-- A cancelled order gives back everything that was paid, also change that was still owed.
select lives_ok($$ update public.orders set payment_status = 'refunded', refund_amount = 50000, refund_reason = 'x', refunded_at = now() where order_no = 8 $$,
  'more than the new total, never more than was paid');
select throws_ok($$ update public.orders set refund_amount = 50001 where order_no = 8 $$, '23514', NULL, 'never more than was paid');

select lives_ok($$ delete from public.tenants where id = 'aaaaaaaa-1111-0000-0000-000000000000' $$, 'a whole shop can still be removed');

select * from finish();
rollback;
