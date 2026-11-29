-- Pre-launch audit (T132): last paid day stays open; demo links are reserved; one open lead per email.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(8);

insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at, closes_on) values
  ('cccccccc-1111-0000-0000-000000000000', 'last-day', 'Last Day', 'food', 'live', 39900, now(), now(),
    (now() at time zone 'Asia/Manila')::date),
  ('dddddddd-1111-0000-0000-000000000000', 'day-after', 'Day After', 'food', 'live', 39900, now(), now(),
    (now() at time zone 'Asia/Manila')::date - 1);

set local role app_api;
select is(private.tenant_by_slug('last-day'), 'cccccccc-1111-0000-0000-000000000000'::uuid,
  'a shop closing at period end is still found on its last paid day');
select is(private.tenant_by_slug('day-after'), null::uuid, 'the day after its last paid day it is not found');
select is(private.slug_is_free('tala-apparel'), false, 'a demo shop link is reserved');
select is(private.slug_is_free('kanto-smash'), false, 'every demo shop link is reserved');

select is(
  (select is_new from private.save_signup_lead('Rosa Cruz', 'Rosa@Example.com', '+639171234567', '2026-11',
    'facebook_ad', 'nov', null, null)),
  true, 'the first step 1 makes a lead');
select is(
  (select is_new from private.save_signup_lead('Rosa B. Cruz', 'rosa@example.com', '+639181234567', '2026-11',
    'direct', null, null, null)),
  false, 'step 1 again with the same email updates the same lead');
reset role;
select results_eq(
  $$select full_name, phone, channel, count(*) over () from public.signup_leads where email = 'rosa@example.com'$$,
  $$values ('Rosa B. Cruz'::text, '+639181234567'::text, 'facebook_ad'::text, 1::bigint)$$,
  'one lead with the latest name and mobile, the first source kept');
select throws_ok(
  $$insert into public.signup_leads (full_name, email, phone, terms_version, channel)
    values ('Rosa', 'rosa@example.com', '+639171234567', '2026-11', 'direct')$$,
  '23505', null, 'a second open lead for the same email is refused');

select * from finish();
rollback;
