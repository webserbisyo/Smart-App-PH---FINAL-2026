-- A yes for big money (T230): what came back of a finished order, one question with one answer by another person, a yes
-- that is used once for that very money, and money promised for later.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(48);

insert into auth.users (id, email) values
  ('11111111-0000-0000-0000-000000000001', 'kanto@test.local'),
  ('22222222-0000-0000-0000-000000000002', 'tala@test.local');
insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kanto-smash', 'Kanto Smash', 'food', 'live', 99900, now(), now()),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'live', 99900, now(), now());
insert into public.staff (id, tenant_id, role, name, avatar) values
  ('5e000000-0000-0000-0000-00000000000a', 'aaaaaaaa-1111-0000-0000-000000000000', 'cashier', 'Ana Cruz', '{"kind":"face"}'),
  ('5e000000-0000-0000-0000-00000000000c', 'aaaaaaaa-1111-0000-0000-000000000000', 'manager', 'Grace Lim', '{"kind":"face"}'),
  ('5e000000-0000-0000-0000-00000000000b', 'bbbbbbbb-2222-0000-0000-000000000000', 'manager', 'Dan Perez', '{"kind":"face"}');
insert into public.categories (id, tenant_id, name, icon) values
  ('ca000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'Burgers', '{"kind":"emoji","char":"🍔"}'),
  ('ca000000-0000-0000-0000-000000000002', 'bbbbbbbb-2222-0000-0000-000000000000', 'Shirts', '{"kind":"emoji","char":"👕"}');
insert into public.items (id, tenant_id, category_id, name, base_price) values
  ('16000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'ca000000-0000-0000-0000-000000000001', 'Classic Smash', 30000),
  ('16000000-0000-0000-0000-000000000002', 'bbbbbbbb-2222-0000-0000-000000000000', 'ca000000-0000-0000-0000-000000000002', 'Linen Shirt', 59900);
insert into public.orders (id, tenant_id, business_date, order_no, token, pickup_code, type, payment_method, payment_status,
  paid_amount, status, cancel_reason, customer_name, due_at, start_by, subtotal, discount, total) values
  ('0de50000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', '2026-12-30', 1, 'tok-aaaa-0000-0001', 'K7QX', 'pickup', 'cash', 'paid', 55000, 'completed', null, 'Maya Santos', now(), now(), 60000, 5000, 55000),
  ('0de50000-0000-0000-0000-000000000002', 'aaaaaaaa-1111-0000-0000-000000000000', '2026-12-30', 2, 'tok-aaaa-0000-0002', 'K7QZ', 'pickup', 'cash', 'paid', 30000, 'preparing', null, 'Leo Cruz', now(), now(), 30000, 0, 30000),
  ('0de50000-0000-0000-0000-000000000003', 'bbbbbbbb-2222-0000-0000-000000000000', '2026-12-30', 1, 'tok-bbbb-0000-0001', 'T4RM', 'pickup', 'cash', 'paid', 59900, 'completed', null, 'Jen Uy', now(), now(), 59900, 0, 59900);
insert into public.order_lines (id, tenant_id, order_id, item_id, name, qty, unit_price, line_total) values
  ('17000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000001', '16000000-0000-0000-0000-000000000001', 'Classic Smash', 2, 30000, 60000),
  ('17000000-0000-0000-0000-000000000003', 'bbbbbbbb-2222-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000003', '16000000-0000-0000-0000-000000000002', 'Linen Shirt', 1, 59900, 59900);
insert into public.order_payments (tenant_id, order_id, kind, method, amount, by)
  select tenant_id, id, 'payment', 'cash', paid_amount, 'copied' from public.orders;

set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);

-- ---- What came back -------------------------------------------------------------------------
select lives_ok(
  $$ insert into public.order_returns (id, tenant_id, order_id, why) values
    ('4e000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000001', 'bad'),
    ('4e000000-0000-0000-0000-000000000002', 'aaaaaaaa-1111-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000001', 'wrong') $$,
  'two returns of one order');
select throws_ok(
  $$ insert into public.order_returns (tenant_id, order_id, why) values
    ('aaaaaaaa-1111-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000001', 'because') $$,
  '23514', null, 'only the reasons we know');
select throws_ok(
  $$ insert into public.order_returns (tenant_id, order_id, why) values
    ('aaaaaaaa-1111-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000003', 'bad') $$,
  '23503', null, 'never an order of another shop');
select lives_ok(
  $$ insert into public.order_return_lines (return_id, line_id, tenant_id, qty) values
    ('4e000000-0000-0000-0000-000000000001', '17000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 1),
    ('4e000000-0000-0000-0000-000000000002', '17000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 1) $$,
  'one burger each');
select throws_ok(
  $$ insert into public.order_return_lines (return_id, line_id, tenant_id, qty) values
    ('4e000000-0000-0000-0000-000000000001', '17000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 1) $$,
  '23505', null, 'a line is in a return once');
select throws_ok(
  $$ insert into public.order_return_lines (return_id, line_id, tenant_id, qty) values
    ('4e000000-0000-0000-0000-000000000002', '17000000-0000-0000-0000-000000000003', 'aaaaaaaa-1111-0000-0000-000000000000', 1) $$,
  '23503', null, 'never a line of another shop');
select throws_ok($$ update public.order_return_lines set qty = 2 $$, '42501', null, 'nobody edits what came back');
select throws_ok($$ delete from public.order_returns $$, '42501', null, 'nobody deletes a return');
select throws_ok(
  $$ delete from public.order_lines where id = '17000000-0000-0000-0000-000000000001' $$,
  '23503', null, 'a line somebody returned stays');

-- ---- Asking ---------------------------------------------------------------------------------
create function pg_temp.ask(p_id text, p_order text, p_cause text, p_rest text) returns text language sql as $$
  select format('insert into public.asks (id, tenant_id, order_id, cause, amount, asked_by%s) select %L, %L, %L, %L, 27500, %L%s',
    case p_cause when 'returned' then ', return_id, method' when 'cancelled' then ', reason' else '' end,
    'a5000000-0000-0000-0000-00000000000' || p_id, 'aaaaaaaa-1111-0000-0000-000000000000',
    '0de50000-0000-0000-0000-00000000000' || p_order, p_cause, '5e000000-0000-0000-0000-00000000000a', p_rest)
$$;
select lives_ok(pg_temp.ask('1', '1', 'returned', $$, '4e000000-0000-0000-0000-000000000001', 'cash' $$), 'Ana asks to give back one burger');
select throws_ok(pg_temp.ask('2', '1', 'returned', $$, '4e000000-0000-0000-0000-000000000002', 'cash' $$),
  '23505', null, 'one open question for each order');
select throws_ok(pg_temp.ask('2', '2', 'returned', $$, '4e000000-0000-0000-0000-000000000002', 'cash' $$),
  '23503', null, 'the return is of the same order');
select throws_ok(pg_temp.ask('2', '2', 'returned', $$, null, null $$), '23514', null, 'a return says what came back and how the money goes');
select throws_ok(pg_temp.ask('2', '2', 'cancelled', $$, null $$), '23514', null, 'a cancel says why');
select throws_ok($$ update public.asks set amount = 1 $$, '42501', null, 'nobody changes what was asked');
select throws_ok($$ update public.asks set asked_by = answered_by $$, '42501', null, 'or who asked');
select throws_ok($$ delete from public.asks $$, '42501', null, 'nobody deletes a question');

-- ---- Answering ------------------------------------------------------------------------------
select throws_ok(
  $$ update public.asks set state = 'yes', answered_by = '5e000000-0000-0000-0000-00000000000a', answered_at = now(), way = 'login' $$,
  '23514', null, 'nobody says yes to their own question');
select throws_ok(
  $$ update public.asks set state = 'yes', answered_by = '5e000000-0000-0000-0000-00000000000b', answered_at = now(), way = 'login' $$,
  '23503', null, 'never someone of another shop');
select throws_ok($$ update public.asks set state = 'yes' $$, '23514', null, 'a yes says whose, when and how');
select throws_ok($$ update public.asks set used_at = now() $$, '23514', null, 'nothing is used without a yes');
select lives_ok(
  $$ update public.asks set state = 'yes', answered_by = '5e000000-0000-0000-0000-00000000000c', answered_at = now(), way = 'pin'
     where state = 'waiting' $$,
  'Grace types her PIN');
select throws_ok($$ update public.asks set reply = 'call_me' $$, '23514', null, 'only a no says what to do instead');
select lives_ok(pg_temp.ask('2', '1', 'returned', $$, '4e000000-0000-0000-0000-000000000002', 'cash' $$), 'the next question can be asked');
select throws_ok(pg_temp.ask('3', '1', 'returned', $$, '4e000000-0000-0000-0000-000000000002', 'cash' $$),
  '23505', null, 'a return is asked about once');

-- ---- The money ------------------------------------------------------------------------------
create function pg_temp.back(p_order text, p_cause text, p_return text, p_ask text) returns text language sql as $$
  select format('insert into public.order_payments (tenant_id, order_id, kind, cause, method, amount, by, staff_id, return_id, ask_id)
    values (%L, %L, ''give_back'', %L, ''cash'', 27500, ''staff'', %L, %L, %L)',
    'aaaaaaaa-1111-0000-0000-000000000000', '0de50000-0000-0000-0000-00000000000' || p_order, p_cause,
    '5e000000-0000-0000-0000-00000000000a', '4e000000-0000-0000-0000-00000000000' || p_return, 'a5000000-0000-0000-0000-00000000000' || p_ask)
$$;
select throws_ok(pg_temp.back('1', 'returned', null, '1'), '23514', null, 'money for a return names the return');
select throws_ok(pg_temp.back('1', 'smaller_order', '1', '1'), '23514', null, 'and only that money does');
select throws_ok(pg_temp.back('2', 'returned', '1', '1'), '23503', null, 'on the same order');
select throws_ok(pg_temp.back('1', 'returned', '2', '1'), '23503', null, 'a yes for one return never pays another');
select lives_ok(pg_temp.back('1', 'returned', '1', '1'), 'the cash goes back');
select throws_ok(pg_temp.back('1', 'returned', '1', null), '23505', null, 'a return pays once');
select lives_ok($$ update public.orders set returned_amount = 27500 where order_no = 1 $$, 'the order keeps the copy');
select throws_ok($$ update public.orders set returned_amount = 55001 where order_no = 1 $$, '23514', null,
  'never more than was paid for the items');
select throws_ok($$ update public.orders set returned_amount = 100 where order_no = 2 $$, '23514', null,
  'nothing comes back before an order is finished');

-- ---- Give it back later ---------------------------------------------------------------------
select throws_ok($$ update public.asks set promised_at = now() where state = 'waiting' $$, '23514', null, 'a promise has a number to send to');
select lives_ok(
  $$ update public.asks set promised_at = now(), send_to = '0917 555 0101' where state = 'waiting' $$, 'Ana takes the number');
select throws_ok(
  $$ update public.asks set state = 'yes', answered_by = '5e000000-0000-0000-0000-00000000000c', answered_at = now(), way = 'login'
     where state = 'waiting' $$,
  '23514', null, 'the yes to a promise is the money itself');
select throws_ok($$ update public.asks set state = 'stopped' where state = 'waiting' $$, '23514', null, 'a promise is not just stopped');
select lives_ok(
  $$ update public.asks set state = 'no', answered_by = '5e000000-0000-0000-0000-00000000000c', answered_at = now(), way = 'login'
     where state = 'waiting' $$, 'or it is refused');

-- ---- Another shop ---------------------------------------------------------------------------
select set_config('app.tenant_id', 'bbbbbbbb-2222-0000-0000-000000000000', true);
select is(
  (select count(*)::integer from public.asks) + (select count(*)::integer from public.order_returns)
    + (select count(*)::integer from public.order_return_lines), 0, 'another shop reads nothing');
with changed as (update public.asks set send_to = null returning 1) select is((select count(*)::integer from changed), 0, 'and changes nothing');
select throws_ok(pg_temp.ask('9', '2', 'smaller_order', ''), '42501', null, 'and asks nothing');
reset role;

-- ---- The stamp goes back once ----------------------------------------------------------------
insert into public.members (id, tenant_id, email, name, member_code) values
  ('4e000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'maya@test.local', 'Maya Santos', 'KS-4100');
insert into public.stamp_entries (tenant_id, member_id, kind, delta, order_id) values
  ('aaaaaaaa-1111-0000-0000-000000000000', '4e000000-0000-0000-0000-000000000001', 'earned', 1, '0de50000-0000-0000-0000-000000000001');
select lives_ok(
  $$ insert into public.stamp_entries (tenant_id, member_id, kind, delta, order_id) values
     ('aaaaaaaa-1111-0000-0000-000000000000', '4e000000-0000-0000-0000-000000000001', 'reversed', -1, '0de50000-0000-0000-0000-000000000001') $$,
  'an order that came back whole takes its stamp back');
select throws_ok(
  $$ insert into public.stamp_entries (tenant_id, member_id, kind, delta, order_id) values
     ('aaaaaaaa-1111-0000-0000-000000000000', '4e000000-0000-0000-0000-000000000001', 'reversed', -1, '0de50000-0000-0000-0000-000000000001') $$,
  '23505', null, 'and only once');

-- ---- The nightly check ----------------------------------------------------------------------
select is((select count(*)::integer from private.order_payment_differences('-infinity')), 0, 'every order matches its rows');
update public.orders set returned_amount = 27000 where order_no = 1 and tenant_id = 'aaaaaaaa-1111-0000-0000-000000000000';
select is((select returned_missing from private.order_payment_differences('-infinity')), -500, 'a wrong copy is found');

set local role app_admin;
select lives_ok($$ update public.asks set send_to = null where state = 'no' $$, 'the job deletes the number later');
reset role;
select lives_ok($$ delete from public.tenants where id = 'aaaaaaaa-1111-0000-0000-000000000000' $$, 'a whole shop can still be removed');

select * from finish();
rollback;
