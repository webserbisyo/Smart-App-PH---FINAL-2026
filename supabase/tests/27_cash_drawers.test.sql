-- The cash drawer (T232): one open at a time, a closed one never changes hands of its facts, cash in and out says why, a
-- yes is used once, only cash goes in a drawer, and another shop sees nothing.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(43);

insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kanto-smash', 'Kanto Smash', 'food', 'live', 99900, now(), now()),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'live', 99900, now(), now());
insert into public.staff (id, tenant_id, role, name, avatar) values
  ('5e000000-0000-0000-0000-00000000000a', 'aaaaaaaa-1111-0000-0000-000000000000', 'cashier', 'Ana Cruz', '{"kind":"face"}'),
  ('5e000000-0000-0000-0000-00000000000c', 'aaaaaaaa-1111-0000-0000-000000000000', 'manager', 'Grace Lim', '{"kind":"face"}'),
  ('5e000000-0000-0000-0000-00000000000b', 'bbbbbbbb-2222-0000-0000-000000000000', 'manager', 'Dan Perez', '{"kind":"face"}');
insert into public.orders (id, tenant_id, business_date, order_no, token, pickup_code, type, payment_method, payment_status,
  status, customer_name, due_at, start_by, subtotal, discount, total) values
  ('0de50000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', '2027-01-03', 1, 'tok-aaaa-0000-0001', 'K7QX', 'walk_in', 'cash', 'unpaid', 'placed', 'Maya Santos', now(), now(), 60000, 0, 60000),
  ('0de50000-0000-0000-0000-000000000003', 'bbbbbbbb-2222-0000-0000-000000000000', '2027-01-03', 1, 'tok-bbbb-0000-0001', 'T4RM', 'walk_in', 'cash', 'unpaid', 'placed', 'Jen Uy', now(), now(), 59900, 0, 59900);

set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);

-- ---- One drawer at a time --------------------------------------------------------------------
create function pg_temp.open(p_id text, p_by text, p_opening integer) returns text language sql as $$
  select format('insert into public.cash_shifts (id, tenant_id, opened_by, opening) values (%L, %L, %L, %s)',
    'c5000000-0000-0000-0000-00000000000' || p_id, 'aaaaaaaa-1111-0000-0000-000000000000',
    '5e000000-0000-0000-0000-00000000000' || p_by, p_opening)
$$;
select throws_ok(pg_temp.open('1', 'a', -1), '23514', null, 'never less than nothing at the start');
select throws_ok(pg_temp.open('1', 'b', 100000), '23503', null, 'never opened by a person of another shop');
select lives_ok(pg_temp.open('1', 'a', 100000), 'the count at the start opens it');
select throws_ok(pg_temp.open('2', 'c', 100000), '23505', null, 'one open drawer for each shop');

-- ---- Cash in and out -------------------------------------------------------------------------
create function pg_temp.move(p_kind text, p_why text, p_note text, p_amount integer, p_ask text default null) returns text language sql as $$
  select format('insert into public.cash_moves (tenant_id, shift_id, kind, why, note, amount, staff_id, ask_id) values (%L, %L, %L, %L, %L, %s, %L, %L)',
    'aaaaaaaa-1111-0000-0000-000000000000', 'c5000000-0000-0000-0000-000000000001', p_kind, p_why, p_note, p_amount,
    '5e000000-0000-0000-0000-00000000000a', p_ask)
$$;
select lives_ok(pg_temp.move('out', 'supplies', null, 15000), 'cash out for supplies');
select lives_ok(pg_temp.move('out', 'other', 'Water delivery', 4000), 'something else says what');
select lives_ok(pg_temp.move('in', 'unused', null, 2500), 'cash that was not used comes back');
select throws_ok(pg_temp.move('out', 'other', null, 4000), '23514', null, 'something else needs words');
select throws_ok(pg_temp.move('out', 'rider', 'Kuya Ben', 4000), '23514', null, 'the known ones need none');
select throws_ok(pg_temp.move('out', 'float', null, 4000), '23514', null, 'starting cash never goes out');
select throws_ok(pg_temp.move('in', 'supplies', null, 4000), '23514', null, 'supplies never come in as cash');
select throws_ok(pg_temp.move('out', 'fun', null, 4000), '23514', null, 'only the reasons we know');
select throws_ok(pg_temp.move('out', 'rider', null, 0), '23514', null, 'never nothing');
select throws_ok($$ update public.cash_moves set amount = 1 $$, '42501', null, 'a move is never edited');
select throws_ok($$ delete from public.cash_moves $$, '42501', null, 'a move is never deleted');

-- ---- A yes for more --------------------------------------------------------------------------
create function pg_temp.asking(p_id text, p_cause text, p_why text, p_reason text, p_basket text, p_order text) returns text language sql as $$
  select format('insert into public.asks (id, tenant_id, cause, amount, why, reason, basket_total, order_id, asked_by) values (%L, %L, %L, 80000, %L, %L, %s, %L, %L)',
    'a5000000-0000-0000-0000-00000000000' || p_id, 'aaaaaaaa-1111-0000-0000-000000000000', p_cause, p_why, p_reason,
    coalesce(p_basket, 'null'), p_order, '5e000000-0000-0000-0000-00000000000a')
$$;
select throws_ok(pg_temp.asking('1', 'cash_out', null, null, null, null), '23514', null, 'a question about the drawer says why');
select throws_ok(pg_temp.asking('1', 'cash_out', 'suki', null, null, null), '23514', null, 'a reason of a discount is none of the drawer');
select throws_ok(pg_temp.asking('1', 'discount', 'safe', null, '90000', null), '23514', null, 'and the other way around');
select throws_ok(pg_temp.asking('1', 'cash_out', 'other', null, null, null), '23514', null, 'something else needs words here too');
select throws_ok(pg_temp.asking('1', 'cash_out', 'safe', null, null, '0de50000-0000-0000-0000-000000000001'), '23514', null, 'cash from the drawer is no order');
select throws_ok(pg_temp.asking('1', 'cash_out', 'safe', null, '90000', null), '23514', null, 'and no sale');
select lives_ok(pg_temp.asking('1', 'cash_out', 'safe', null, null, null), 'may I put ₱800 in the safe?');
select throws_ok(pg_temp.asking('2', 'cash_out', 'rider', null, null, null), '23505', null, 'one question about the drawer at a time');
select lives_ok(pg_temp.asking('2', 'discount', 'suki', null, '90000', null), 'a question about a sale does not stand in its way');
select lives_ok(
  $$ update public.asks set state = 'yes', answered_by = '5e000000-0000-0000-0000-00000000000c', answered_at = now(), way = 'login',
    used_at = now() where id = 'a5000000-0000-0000-0000-000000000001' $$, 'a yes that is used, without an order');
select lives_ok(pg_temp.move('out', 'safe', null, 80000, 'a5000000-0000-0000-0000-000000000001'), 'cash out with a yes');
select throws_ok(pg_temp.move('out', 'safe', null, 80000, 'a5000000-0000-0000-0000-000000000001'), '23505', null, 'a yes is used once');
select throws_ok(pg_temp.move('in', 'float', null, 80000, 'a5000000-0000-0000-0000-000000000002'), '23514', null, 'nobody asks to put cash in');

-- ---- The cash of orders ----------------------------------------------------------------------
create function pg_temp.paid(p_order text, p_method text, p_tenant text default 'aaaaaaaa-1111-0000-0000-000000000000') returns text language sql as $$
  select format('insert into public.order_payments (tenant_id, order_id, kind, method, amount, by, staff_id, shift_id) values (%L, %L, ''payment'', %L, 60000, ''staff'', %L, %L)',
    p_tenant, '0de50000-0000-0000-0000-00000000000' || p_order, p_method, '5e000000-0000-0000-0000-00000000000a',
    'c5000000-0000-0000-0000-000000000001')
$$;
select lives_ok(pg_temp.paid('1', 'cash'), 'cash goes in the drawer');
select throws_ok(pg_temp.paid('1', 'gcash'), '23514', null, 'GCash never does');

-- ---- Closing ---------------------------------------------------------------------------------
select throws_ok($$ update public.cash_shifts set counted = 100 $$, '23514', null, 'a count at the end closes it');
select throws_ok($$ update public.cash_shifts set closed_at = now() $$, '23514', null, 'somebody closes it');
select throws_ok($$ update public.cash_shifts set looked_at = now(), looked_by = '5e000000-0000-0000-0000-00000000000c' $$,
  '23514', null, 'nobody looks at an open one');
select throws_ok($$ update public.cash_shifts set opening = 1 $$, '42501', null, 'the count at the start stays');
select throws_ok($$ delete from public.cash_shifts $$, '42501', null, 'a drawer is never deleted');
select lives_ok($$ update public.cash_shifts set first_count = 58000, counted = 58500, closed_at = now(),
  closed_by = '5e000000-0000-0000-0000-00000000000a' $$, 'counted twice and closed');
select throws_ok($$ update public.cash_shifts set looked_at = now(), looked_by = '5e000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'nobody looks at their own');
select lives_ok($$ update public.cash_shifts set looked_at = now(), looked_by = '5e000000-0000-0000-0000-00000000000c' $$, 'the manager talked to them');
select lives_ok(pg_temp.open('2', 'c', 58500), 'the next person counts and opens');

-- ---- Another shop ----------------------------------------------------------------------------
select set_config('app.tenant_id', 'bbbbbbbb-2222-0000-0000-000000000000', true);
select is((select count(*)::integer from public.cash_shifts), 0, 'another shop sees no drawer');
select is((select count(*)::integer from public.cash_moves), 0, 'and no move');
select throws_ok(pg_temp.paid('3', 'cash', 'bbbbbbbb-2222-0000-0000-000000000000'), '23503', null, 'its cash never goes in this drawer');

-- ---- The whole shop goes ---------------------------------------------------------------------
reset role;
select lives_ok($$ delete from public.tenants where slug = 'kanto-smash' $$, 'a shop with drawers can be deleted');

select * from finish();
rollback;
