begin;
-- T139: the daily email counter is the API admin role's alone.
grant usage on schema extensions to app_api, app_admin;
select plan(5);

set local role anon;
select throws_ok($$ select * from public.email_sends $$, '42501', NULL, 'anon cannot read the email counter');
set local role authenticated;
select throws_ok($$ select * from public.email_sends $$, '42501', NULL, 'authenticated cannot read the email counter');
set local role app_api;
select throws_ok($$ select * from public.email_sends $$, '42501', NULL, 'the shop role cannot read the email counter');

set local role app_admin;
insert into public.email_sends (day, sent) values ('2026-12-02', 1)
  on conflict (day) do update set sent = public.email_sends.sent + 1, updated_at = now();
insert into public.email_sends (day, sent) values ('2026-12-02', 1)
  on conflict (day) do update set sent = public.email_sends.sent + 1, updated_at = now();
select results_eq(
  $$ select sent from public.email_sends where day = '2026-12-02' $$,
  ARRAY[2],
  'the admin role adds to one row per day'
);
select throws_ok(
  $$ update public.email_sends set sent = -1 where day = '2026-12-02' $$,
  '23514', NULL, 'the count never goes below 0'
);

select * from finish();
rollback;
