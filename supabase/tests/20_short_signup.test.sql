-- Short sign up (20261227100000_short_signup.sql, T215).
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(19);

-- ---------- leads: no owner name, but the shop ----------
set local role app_api;
select is(
  (select is_new from private.save_signup_lead(null, 'Nena@Example.com', '+639171234567', '2026-11',
    'facebook_ad', 'dec', null, null, 'Aling Nena', 'food')),
  true, 'a lead with no owner name is saved with its shop');
select is(
  (select is_new from private.save_signup_lead(null, 'nena@example.com', '+639181234567', '2026-11',
    'direct', null, null, null, 'Aling Nena Store', 'retail')),
  false, 'sending again updates the same lead');
reset role;
select results_eq(
  $$select full_name, phone, channel, shop_name, shop_kind from public.signup_leads where email = 'nena@example.com'$$,
  $$values (null::text, '+639181234567'::text, 'facebook_ad'::text, 'Aling Nena Store'::text, 'retail'::text)$$,
  'the latest shop and mobile, the first source');

-- The API that runs before the new one is live still calls the 8-value form.
set local role app_api;
select is(
  (select is_new from private.save_signup_lead('Nena Cruz', 'nena@example.com', '+639181234567', '2026-11',
    'direct', null, null, null)),
  false, 'the old call still works');
select is(
  (select is_new from private.save_signup_lead('Ben Cruz', 'ben@example.com', '+639181234568', '2026-11',
    'direct', null, null, null)),
  true, 'the old call still makes a lead');
select is(
  (select is_new from private.save_signup_lead(null, 'nena@example.com', '+639181234567', '2026-11',
    'direct', null, null, null, null, null)),
  false, 'an empty try finds the same lead');
reset role;
select results_eq(
  $$select full_name, shop_name, shop_kind from public.signup_leads where email = 'nena@example.com'$$,
  $$values ('Nena Cruz'::text, 'Aling Nena Store'::text, 'retail'::text)$$,
  'and never wipes the name or the shop we have');
select throws_ok(
  $$insert into public.signup_leads (email, phone, terms_version, channel, shop_kind)
    values ('x@example.com', '+639171234567', '2026-11', 'direct', 'services')$$,
  '23514', null, 'a shop type we do not have is refused');
select throws_ok(
  $$insert into public.signup_leads (email, phone, terms_version, channel, shop_name)
    values ('x@example.com', '+639171234567', '2026-11', 'direct', 'A')$$,
  '23514', null, 'a one-letter shop name is refused');

-- ---------- names: never guessed ----------
insert into auth.users (id, instance_id, email, raw_user_meta_data, aud, role) values
  ('eeeeeeee-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'maria.santos88@example.com',
   '{}'::jsonb, 'authenticated', 'authenticated'),
  ('eeeeeeee-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'typed@example.com',
   '{"full_name":"  Rosa Cruz "}'::jsonb, 'authenticated', 'authenticated');
select is((select full_name from public.profiles where id = 'eeeeeeee-0000-0000-0000-000000000001'), null,
  'an account made by email code has no name, not a guess');
select is((select full_name from public.profiles where id = 'eeeeeeee-0000-0000-0000-000000000002'), 'Rosa Cruz',
  'a typed name is kept');

-- ---------- a shop with no city, and the owner's two facts ----------
insert into public.tenants (id, slug, name, kind, price_monthly) values
  ('eeeeeeee-1111-0000-0000-000000000001', 'no-city', 'No City', 'food', 39900),
  ('eeeeeeee-1111-0000-0000-000000000002', 'other-shop', 'Other', 'food', 39900);
insert into public.tenant_members (tenant_id, user_id, role) values
  ('eeeeeeee-1111-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', 'owner'),
  ('eeeeeeee-1111-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-000000000002', 'owner');
select is((select city from public.tenants where slug = 'no-city'), '', 'no city is an empty text, never null');

select set_config('app.tenant_id', 'eeeeeeee-1111-0000-0000-000000000001', true);
-- Help mode: the signed-in person is someone else (the founder); the answer is still the owner's.
select set_config('app.user_id', 'eeeeeeee-0000-0000-0000-000000000002', true);
set local role app_api;
select results_eq('select * from private.shop_owner_setup()', $$values (false, false)$$,
  'a new owner still owes a name and a password, whoever is asking');
update public.profiles set password_set_at = now() where id = 'eeeeeeee-0000-0000-0000-000000000001';
reset role;
select is((select password_set_at from public.profiles where id = 'eeeeeeee-0000-0000-0000-000000000001'), null,
  'nobody marks another person''s password');

select set_config('app.user_id', 'eeeeeeee-0000-0000-0000-000000000001', true);
set local role app_api;
update public.profiles set full_name = 'Maria Santos', password_set_at = now()
  where id = 'eeeeeeee-0000-0000-0000-000000000001';
select results_eq('select * from private.shop_owner_setup()', $$values (true, true)$$,
  'both are done once the owner gives them');
select set_config('app.tenant_id', 'eeeeeeee-1111-0000-0000-000000000002', true);
select results_eq('select * from private.shop_owner_setup()', $$values (true, false)$$,
  'another shop answers about its own owner');
select set_config('app.tenant_id', '', true);
select is_empty('select * from private.shop_owner_setup()', 'no shop in the request, no answer');
reset role;

select ok(not has_function_privilege('anon', 'private.shop_owner_setup()', 'execute'), 'not for the public');
select ok(not has_function_privilege('authenticated',
  'private.save_signup_lead(text, text, text, text, text, text, text, text, text, text)', 'execute'),
  'only our API saves leads');

select * from finish();
rollback;
