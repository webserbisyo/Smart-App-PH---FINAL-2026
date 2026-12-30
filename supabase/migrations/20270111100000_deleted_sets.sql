-- Recently deleted (T245): an add-on or a variant deleted by mistake waits here for 30 days, whole.
--
-- Its own table and not a "deleted" mark on option_groups and variant_templates: customers, orders, exports and phones
-- that sell offline read those tables, and none of them can then show or sell something that was deleted.
--
-- What decides what: the id is the one the set had, so putting it back gives the same add-on again. `contents` is a
-- document that is only saved and read whole (its options with their prices, and the items it was on); when it goes
-- back its parts become rows of their own tables again and this row is gone. A photo of the past, never kept up to date.
create table public.deleted_sets (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  id uuid not null,
  kind text not null check (kind in ('add_on', 'variant')),
  name text not null check (char_length(name) between 1 and 40),
  contents jsonb not null check (jsonb_typeof(contents) = 'object'),
  deleted_at timestamptz not null default now(),
  primary key (tenant_id, id)
);
create index deleted_sets_when on public.deleted_sets (deleted_at);

select private.apply_shop_rls('public.deleted_sets');
-- Put back or too old: the row goes. It never changes.
grant select, insert, delete on public.deleted_sets to app_api, app_admin;
