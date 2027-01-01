-- Changing a shop's link (T263): the old one stays the shop's, the 30-day wait, and who may do what.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(19);

insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at, is_demo) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'nena-kitchen', 'Nena Kitchen', 'food', 'setting_up', 39900, null, null, false),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'ana-closet', 'Ana Closet', 'retail', 'live', 39900, now(), now(), false),
  ('cccccccc-3333-0000-0000-000000000000', 'sample-shop', 'Sample', 'food', 'live', 39900, now(), now(), true);

set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);

select is(private.change_shop_link('kusina-ni-nena', true), 'nena-kitchen', 'answers the link it had');
select is(private.change_shop_link('nena-eats', true), 'kusina-ni-nena', 'no wait before going live');
select is(private.change_shop_link('nena-eats', true), 'nena-eats', 'the same link changes nothing');
select results_eq($$ select slug from public.tenant_old_slugs order by slug $$, $$ values ('kusina-ni-nena'), ('nena-kitchen') $$, 'both old links are kept');
select is(private.slug_is_free('nena-kitchen'), false, 'an old link is not free');
select is(private.tenant_by_slug('nena-kitchen'), null, 'a shop not live yet is not found by it');
select throws_ok($$ update public.tenants set slug = 'other' $$, '42501', null, 'the API never sets a link by itself');
select throws_ok($$ insert into public.tenant_old_slugs (slug, tenant_id) values ('free-name', 'aaaaaaaa-1111-0000-0000-000000000000') $$, '42501', null, 'nor an old link');

select set_config('app.tenant_id', 'bbbbbbbb-2222-0000-0000-000000000000', true);
select results_eq($$ select count(*)::integer from public.tenant_old_slugs $$, $$ values (0) $$, 'another shop sees none of them');
select throws_ok($$ select private.change_shop_link('nena-kitchen', true) $$, 'P0001', 'link taken', 'and can never take one');
select throws_ok($$ select private.change_shop_link('app', true) $$, 'P0001', 'link taken', 'or a reserved one');
select throws_ok($$ select private.change_shop_link('Ana Closet', true) $$, '23514', null, 'a link has only small letters, numbers and dashes');
select is(private.change_shop_link('ana-closet-ph', true), 'ana-closet', 'a live shop changes it once');
select throws_ok($$ select private.change_shop_link('ana-rtw', true) $$, 'P0001', 'changed lately', 'then waits 30 days');
select is(private.tenant_by_slug('ana-closet'), 'bbbbbbbb-2222-0000-0000-000000000000'::uuid, 'the old link still opens it');
select is(private.tenant_by_slug('ana-closet-ph'), 'bbbbbbbb-2222-0000-0000-000000000000'::uuid, 'and the new one');
select is(private.change_shop_link('ana-closet', false), 'ana-closet-ph', 'Super Admin never waits, and an old link can come back');
select results_eq($$ select slug from public.tenant_old_slugs $$, $$ values ('ana-closet-ph') $$, 'then it is no longer an old one');

select set_config('app.tenant_id', 'cccccccc-3333-0000-0000-000000000000', true);
select throws_ok($$ select private.change_shop_link('new-sample', false) $$, 'P0001', 'a sample shop keeps its link', 'a sample shop keeps its link');

select * from finish();
rollback;
