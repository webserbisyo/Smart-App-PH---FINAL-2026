-- The Kitchen screen, or Packing in a retail shop (T228, step 4 of Pro): one more job that sees only what to make,
-- and which lines of an order are done, the same on every screen of the shop.
--
-- Facts (what decides what):
--   staff.role = 'kitchen'      the one job for both kinds of shop; the screens say Kitchen or Packer.
--   order_lines.made_at         when this line was made; empty while it still has to be. Taking the tick back empties
--                               both columns: this is how the line is now, not a history (the order's own steps are).
--   order_lines.made_by_staff   the person who ticked it. Empty when Smart App PH did it while helping.
--   Not saved: how many orders were made today and how long one takes. Both are read from order_events.
--
-- Safe with the API that runs before this one: the new columns are empty, nobody has the new job yet, and an edit
-- writes an order's lines again without its ticks, as if nothing was ticked.
--
-- Rollback (if ever needed, a new migration, never an edit of this one):
--   drop index public.order_events_ready; alter table public.order_lines drop column made_by_staff, drop column
--   made_at; give the people with the job 'kitchen' another one or turn them off, then put back staff_role_check
--   without it.

alter table public.staff
  drop constraint staff_role_check,
  add constraint staff_role_check check (role in ('owner', 'manager', 'cashier', 'kitchen'));

alter table public.order_lines
  add column made_at timestamptz,
  add column made_by_staff uuid,
  add constraint order_lines_made_by_staff_fk foreign key (tenant_id, made_by_staff)
    references public.staff (tenant_id, id),
  add constraint order_lines_made_shape check (made_by_staff is null or made_at is not null);

create index order_lines_made_by_staff on public.order_lines (made_by_staff) where made_by_staff is not null;

-- The API may already update order_lines (20261122110000), and the shop's own rows only (apply_shop_rls).

-- "38 cooked today, 9 min each": the board asks every few seconds, so it never reads the shop's whole history.
create index order_events_ready on public.order_events (tenant_id, at desc) where status = 'ready' and undone_at is null;
