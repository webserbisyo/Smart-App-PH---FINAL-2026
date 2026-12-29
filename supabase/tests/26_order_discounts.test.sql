-- Discounts at the counter (T231): one at a time for each order, the cards it was given on, a yes that is used once, and a
-- question about a sale that is not an order yet.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(42);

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
insert into public.members (id, tenant_id, name, member_code, email) values
  ('33000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'Maya Santos', 'KS-4821', 'maya@example.com'),
  ('33000000-0000-0000-0000-000000000002', 'bbbbbbbb-2222-0000-0000-000000000000', 'Jen Uy', 'TA-1002', 'jen@example.com');
insert into public.orders (id, tenant_id, business_date, order_no, token, pickup_code, type, payment_method, payment_status,
  status, customer_name, due_at, start_by, subtotal, discount, total) values
  ('0de50000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', '2026-12-30', 1, 'tok-aaaa-0000-0001', 'K7QX', 'walk_in', 'cash', 'unpaid', 'placed', 'Maya Santos', now(), now(), 60000, 12000, 48000),
  ('0de50000-0000-0000-0000-000000000002', 'aaaaaaaa-1111-0000-0000-000000000000', '2026-12-30', 2, 'tok-aaaa-0000-0002', 'K7QZ', 'walk_in', 'cash', 'unpaid', 'placed', 'Leo Cruz', now(), now(), 60000, 0, 60000),
  ('0de50000-0000-0000-0000-000000000003', 'bbbbbbbb-2222-0000-0000-000000000000', '2026-12-30', 1, 'tok-bbbb-0000-0001', 'T4RM', 'walk_in', 'cash', 'unpaid', 'placed', 'Jen Uy', now(), now(), 59900, 0, 59900);

set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);

-- ---- The discount of an order ----------------------------------------------------------------
create function pg_temp.give(p_id text, p_order text, p_kind text, p_amount text, p_rest text) returns text language sql as $$
  select format('insert into public.order_discounts (id, tenant_id, order_id, kind, amount, staff_id%s) select %L, %L, %L, %L, %s, %L%s',
    case p_kind when 'cards' then ', percent, people' else ', why, ask_id' end,
    'd1000000-0000-0000-0000-00000000000' || p_id, 'aaaaaaaa-1111-0000-0000-000000000000',
    '0de50000-0000-0000-0000-00000000000' || p_order, p_kind, p_amount, '5e000000-0000-0000-0000-00000000000a', p_rest)
$$;
select lives_ok(pg_temp.give('1', '1', 'cards', '12000', ', 20, 1'), 'a senior discount');
select throws_ok(pg_temp.give('2', '1', 'pesos', '5000', $$, 'suki', null$$), '23505', null, 'one discount at a time');
select throws_ok(pg_temp.give('2', '2', 'cards', '0', ', 20, 1'), '23514', null, 'never nothing off');
select throws_ok(pg_temp.give('2', '2', 'cards', '100', ', 20, null'), '23514', null, 'cards say how many people share');
select throws_ok(pg_temp.give('2', '2', 'cards', '100', ', 120, 1'), '23514', null, 'never more than all of it');
select throws_ok(pg_temp.give('2', '2', 'cards', '100', ', 20, 0'), '23514', null, 'somebody eats');
select throws_ok(pg_temp.give('2', '2', 'pesos', '100', ', null, null'), '23514', null, 'pesos off say why');
select throws_ok(pg_temp.give('2', '2', 'pesos', '100', $$, 'friend', null$$), '23514', null, 'only the reasons we know');
select throws_ok(pg_temp.give('2', '3', 'cards', '100', ', 20, 1'), '23503', null, 'never an order of another shop');
select throws_ok(
  $$ insert into public.order_discounts (tenant_id, order_id, kind, amount, why, staff_id) values
    ('aaaaaaaa-1111-0000-0000-000000000000', '0de50000-0000-0000-0000-000000000002', 'pesos', 100, 'suki', '5e000000-0000-0000-0000-00000000000b') $$,
  '23503', null, 'never given by a person of another shop');

select lives_ok(
  $$ insert into public.order_discount_cards (discount_id, kind, id_no, name, tenant_id) values
    ('d1000000-0000-0000-0000-000000000001', 'senior', '12-3456', 'Maya Santos', 'aaaaaaaa-1111-0000-0000-000000000000') $$,
  'the card it was given on');
select throws_ok(
  $$ insert into public.order_discount_cards (discount_id, kind, id_no, name, tenant_id) values
    ('d1000000-0000-0000-0000-000000000001', 'senior', '12-3456', 'Another Name', 'aaaaaaaa-1111-0000-0000-000000000000') $$,
  '23505', null, 'a card counts once');
select throws_ok(
  $$ insert into public.order_discount_cards (discount_id, kind, id_no, name, tenant_id) values
    ('d1000000-0000-0000-0000-000000000001', 'senior', 'ab 12', 'Maya Santos', 'aaaaaaaa-1111-0000-0000-000000000000') $$,
  '23514', null, 'numbers are saved one way');
select throws_ok(
  $$ insert into public.order_discount_cards (discount_id, kind, id_no, name, tenant_id) values
    ('d1000000-0000-0000-0000-000000000001', 'student', '99887', 'Maya Santos', 'aaaaaaaa-1111-0000-0000-000000000000') $$,
  '23514', null, 'senior and PWD cards only');
select throws_ok(
  $$ insert into public.order_discount_cards (discount_id, kind, id_no, name, tenant_id) values
    ('d1000000-0000-0000-0000-000000000001', 'pwd', '99887', '', 'aaaaaaaa-1111-0000-0000-000000000000') $$,
  '23514', null, 'a card has a name');

select throws_ok($$ update public.order_discounts set staff_id = '5e000000-0000-0000-0000-00000000000c' $$, '42501', null, 'who gave it stays');
select throws_ok($$ update public.order_discounts set why = 'suki' $$, '42501', null, 'why stays');
select throws_ok($$ delete from public.order_discounts $$, '42501', null, 'nobody deletes a discount');
select throws_ok($$ update public.order_discount_cards set id_no = '000' $$, '42501', null, 'nobody edits a card');
select throws_ok($$ delete from public.order_discount_cards $$, '42501', null, 'nobody deletes a card');
select throws_ok(
  $$ update public.order_discounts set ended_at = now() where id = 'd1000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'taken off by somebody');
select lives_ok(
  $$ update public.order_discounts set ended_at = now(), ended_by = '5e000000-0000-0000-0000-00000000000c' where id = 'd1000000-0000-0000-0000-000000000001' $$,
  'taken off');
select lives_ok(pg_temp.give('2', '1', 'pesos', '5000', $$, 'suki', null$$), 'then another one can come in its place');

-- ---- A yes for pesos off ----------------------------------------------------------------------
create function pg_temp.ask(p_id text, p_columns text, p_values text) returns text language sql as $$
  select format('insert into public.asks (id, tenant_id, cause, amount, asked_by, %s) select %L, %L, %L, 30000, %L, %s',
    p_columns, 'a5000000-0000-0000-0000-00000000000' || p_id, 'aaaaaaaa-1111-0000-0000-000000000000', 'discount',
    '5e000000-0000-0000-0000-00000000000a', p_values)
$$;
select throws_ok(pg_temp.ask('1', 'order_id, basket_total', $$'0de50000-0000-0000-0000-000000000002', 60000$$), '23514', null, 'a discount question says why');
select throws_ok(pg_temp.ask('1', 'why, order_id', $$'suki', '0de50000-0000-0000-0000-000000000002'$$), '23514', null, 'and what the items cost');
select throws_ok(pg_temp.ask('1', 'why, basket_total, member_id', $$'suki', 124000, '33000000-0000-0000-0000-000000000002'$$), '23503', null, 'never a member of another shop');
select throws_ok(pg_temp.ask('1', 'why, basket_total', $$'suki', 20000$$), '23514', null, 'never more off than the items cost');
select lives_ok(pg_temp.ask('1', 'why, basket_total, member_id', $$'suki', 124000, '33000000-0000-0000-0000-000000000001'$$), 'a question about a sale that is no order yet');
select throws_ok(pg_temp.ask('2', 'why, basket_total', $$'many', 90000$$), '23505', null, 'one open question about a sale for each person');
select lives_ok(pg_temp.ask('3', 'why, order_id, basket_total', $$'flaw', '0de50000-0000-0000-0000-000000000002', 60000$$), 'and one about an order beside it');
select throws_ok(
  $$ insert into public.asks (tenant_id, cause, amount, asked_by, return_id, method) values
    ('aaaaaaaa-1111-0000-0000-000000000000', 'cancelled', 100, '5e000000-0000-0000-0000-00000000000a', null, null) $$,
  '23514', null, 'every other question is about an order');
select lives_ok(
  $$ insert into public.ask_lines (ask_id, sort, tenant_id, item_id, name, qty) values
    ('a5000000-0000-0000-0000-000000000001', 0, 'aaaaaaaa-1111-0000-0000-000000000000', '16000000-0000-0000-0000-000000000001', 'Classic Smash', 4) $$,
  'what is in the sale');
select throws_ok(
  $$ insert into public.ask_lines (ask_id, sort, tenant_id, item_id, name, qty) values
    ('a5000000-0000-0000-0000-000000000001', 1, 'aaaaaaaa-1111-0000-0000-000000000000', '16000000-0000-0000-0000-000000000002', 'Linen Shirt', 1) $$,
  '23503', null, 'never an item of another shop');
select throws_ok($$ update public.ask_lines set qty = 1 $$, '42501', null, 'nobody edits what was asked');

update public.asks set state = 'yes', answered_by = '5e000000-0000-0000-0000-00000000000c', answered_at = now(), way = 'pin'
  where id = 'a5000000-0000-0000-0000-000000000001';
select throws_ok(
  $$ update public.asks set used_at = now() where id = 'a5000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'used means it is an order now');
select lives_ok(
  $$ update public.asks set used_at = now(), order_id = '0de50000-0000-0000-0000-000000000002' where id = 'a5000000-0000-0000-0000-000000000001' $$,
  'the yes is used on the order it became');
select lives_ok(pg_temp.give('3', '2', 'pesos', '30000', $$, 'suki', 'a5000000-0000-0000-0000-000000000001'$$), 'the discount names its yes');
update public.order_discounts set ended_at = now(), ended_by = staff_id where ended_at is null;
select throws_ok(pg_temp.give('4', '2', 'pesos', '30000', $$, 'suki', 'a5000000-0000-0000-0000-000000000001'$$), '23505', null, 'a yes is used once');
select throws_ok(pg_temp.give('4', '1', 'pesos', '30000', $$, 'flaw', 'a5000000-0000-0000-0000-000000000003'$$), '23503', null, 'and only on its own order');

reset role;
delete from public.members where id = '33000000-0000-0000-0000-000000000001';
select is((select member_id from public.asks where id = 'a5000000-0000-0000-0000-000000000001'), null, 'a member who leaves takes their name off it');
set local role app_api;

-- ---- The shop wall ------------------------------------------------------------------------------
select set_config('app.tenant_id', 'bbbbbbbb-2222-0000-0000-000000000000', true);
select is((select count(*)::integer from public.order_discounts) + (select count(*)::integer from public.order_discount_cards)
  + (select count(*)::integer from public.ask_lines), 0, 'another shop sees none of it');
reset role;
select lives_ok($$ delete from public.tenants where id = 'aaaaaaaa-1111-0000-0000-000000000000' $$, 'closing a shop removes it all');

select * from finish();
rollback;
