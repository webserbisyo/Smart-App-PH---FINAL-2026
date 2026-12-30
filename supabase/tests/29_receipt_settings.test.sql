-- The shop's own receipt (T234): one look for each shop, only the known QRs, a short last line, and another shop never
-- reads or changes it.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(15);

insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kanto-smash', 'Kanto Smash', 'food', 'live', 99900, now(), now()),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'live', 99900, now(), now());

set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);

select is((select count(*)::int from public.receipt_settings), 0, 'nothing is written until the owner changes the look');
select lives_ok($$ insert into public.receipt_settings (tenant_id) values ('aaaaaaaa-1111-0000-0000-000000000000') $$, 'a look');
select results_eq(
  $$ select show_logo, show_address, show_server, show_stamps, qr, last_line from public.receipt_settings $$,
  $$ values (true, true, true, true, 'app', null::text) $$, 'everything on, the QR of the shop''s app');
select throws_ok($$ insert into public.receipt_settings (tenant_id) values ('aaaaaaaa-1111-0000-0000-000000000000') $$,
  '23505', null, 'one look for each shop');
select throws_ok($$ update public.receipt_settings set qr = 'tiktok' $$, '23514', null, 'only the QRs we know');
select lives_ok($$ update public.receipt_settings set qr = 'none' $$, 'no QR is a choice');
select lives_ok(format($$ update public.receipt_settings set last_line = %L $$, repeat('ñ', 80)), '80 letters fit');
select throws_ok(format($$ update public.receipt_settings set last_line = %L $$, repeat('a', 81)), '23514', null, '81 do not');
select throws_ok($$ update public.receipt_settings set last_line = '' $$, '23514', null, 'no last line is empty, not a blank');
select throws_ok($$ delete from public.receipt_settings $$, '42501', null, 'the look is changed, never removed');
select throws_ok($$ insert into public.receipt_settings (tenant_id) values ('bbbbbbbb-2222-0000-0000-000000000000') $$,
  '42501', null, 'never a look for another shop');

select set_config('app.tenant_id', 'bbbbbbbb-2222-0000-0000-000000000000', true);
select is((select count(*)::int from public.receipt_settings), 0, 'another shop reads no look of ours');
update public.receipt_settings set last_line = 'Hacked';
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);
select is((select last_line from public.receipt_settings), repeat('ñ', 80), 'and changes none');

reset role;
set local role anon;
select throws_ok($$ select 1 from public.receipt_settings $$, '42501', null, 'the public reads nothing');
reset role;
delete from public.tenants where id = 'aaaaaaaa-1111-0000-0000-000000000000';
select is((select count(*)::int from public.receipt_settings), 0, 'the look goes with its shop');

select * from finish();
rollback;
