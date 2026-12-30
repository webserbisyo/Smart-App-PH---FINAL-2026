-- Starter and Pro (T225): an owner can only plan a move down, a payment never moves a plan by itself, and the
-- facts about a move always come whole.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(24);

insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at, paid_until) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kanto-smash', 'Kanto Smash', 'food', 'live', 39900, now(), now(), '2027-01-10'),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'live', 39900, now(), now(), '2027-01-10');

select results_eq(
  $$ select plan_tier, pro_price_monthly, next_tier, next_tier_from from public.tenants where slug = 'kanto-smash' $$,
  $$ values ('starter'::text, null::integer, null::text, null::date) $$,
  'every shop starts on Starter with nothing planned'
);

-- What a shop row can say.
select throws_ok(
  $$ update public.tenants set plan_tier = 'gold' where slug = 'kanto-smash' $$,
  '23514', NULL, 'only the plans we sell'
);
select throws_ok(
  $$ update public.tenants set plan_tier = 'pro' where slug = 'kanto-smash' $$,
  '23514', NULL, 'a shop on Pro has its Pro price'
);
select throws_ok(
  $$ update public.tenants set next_tier = 'starter', next_tier_from = '2027-01-11' where slug = 'kanto-smash' $$,
  '23514', NULL, 'a shop on Starter has nothing to go back to'
);
select lives_ok(
  $$ update public.tenants set plan_tier = 'pro', pro_price_monthly = 99900 where slug = 'kanto-smash' $$,
  'a shop moves to Pro at its price'
);
select throws_ok(
  $$ update public.tenants set next_tier = 'starter' where slug = 'kanto-smash' $$,
  '23514', NULL, 'a planned move has its first day'
);
select throws_ok(
  $$ update public.tenants set next_tier = 'pro', next_tier_from = '2027-01-11' where slug = 'kanto-smash' $$,
  '23514', NULL, 'the only planned move is down to Starter'
);

-- What a payment can say.
select throws_ok(
  $$ insert into public.plan_payments (tenant_id, months, amount, method, reference, covers_until, credit) values ('bbbbbbbb-2222-0000-0000-000000000000', 1, 39900, 'gcash', '7001 0002 0001', '2027-02-10', 5000) $$,
  '23514', NULL, 'unused Starter days only come off a move up'
);
select throws_ok(
  $$ insert into public.plan_payments (tenant_id, months, amount, method, reference, covers_until, covers_from) values ('bbbbbbbb-2222-0000-0000-000000000000', 1, 39900, 'gcash', '7001 0002 0001', '2027-02-10', '2027-02-11') $$,
  '23514', NULL, 'a payment never ends before it starts'
);
select throws_ok(
  $$ insert into public.plan_payments (tenant_id, months, amount, method, reference, covers_until, tier, tier_before) values ('bbbbbbbb-2222-0000-0000-000000000000', 1, 99900, 'gcash', '7001 0002 0001', '2027-02-10', 'pro', 'starter') $$,
  '23514', NULL, 'a payment still waiting has not moved the plan'
);
select throws_ok(
  $$ insert into public.plan_payments (tenant_id, months, amount, method, reference, covers_until, tier, tier_before, status, decided_at) values ('bbbbbbbb-2222-0000-0000-000000000000', 1, 99900, 'gcash', '7001 0002 0001', '2027-02-10', 'pro', 'pro', 'approved', now()) $$,
  '23514', NULL, 'a renewal does not move the plan'
);

set local role postgres;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);
set local role app_api;

-- The owner's role.
select lives_ok(
  $$ update public.tenants set next_tier = 'starter', next_tier_from = '2027-01-11', updated_at = now() where id = 'aaaaaaaa-1111-0000-0000-000000000000' $$,
  'an owner plans to go back to Starter'
);
select throws_ok(
  $$ update public.tenants set plan_tier = 'pro' $$,
  '42501', NULL, 'an owner cannot move up by themselves'
);
select throws_ok(
  $$ update public.tenants set pro_price_monthly = 100 $$,
  '42501', NULL, 'an owner cannot change their price'
);
select throws_ok(
  $$ update public.tenants set paid_until = '2030-01-01' $$,
  '42501', NULL, 'an owner still cannot change the paid day'
);
-- Row level security makes this touch nothing; the last part checks it as the founder.
update public.tenants set updated_at = '2000-01-01' where id = 'bbbbbbbb-2222-0000-0000-000000000000';
select lives_ok(
  $$ insert into public.plan_payments (tenant_id, months, amount, method, reference, covers_from, covers_until, tier, credit) values ('aaaaaaaa-1111-0000-0000-000000000000', 1, 81900, 'gcash', '7001 0002 0003', '2026-12-28', '2027-01-28', 'pro', 18000) $$,
  'an owner sends a payment for Pro with the unused days taken off'
);
select throws_ok(
  $$ update public.plan_payments set credit = 99900 $$,
  '42501', NULL, 'an owner cannot change it afterwards'
);
select lives_ok(
  $$ insert into public.shop_activity (tenant_id, kind, by) values ('aaaaaaaa-1111-0000-0000-000000000000', 'starter_planned', 'owner') $$,
  'going back is on the Activity tab'
);
select throws_ok(
  $$ insert into public.shop_activity (tenant_id, kind, by) values ('aaaaaaaa-1111-0000-0000-000000000000', 'moved_to_pro', 'system') $$,
  '42501', NULL, 'an owner cannot write our lines'
);

-- An older API copy that does not know Pro keeps working (the deploy window).
set local role postgres;
select set_config('app.tenant_id', 'bbbbbbbb-2222-0000-0000-000000000000', true);
set local role app_api;
select lives_ok(
  $$ insert into public.plan_payments (tenant_id, months, amount, method, reference, covers_until) values ('bbbbbbbb-2222-0000-0000-000000000000', 1, 39900, 'gcash', '7001 0002 0004', '2027-02-10') $$,
  'a payment without the new columns is a Starter payment'
);
select results_eq(
  $$ select tier, credit, covers_from, tier_before from public.plan_payments $$,
  $$ values ('starter'::text, 0, null::date, null::text) $$,
  'and the shop sees only its own'
);

-- Super Admin moves a shop and records the move on the payment.
set local role postgres;
set local role app_admin;
select results_eq(
  $$ select updated_at > '2020-01-01' from public.tenants where slug = 'tala-apparel' $$,
  ARRAY[true], 'an owner cannot touch another shop''s plan'
);
select lives_ok(
  $$ update public.plan_payments set status = 'approved', decided_at = now(), tier_before = 'starter' where tenant_id = 'aaaaaaaa-1111-0000-0000-000000000000' $$,
  'an approved move keeps the plan before it'
);
select lives_ok(
  $$ update public.tenants set plan_tier = 'starter', next_tier = null, next_tier_from = null where id = 'aaaaaaaa-1111-0000-0000-000000000000' $$,
  'the nightly job turns the planned day into Starter, and the Pro price stays'
);

select * from finish();
rollback;
