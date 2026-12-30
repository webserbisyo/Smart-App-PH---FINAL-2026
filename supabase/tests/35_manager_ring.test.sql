-- A push address belongs to one holder: a customer, the owner's login or a team phone (T246).
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(5);

insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kape-juan', 'Kapé Juan', 'food', 'live', 99900, now(), now()),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'live', 99900, now(), now());
insert into public.shop_devices (id, tenant_id, kind, name, token_hash) values
  ('de000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'shared', 'Counter', repeat('a', 43)),
  ('de000000-0000-0000-0000-000000000002', 'bbbbbbbb-2222-0000-0000-000000000000', 'shared', 'Counter', repeat('b', 43));
insert into public.members (id, tenant_id, member_code, name, email) values
  ('3e000000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'AN4A', 'Ana', 'ana@example.com');

set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);
create function pg_temp.add(device uuid, member uuid, address text) returns void language sql as $$
  insert into public.push_subscriptions (tenant_id, endpoint, p256dh, auth, device_id, member_id)
  values ('aaaaaaaa-1111-0000-0000-000000000000', address, repeat('p', 87), repeat('k', 22), device, member)
$$;

select lives_ok($$ select pg_temp.add('de000000-0000-0000-0000-000000000001', null, 'https://push.example/one') $$, 'a team phone');
select lives_ok($$ select pg_temp.add(null, '3e000000-0000-0000-0000-000000000001', 'https://push.example/two') $$, 'a member''s phone, as before');
select throws_ok($$ select pg_temp.add('de000000-0000-0000-0000-000000000001', '3e000000-0000-0000-0000-000000000001', 'https://push.example/three') $$, '23514', null, 'never both');
select throws_ok($$ select pg_temp.add('de000000-0000-0000-0000-000000000002', null, 'https://push.example/four') $$, '23503', null, 'never another shop''s device');

reset role;
delete from public.shop_devices where id = 'de000000-0000-0000-0000-000000000001';
select is((select count(*)::integer from public.push_subscriptions where endpoint = 'https://push.example/one'), 0, 'a device that is deleted takes its address along');

select * from finish();
rollback;
