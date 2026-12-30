-- The shop's own receipt (T234, step 8 of Pro): what the printed receipt shows, the QR under it and its last line.
--
-- Facts (what decides what): every column belongs to the shop and to nothing else, so the shop is the key: one row for
--   each shop, never two. A shop without a row uses the look every shop starts with (RECEIPT_START in packages/core), so
--   nothing is written until the owner changes something.
--   What a receipt shows of the shop itself (name, logo, address, Google and Facebook links) stays where it is, in
--   shop_settings: here is only whether to print it. The printer and its paper are not here either: they belong to one
--   laptop or phone, and stay on it.
--
-- Safe with the API that runs before this one: it does not know the table.
--
-- To undo: drop table public.receipt_settings. Shops lose the look they chose; orders and money stay as they were.

create table public.receipt_settings (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  show_logo boolean not null default true,
  show_address boolean not null default true,
  show_server boolean not null default true,
  show_stamps boolean not null default true,
  qr text not null default 'app' constraint receipt_settings_qr_known check (qr in ('app', 'review', 'facebook', 'none')),
  -- Empty means no last line. Two short lines on the small paper.
  last_line text constraint receipt_settings_last_line_size check (char_length(last_line) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

select private.apply_shop_rls('public.receipt_settings');
grant select, insert, update on public.receipt_settings to app_api;
