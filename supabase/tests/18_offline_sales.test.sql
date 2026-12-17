-- Offline New order (T177, A18): the shop switch is test-only, offline devices are shop-walled, an offline
-- order keeps its shape, flags come only from the list, one order per phone sale number.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(13);

insert into auth.users (id, instance_id, email, aud, role) values
  ('0ff10000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'owner-a@example.com', 'authenticated', 'authenticated'),
  ('0ff10000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-000000000000', 'owner-b@example.com', 'authenticated', 'authenticated');

insert into public.tenants (id, slug, name, kind, stage, price_monthly, is_test) values
  ('0ff10000-0000-0000-0000-00000000000a', 'offline-test-a', 'Offline A', 'food', 'setting_up', 39900, true),
  ('0ff10000-0000-0000-0000-00000000000b', 'offline-real-b', 'Offline B', 'retail', 'setting_up', 39900, false);

select is((select offline_sales from public.tenants where id = '0ff10000-0000-0000-0000-00000000000a'), false, 'offline selling is off by default');
select lives_ok(
  $$ update public.tenants set offline_sales = true where id = '0ff10000-0000-0000-0000-00000000000a' $$,
  'a test shop can have offline selling on'
);
select throws_ok(
  $$ update public.tenants set offline_sales = true where id = '0ff10000-0000-0000-0000-00000000000b' $$,
  '23514', null, 'a real shop cannot have offline selling on'
);

insert into public.offline_devices (id, tenant_id, user_id, label, expires_at) values
  ('0ff1d000-0000-4000-8000-00000000000a', '0ff10000-0000-0000-0000-00000000000a', '0ff10000-0000-0000-0000-0000000000a1', 'A', now() + interval '3 days'),
  ('0ff1d000-0000-4000-8000-00000000000b', '0ff10000-0000-0000-0000-00000000000b', '0ff10000-0000-0000-0000-0000000000b1', 'A', now() + interval '3 days');

select throws_ok(
  $$ insert into public.offline_devices (id, tenant_id, user_id, label, expires_at) values
     ('0ff1d000-0000-4000-8000-0000000000a2', '0ff10000-0000-0000-0000-00000000000a', '0ff10000-0000-0000-0000-0000000000a1', 'A', now() + interval '3 days') $$,
  '23505', null, 'one letter per shop'
);
select throws_ok(
  $$ insert into public.offline_devices (id, tenant_id, user_id, label, expires_at) values
     ('0ff1d000-0000-4000-8000-0000000000a3', '0ff10000-0000-0000-0000-00000000000a', '0ff10000-0000-0000-0000-0000000000a1', 'a1', now() + interval '3 days') $$,
  '23514', null, 'a label is capital letters only'
);

-- An offline order, then the shape rules.
insert into public.orders (id, tenant_id, business_date, order_no, token, pickup_code, type, payment_method, payment_status, customer_name, due_at, start_by, subtotal, total, source, paid_amount, client_key,
  origin, device_id, device_seq, offline_label, client_placed_at, synced_at, payload_hash, offline_flags) values
  ('0ff10d00-0000-0000-0000-000000000001', '0ff10000-0000-0000-0000-00000000000a', '2026-12-17', 1, 'tok-offline-000001', 'K7QX', 'walk_in', 'cash', 'paid', 'Walk-in', now(), now(), 18900, 18900, 'owner', 18900, 'key-offline-1',
   'offline', '0ff1d000-0000-4000-8000-00000000000a', 1, 'A-1', now() - interval '1 hour', now(), repeat('a', 64), array['price_changed']);

select is(
  (select origin || ':' || offline_label || ':' || array_to_string(offline_flags, ',') from public.orders where id = '0ff10d00-0000-0000-0000-000000000001'),
  'offline:A-1:price_changed',
  'an offline order keeps its label and notes'
);
select throws_ok(
  $$ insert into public.orders (tenant_id, business_date, order_no, token, pickup_code, type, payment_method, customer_name, due_at, start_by, subtotal, total, source, client_key,
       origin, device_id, device_seq, offline_label, client_placed_at, synced_at, payload_hash)
     values ('0ff10000-0000-0000-0000-00000000000a', '2026-12-17', 2, 'tok-offline-000002', 'K7QY', 'walk_in', 'cash', 'Walk-in', now(), now(), 100, 100, 'owner', 'key-offline-2',
       'offline', '0ff1d000-0000-4000-8000-00000000000a', 1, 'A-1', now(), now(), repeat('b', 64)) $$,
  '23505', null, 'one order per phone sale number'
);
select throws_ok(
  $$ update public.orders set offline_flags = array['made_up'] where id = '0ff10d00-0000-0000-0000-000000000001' $$,
  '23514', null, 'a note comes only from the list'
);
select throws_ok(
  $$ update public.orders set payload_hash = null where id = '0ff10d00-0000-0000-0000-000000000001' $$,
  '23514', null, 'an offline order keeps its payload hash'
);
select throws_ok(
  $$ insert into public.orders (tenant_id, business_date, order_no, token, pickup_code, type, payment_method, customer_name, due_at, start_by, subtotal, total, source, offline_label)
     values ('0ff10000-0000-0000-0000-00000000000a', '2026-12-17', 3, 'tok-offline-000003', 'K7QZ', 'walk_in', 'cash', 'Walk-in', now(), now(), 100, 100, 'owner', 'A-9') $$,
  '23514', null, 'an online order has no offline label'
);

select lives_ok(
  $$ insert into public.offline_devices (id, tenant_id, user_id, label, expires_at) values
     ('0ff1d000-0000-4000-8000-0000000000a9', '0ff10000-0000-0000-0000-00000000000a', '0ff10000-0000-0000-0000-0000000000a1', 'Z', now() + interval '3 days');
     delete from public.offline_devices where id = '0ff1d000-0000-4000-8000-0000000000a9' $$,
  'a device with no orders can be deleted'
);

-- The shop wall: the API sees only its own shop's devices, and can't turn offline on.
set local role postgres;
select set_config('app.tenant_id', '0ff10000-0000-0000-0000-00000000000a', true);
set local role app_api;
select is((select count(*)::int from public.offline_devices), 1, 'the API sees only its own shop''s devices');
select throws_ok(
  $$ update public.tenants set offline_sales = false where id = '0ff10000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'the API cannot change the offline switch'
);

select * from finish();
rollback;
