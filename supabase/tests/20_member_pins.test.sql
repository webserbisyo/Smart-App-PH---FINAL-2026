-- Members added by the shop and PIN login (T216).
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(22);

insert into public.tenants (id, slug, name, kind, stage, price_monthly) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kanto-smash', 'Kanto Smash', 'food', 'setting_up', 39900),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'setting_up', 39900);
insert into public.shop_settings (tenant_id) values
  ('aaaaaaaa-1111-0000-0000-000000000000'),
  ('bbbbbbbb-2222-0000-0000-000000000000');

select ok(
  (select member_pin_length = 4 and starter_pin is null from public.shop_settings where tenant_id = 'aaaaaaaa-1111-0000-0000-000000000000'),
  'a shop starts with 4 digits and a random starter PIN'
);

set local role postgres;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);
set local role app_api;

select lives_ok(
  $$ insert into public.members (id, tenant_id, name, phone, member_code) values
    ('aaaaaaaa-0e00-0000-0000-000000000000', 'aaaaaaaa-1111-0000-0000-000000000000', 'Ana', '+639171234567', 'KS-1001') $$,
  'a member can have a mobile number and no email'
);
select throws_ok(
  $$ insert into public.members (tenant_id, name, member_code) values
    ('aaaaaaaa-1111-0000-0000-000000000000', 'Nobody', 'KS-1002') $$,
  '23514', NULL, 'a member needs an email or a mobile number'
);
select lives_ok(
  $$ update public.shop_settings set member_pin_length = 6, starter_pin = '183640' $$,
  'the shop picks 6 digits and one starter PIN'
);
select throws_ok(
  $$ update public.shop_settings set starter_pin = '4071' $$,
  '23514', NULL, 'the starter PIN has the shop''s length'
);
select throws_ok(
  $$ update public.shop_settings set member_pin_length = 5, starter_pin = null $$,
  '23514', NULL, 'only 4 or 6 digits'
);

select lives_ok(
  $$ insert into public.member_pins (member_id, tenant_id, kind, pin_hash, expires_at) values
    ('aaaaaaaa-0e00-0000-0000-000000000000', 'aaaaaaaa-1111-0000-0000-000000000000', 'starter', repeat('h', 40), now() + interval '14 days') $$,
  'a starter PIN with its last day'
);
select throws_ok(
  $$ update public.member_pins set expires_at = null $$,
  '23514', NULL, 'a starter PIN always ends'
);
select throws_ok(
  $$ update public.member_pins set kind = 'own' $$,
  '23514', NULL, 'an own PIN never ends'
);
select throws_ok(
  $$ update public.member_pins set pin_hash = '4071' $$,
  '23514', NULL, 'a bare PIN is refused: only a hash fits'
);
select throws_ok(
  $$ update public.member_pins set fails = 6 $$,
  '23514', NULL, 'never more than 5 wrong tries in a row'
);

select lives_ok(
  $$ insert into public.member_sessions (tenant_id, member_id, kind, token_hash, expires_at) values
    ('aaaaaaaa-1111-0000-0000-000000000000', 'aaaaaaaa-0e00-0000-0000-000000000000', 'member', repeat('t', 43), now() + interval '1 day') $$,
  'a phone logs in'
);
select throws_ok(
  $$ update public.member_sessions set expires_at = now() + interval '1 year' $$,
  '42501', NULL, 'a login is never changed, only ended'
);

select lives_ok(
  $$ insert into public.member_changes (tenant_id, member_id, what, by_kind) values
    ('aaaaaaaa-1111-0000-0000-000000000000', 'aaaaaaaa-0e00-0000-0000-000000000000', 'added', 'shop') $$,
  'the change list says who'
);
select throws_ok(
  $$ update public.member_changes set by_kind = 'member' $$,
  '42501', NULL, 'the change list is never edited'
);
select throws_ok(
  $$ delete from public.member_changes $$,
  '42501', NULL, 'nor deleted from'
);

select lives_ok(
  $$ insert into public.member_addresses (tenant_id, member_id, label, address_line, is_default) values
    ('aaaaaaaa-1111-0000-0000-000000000000', 'aaaaaaaa-0e00-0000-0000-000000000000', 'Home', '12 Mabini St', true),
    ('aaaaaaaa-1111-0000-0000-000000000000', 'aaaaaaaa-0e00-0000-0000-000000000000', 'Work', '88 Rizal Ave', false) $$,
  'a member picks a default address'
);
select throws_ok(
  $$ update public.member_addresses set is_default = true $$,
  '23505', NULL, 'only one default address per member'
);

-- Another shop.
set local role postgres;
select set_config('app.tenant_id', 'bbbbbbbb-2222-0000-0000-000000000000', true);
set local role app_api;
select is((select count(*)::int from public.member_pins), 0, 'another shop sees no PINs');
select is((select count(*)::int from public.member_sessions), 0, 'another shop sees no logins');
select is((select count(*)::int from public.member_changes), 0, 'another shop sees no changes');
select throws_ok(
  $$ insert into public.member_sessions (tenant_id, member_id, kind, token_hash, expires_at) values
    ('bbbbbbbb-2222-0000-0000-000000000000', 'aaaaaaaa-0e00-0000-0000-000000000000', 'member', repeat('u', 43), now() + interval '1 day') $$,
  '23503', NULL, 'a login can never point at another shop''s member'
);

select * from finish();
rollback;
