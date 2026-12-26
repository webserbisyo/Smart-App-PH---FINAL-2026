-- Members the shop adds by hand, and logging in with a PIN (T216, plan approved by the founder 2026-12-26).
-- Additive: two columns on shop_settings, one on member_addresses, three new tables, and one relaxed check on members. Every shop starts
-- with 4-digit PINs and a random starter PIN; nobody has a PIN until a shop adds a member or resets one.
--
-- A PIN belongs to one member card at one shop. It is never a Supabase password: those are global, so one shop
-- could set a password that opens the same person's card at another shop.
--
-- Rollback (if ever needed, a new migration, never an edit of this one): drop member_changes, member_sessions
-- and member_pins, drop the two shop_settings columns and member_addresses.is_default, and put back the email check once every member without
-- an email has been removed.

-- A shop may know a customer only by mobile number.
alter table public.members drop constraint members_check;
alter table public.members
  add constraint members_contact check (erased_at is not null or email is not null or phone is not null);

alter table public.shop_settings
  -- How many digits a new PIN has. A PIN set before a change keeps working.
  add column member_pin_length smallint not null default 4 check (member_pin_length in (4, 6)),
  -- One starter PIN for every new member, or empty: each gets a random one. The shop reads it back to hand it
  -- out, so it is kept as it is; it opens nothing but "set your own PIN".
  add column starter_pin text,
  add constraint shop_settings_starter_pin check (
    starter_pin is null
    or (starter_pin ~ '^[0-9]+$' and char_length(starter_pin) = member_pin_length)
  );

-- The PIN that opens a card. `starter`: given by the shop, ends after 14 days and only opens "set your own PIN".
-- `own`: set by the member; the shop never sees it. Only a salted, keyed hash is kept.
create table public.member_pins (
  member_id uuid primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  kind text not null check (kind in ('starter', 'own')),
  pin_hash text not null check (char_length(pin_hash) between 20 and 200),
  set_at timestamptz not null default now(),
  expires_at timestamptz,
  -- Wrong tries in a row (5 = wait 15 minutes) and on one Manila day (10 = off until the shop resets it).
  fails smallint not null default 0 check (fails between 0 and 5),
  locked_until timestamptz,
  day_fails smallint not null default 0 check (day_fails between 0 and 10),
  fails_on date,
  off_at timestamptz,
  foreign key (tenant_id, member_id) references public.members (tenant_id, id) on delete cascade,
  constraint member_pins_starter_ends check ((kind = 'starter') = (expires_at is not null))
);

create index member_pins_tenant on public.member_pins (tenant_id);

select private.apply_shop_rls('public.member_pins');
grant select, insert, update, delete on public.member_pins to app_api, app_admin;

-- A phone logged in with a PIN, at this shop only. The cookie holds a random token; only its SHA-256 is here.
-- `setup`: logged in with a starter PIN, may only set the member's own PIN.
create table public.member_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  member_id uuid not null,
  kind text not null check (kind in ('setup', 'member')),
  token_hash text not null check (char_length(token_hash) = 43),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  foreign key (tenant_id, member_id) references public.members (tenant_id, id) on delete cascade,
  unique (tenant_id, token_hash)
);

create index member_sessions_member on public.member_sessions (member_id);
create index member_sessions_expires on public.member_sessions (expires_at);

select private.apply_shop_rls('public.member_sessions');
grant select, insert, delete on public.member_sessions to app_api, app_admin;

-- Who changed a member's details, and when. Never the old or new value (that would outlive "Remove member").
-- Append-only: no update or delete.
create table public.member_changes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  member_id uuid not null,
  what text not null
    check (what in ('added', 'name', 'phone', 'email', 'starter_pin', 'own_pin')),
  by_kind text not null check (by_kind in ('shop', 'member')),
  -- The owner's login, for a change by the shop.
  by_user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, member_id) references public.members (tenant_id, id) on delete cascade
);

create index member_changes_member on public.member_changes (member_id, created_at desc);
create index member_changes_tenant on public.member_changes (tenant_id);
create index member_changes_by_user on public.member_changes (by_user_id);

select private.apply_shop_rls('public.member_changes');
grant select, insert on public.member_changes to app_api, app_admin;

-- The address checkout starts with, picked by the member. None picked: the newest one.
alter table public.member_addresses add column is_default boolean not null default false;
create unique index member_addresses_one_default on public.member_addresses (member_id) where is_default;
