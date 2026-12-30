-- Team login links by email (T244): only counted, never changed, and another shop sees nothing.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(8);

insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kape-juan', 'Kapé Juan', 'food', 'live', 99900, now(), now()),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'live', 99900, now(), now());
insert into public.staff (id, tenant_id, role, name, avatar) values
  ('57a00000-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000000', 'cashier', 'Jen', '{"kind":"initials","theme":"sky"}'),
  ('57a00000-0000-0000-0000-000000000009', 'bbbbbbbb-2222-0000-0000-000000000000', 'cashier', 'Dan', '{"kind":"initials","theme":"sky"}');
insert into public.team_link_emails (tenant_id, staff_id) values
  ('bbbbbbbb-2222-0000-0000-000000000000', '57a00000-0000-0000-0000-000000000009');
insert into public.email_sends (day, sent) values ('2027-01-10', 42);

set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);

select lives_ok($$ insert into public.team_link_emails (tenant_id, staff_id) values ('aaaaaaaa-1111-0000-0000-000000000000', '57a00000-0000-0000-0000-000000000001') $$, 'an email is counted');
select results_eq($$ select count(*)::integer from public.team_link_emails $$, $$ values (1) $$, 'a shop sees only its own');
select throws_ok($$ insert into public.team_link_emails (tenant_id, staff_id) values ('bbbbbbbb-2222-0000-0000-000000000000', '57a00000-0000-0000-0000-000000000009') $$, '42501', null, 'and never writes for another shop');
select throws_ok($$ insert into public.team_link_emails (tenant_id, staff_id) values ('aaaaaaaa-1111-0000-0000-000000000000', '57a00000-0000-0000-0000-000000000009') $$, '23503', null, 'the person is of this shop');
select throws_ok($$ update public.team_link_emails set sent_at = now() - interval '1 day' $$, '42501', null, 'a count is never moved');
select throws_ok($$ delete from public.team_link_emails $$, '42501', null, 'or taken away');
select results_eq($$ select private.emails_sent('2027-01-10') $$, $$ values (42) $$, 'the day''s emails of all shops, one number');
select results_eq($$ select private.emails_sent('2027-01-11') $$, $$ values (0) $$, 'a day without any');

select * from finish();
rollback;
