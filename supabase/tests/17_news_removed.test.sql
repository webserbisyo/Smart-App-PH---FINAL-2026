-- Remove a sent news (T150).
begin;
grant usage on schema extensions to app_api, app_admin;
select plan(5);

select has_column('public', 'push_campaigns', 'removed_at', 'push_campaigns.removed_at exists');
select has_column('public', 'push_campaigns', 'removed_by', 'push_campaigns.removed_by exists');

insert into public.tenants (id, slug, name, kind, stage, price_monthly)
values ('00000000-0000-0000-0000-00000000a150', 'removed-news-shop', 'Removed news', 'food', 'setting_up', 39900);

insert into public.push_campaigns (id, tenant_id, title, body, status, sent_at, phones) values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-00000000a150', 'Sale today', 'Come by.', 'sent', now(), 2),
  ('00000000-0000-0000-0000-00000000a152', '00000000-0000-0000-0000-00000000a150', 'Draft', 'Not yet.', 'draft', null, 0);

set local role postgres;
select set_config('app.tenant_id', '00000000-0000-0000-0000-00000000a150', true);
set local role app_api;

select lives_ok(
  $$ update public.push_campaigns set removed_at = now() where id = '00000000-0000-0000-0000-00000000a151' $$,
  'the API can remove a sent news'
);
select throws_ok(
  $$ update public.push_campaigns set removed_at = now() where id = '00000000-0000-0000-0000-00000000a152' $$,
  '23514', null, 'only a sent news is removed (a draft is deleted)'
);
select throws_ok(
  $$ update public.push_campaigns set removed_at = null, removed_by = '00000000-0000-0000-0000-00000000a153'
     where id = '00000000-0000-0000-0000-00000000a151' $$,
  '23514', null, 'who removed it goes with when'
);

select * from finish();
rollback;
