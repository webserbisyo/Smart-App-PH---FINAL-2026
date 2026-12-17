-- Offline New order, step 1 of the database (T177; blueprint docs/blueprints/offline-pos.md section 6.6,
-- decisions T176–T183 1A–20A; the founder approved this migration in advance on 2026-12-17 for the
-- overnight run). Additive only: one new table, new columns with safe defaults, new indexes. Nothing that
-- real shops use is renamed or dropped.
--
-- Rollback (if ever needed, a new migration, never an edit of this one):
--   alter table public.orders drop constraint orders_offline_shape, drop constraint orders_device_fk,
--     drop column origin, drop column device_id, drop column device_seq, drop column offline_label,
--     drop column client_placed_at, drop column synced_at, drop column offline_flags, drop column payload_hash;
--   drop table public.offline_devices;
--   alter table public.tenants drop constraint tenants_offline_sales_test_only, drop column offline_sales;

-- The shop's switch (decision 14A): off for every shop. Only Super Admin turns it on (app_api can't update
-- it), and only for a test or sample shop until the pilot widens (founder's rule for the overnight build:
-- offline selling stays off for every real shop). A later migration lifts the test-only check for the
-- live pilot.
alter table public.tenants
  add column offline_sales boolean not null default false,
  add constraint tenants_offline_sales_test_only check (not offline_sales or is_test or is_demo);

-- A phone or computer the owner turned on for offline sales (section 6.8, decision 10A). The id is the
-- device's own random id (crypto.randomUUID at arming), not a hardware id.
create table public.offline_devices (
  id uuid primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The letter the shop sees ("A", "B" … "AA"); a sale before its number is "A-12".
  label text not null check (label ~ '^[A-Z]{1,3}$'),
  name text not null default '' check (char_length(name) <= 60),
  installed boolean not null default false,
  -- navigator.storage.persist() on the phone: null when the phone can't say.
  persisted boolean,
  armed_at timestamptz not null default now(),
  -- Renewed on every menu copy (pack); after it the phone stops new offline sales (decision 8A).
  expires_at timestamptz not null,
  revoked_at timestamptz,
  -- From the phone's heartbeat (section 6.6): what it still holds, for Settings › Devices and Super Admin.
  last_seen_at timestamptz,
  last_seq integer not null default 0 check (last_seq >= 0),
  last_queued integer not null default 0 check (last_queued >= 0),
  last_needs_check integer not null default 0 check (last_needs_check >= 0),
  last_quarantined integer not null default 0 check (last_quarantined >= 0),
  last_oldest_at timestamptz,
  usage_bytes bigint check (usage_bytes >= 0),
  build text check (char_length(build) <= 40),
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  unique (tenant_id, label),
  check (expires_at > armed_at)
);

create index offline_devices_user on public.offline_devices (user_id);

select private.apply_shop_rls('public.offline_devices');
grant select, insert, update on public.offline_devices to app_api;
grant select, insert, update, delete on public.offline_devices to app_admin;

-- An order made offline keeps where it came from and when it was really sold (decisions 5A, 6A). The
-- flags are notes for the owner (6.7); the list is OFFLINE_FLAGS in packages/core (hard rule 5).
alter table public.orders
  add column origin text not null default 'online' check (origin in ('online', 'offline')),
  add column device_id uuid,
  add column device_seq integer check (device_seq >= 1),
  add column offline_label text check (char_length(offline_label) between 1 and 12),
  add column client_placed_at timestamptz,
  add column synced_at timestamptz,
  add column offline_flags text[] not null default '{}' check (
    offline_flags <@ array[
      'price_changed',
      'price_not_recognized',
      'item_changed',
      'sold_past_limit',
      'member_removed',
      'plan_paused',
      'time_adjusted',
      'over_cap',
      'late_sync',
      'key_reused'
    ]::text[]
  ),
  add column payload_hash text check (payload_hash ~ '^[0-9a-f]{64}$'),
  -- A turned-off device can be deleted later; its orders stay and keep their label.
  add constraint orders_device_fk foreign key (tenant_id, device_id)
    references public.offline_devices (tenant_id, id) on delete set null (device_id),
  add constraint orders_offline_shape check (
    (
      origin = 'online'
      and device_id is null
      and device_seq is null
      and offline_label is null
      and client_placed_at is null
      and synced_at is null
      and payload_hash is null
      and offline_flags = '{}'
    )
    or (
      origin = 'offline'
      and device_seq is not null
      and offline_label is not null
      and client_placed_at is not null
      and synced_at is not null
      and payload_hash is not null
    )
  );

-- One order per sale number of a phone, besides the one per clientKey that every order already has.
create unique index orders_device_seq on public.orders (tenant_id, device_id, device_seq)
  where device_id is not null;
create index orders_device on public.orders (device_id) where device_id is not null;
-- Home's "Check offline sales" row and the Orders filter (T180).
create index orders_offline_flagged on public.orders (tenant_id, placed_at desc)
  where offline_flags <> '{}';

-- RLS, policies and grants on public.orders stay as they are (20261117140000_orders.sql): app_api and
-- app_admin have their table grants behind the shop policy, which covers the new columns.
