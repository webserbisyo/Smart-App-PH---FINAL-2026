-- Recently deleted (T245): whole or not at all, never changed, and another shop sees nothing.
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(8);

insert into public.tenants (id, slug, name, kind, stage, price_monthly, asked_at, live_at) values
  ('aaaaaaaa-1111-0000-0000-000000000000', 'kape-juan', 'Kapé Juan', 'food', 'live', 39900, now(), now()),
  ('bbbbbbbb-2222-0000-0000-000000000000', 'tala-apparel', 'Tala Apparel', 'retail', 'live', 39900, now(), now());
insert into public.deleted_sets (tenant_id, id, kind, name, contents) values
  ('bbbbbbbb-2222-0000-0000-000000000000', '5e700000-0000-0000-0000-000000000009', 'variant', 'Colour', '{}');

set local role app_api;
select set_config('app.tenant_id', 'aaaaaaaa-1111-0000-0000-000000000000', true);

select lives_ok($$ insert into public.deleted_sets (tenant_id, id, kind, name, contents) values ('aaaaaaaa-1111-0000-0000-000000000000', '5e700000-0000-0000-0000-000000000001', 'add_on', 'Milk', '{"options":[]}') $$, 'a set is kept');
select throws_ok($$ insert into public.deleted_sets (tenant_id, id, kind, name, contents) values ('aaaaaaaa-1111-0000-0000-000000000000', '5e700000-0000-0000-0000-000000000001', 'add_on', 'Milk', '{}') $$, '23505', null, 'once');
select throws_ok($$ insert into public.deleted_sets (tenant_id, id, kind, name, contents) values ('aaaaaaaa-1111-0000-0000-000000000000', gen_random_uuid(), 'item', 'Milk', '{}') $$, '23514', null, 'only add-ons and variants');
select throws_ok($$ insert into public.deleted_sets (tenant_id, id, kind, name, contents) values ('aaaaaaaa-1111-0000-0000-000000000000', gen_random_uuid(), 'add_on', 'Milk', '[]') $$, '23514', null, 'its contents are one document');
select results_eq($$ select name from public.deleted_sets $$, $$ values ('Milk') $$, 'a shop sees only its own');
select throws_ok($$ insert into public.deleted_sets (tenant_id, id, kind, name, contents) values ('bbbbbbbb-2222-0000-0000-000000000000', gen_random_uuid(), 'add_on', 'Milk', '{}') $$, '42501', null, 'and never writes for another shop');
select throws_ok($$ update public.deleted_sets set name = 'Sugar' $$, '42501', null, 'it never changes');
select lives_ok($$ delete from public.deleted_sets where id = '5e700000-0000-0000-0000-000000000001' $$, 'it goes when it is put back');

select * from finish();
rollback;
