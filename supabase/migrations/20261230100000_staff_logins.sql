-- Staff logins (T227, step 4 of Pro): each person has a face and their own 4-number PIN, on a tablet the team
-- shares or on their own phone. Nobody needs an email.
--
-- Facts (what decides what):
--   staff            one person: their name, picture, job, and since when their login is off. The owner's name and
--                    picture stay on the owner's login (profiles), so that row has neither.
--   staff_pins       the one PIN a person has now, and the wrong tries on it.
--   shop_devices     one tablet or phone: a shared one has a name, a person's own phone has the person.
--   staff_sessions   one login of one person on one device, from when until when. "On now" and "last here" are
--                    read from it and saved nowhere else.
--   Who did it       a row points at the person (staff_id) or at a login (by_user_id: the owner, or Smart App PH
--                    helping), never at both.
--   shop_settings.cashier_limit   which money rule the shop picked; its amounts are in packages/core.
--
-- Safe with the API that runs before this one: every new column is empty or has a default, and request_keys keeps
-- its (user_id, key) rule.
--
-- Rollback (if ever needed, a new migration, never an edit of this one):
--   drop table public.staff_sessions, public.shop_devices, public.staff_pins; drop function private.owner_face(),
--   private.current_staff_id() (after request_keys_own is put back); drop the staff columns this file adds
--   on payment_proofs, stamp_entries, reward_claims, member_changes and request_keys; drop
--   shop_settings.cashier_limit; put back the shop_log checks and request_keys_pkey; delete staff rows that are not
--   the owner's, then drop staff.name, avatar and off_at and put back staff_role_check.

-- ---------------------------------------------------------------------------------------------
-- Who is acting: set by the API for the length of one request, like the login and the shop.
-- ---------------------------------------------------------------------------------------------
create function private.current_staff_id()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif(current_setting('app.staff_id', true), '')::uuid
$$;
grant execute on function private.current_staff_id() to app_api, app_admin;

-- ---------------------------------------------------------------------------------------------
-- staff: more than the owner.
-- ---------------------------------------------------------------------------------------------
alter table public.staff
  add column name text check (name = btrim(name) and char_length(name) between 1 and 60),
  add column avatar jsonb check (
    avatar is null or (jsonb_typeof(avatar) = 'object' and avatar ->> 'kind' in ('face', 'initials'))
  ),
  add column off_at timestamptz,
  drop constraint staff_role_check,
  add constraint staff_role_check check (role in ('owner', 'manager', 'cashier')),
  add constraint staff_owner_shape check (
    case when role = 'owner' then name is null and avatar is null and off_at is null
      else name is not null and avatar is not null end
  );

-- Two people who can log in never share a name: the faces on the tablet must be told apart.
create unique index staff_name_once on public.staff (tenant_id, lower(name)) where off_at is null;

grant insert, update (name, avatar, role, off_at) on public.staff to app_api;

-- The owner's name and picture for the faces on the team's tablet. Only the current shop's owner, and nothing else
-- of their login (no email, no mobile).
create function private.owner_face()
returns table (full_name text, avatar jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, p.avatar
  from public.tenant_members m
  join public.profiles p on p.id = m.user_id
  where m.tenant_id = private.current_tenant() and m.role = 'owner'
  limit 1
$$;
revoke execute on function private.owner_face() from public;
grant execute on function private.owner_face() to app_api, app_admin;

-- ---------------------------------------------------------------------------------------------
-- staff_pins: the same shape and limits as member_pins (T216). Only a keyed hash is kept.
-- ---------------------------------------------------------------------------------------------
create table public.staff_pins (
  staff_id uuid primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  -- `starter`: handed over by the owner, ends after a day and only opens "pick your own PIN".
  kind text not null check (kind in ('starter', 'own')),
  pin_hash text not null check (char_length(pin_hash) between 20 and 200),
  set_at timestamptz not null default now(),
  expires_at timestamptz,
  -- Wrong tries in a row (5 = wait 15 minutes) and on one Manila day (10 = off until a new PIN).
  fails smallint not null default 0 check (fails between 0 and 5),
  locked_until timestamptz,
  day_fails smallint not null default 0 check (day_fails between 0 and 10),
  fails_on date,
  off_at timestamptz,
  foreign key (tenant_id, staff_id) references public.staff (tenant_id, id) on delete cascade,
  constraint staff_pins_starter_ends check ((kind = 'starter') = (expires_at is not null))
);

create index staff_pins_tenant on public.staff_pins (tenant_id);

select private.apply_shop_rls('public.staff_pins');
grant select, insert, update, delete on public.staff_pins to app_api, app_admin;

-- ---------------------------------------------------------------------------------------------
-- shop_devices: a tablet or phone the owner let in. The cookie on it holds a random token; only its SHA-256 is
-- here. A device made with a link has the link's hash first, and its own token once the link was used.
-- ---------------------------------------------------------------------------------------------
create table public.shop_devices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  -- `shared`: the counter tablet, for everyone. `own`: one person's phone.
  kind text not null check (kind in ('shared', 'own')),
  -- A shared one has a name; someone's own phone is named after its person, so it keeps none.
  name text check (name = btrim(name) and char_length(name) between 1 and 40),
  staff_id uuid,
  token_hash text check (char_length(token_hash) = 43),
  link_hash text check (char_length(link_hash) = 43),
  link_expires_at timestamptz,
  created_at timestamptz not null default now(),
  -- When it was last open, for "Seen yesterday" in Team.
  last_seen_at timestamptz,
  revoked_at timestamptz,
  unique (tenant_id, id),
  unique (tenant_id, token_hash),
  unique (tenant_id, link_hash),
  foreign key (tenant_id, staff_id) references public.staff (tenant_id, id) on delete cascade,
  constraint shop_devices_named_or_owned check (
    case kind when 'own' then staff_id is not null and name is null else staff_id is null and name is not null end
  ),
  constraint shop_devices_link_or_token check (
    num_nonnulls(token_hash, link_hash) = 1 and (link_hash is null) = (link_expires_at is null)
  )
);

create index shop_devices_staff on public.shop_devices (staff_id) where staff_id is not null;

select private.apply_shop_rls('public.shop_devices');
grant select, insert, update (name, token_hash, link_hash, link_expires_at, last_seen_at, revoked_at)
  on public.shop_devices to app_api;
grant select, insert, update, delete on public.shop_devices to app_admin;

-- ---------------------------------------------------------------------------------------------
-- staff_sessions: one open login on a device at a time. Ended ones stay a month for "last here".
-- ---------------------------------------------------------------------------------------------
create table public.staff_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  staff_id uuid not null,
  device_id uuid not null,
  -- `setup`: logged in with the first PIN, may only pick their own.
  kind text not null check (kind in ('setup', 'in')),
  token_hash text not null check (char_length(token_hash) = 43),
  created_at timestamptz not null default now(),
  -- The last request, written at most once a minute: a login nobody uses ends by itself.
  used_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ended_at timestamptz,
  unique (tenant_id, token_hash),
  foreign key (tenant_id, staff_id) references public.staff (tenant_id, id) on delete cascade,
  foreign key (tenant_id, device_id) references public.shop_devices (tenant_id, id) on delete cascade
);

create unique index staff_sessions_one_open on public.staff_sessions (device_id) where ended_at is null;
create index staff_sessions_device on public.staff_sessions (device_id);
create index staff_sessions_staff on public.staff_sessions (staff_id, used_at desc);

select private.apply_shop_rls('public.staff_sessions');
grant select, insert, update (used_at, ended_at) on public.staff_sessions to app_api;
grant select, insert, update, delete on public.staff_sessions to app_admin;

-- ---------------------------------------------------------------------------------------------
-- Who did it, on the tables that only knew the owner's login. Old rows stay as they are.
-- ---------------------------------------------------------------------------------------------
alter table public.payment_proofs
  add column decided_by_staff uuid,
  add constraint payment_proofs_decided_by_staff_fk foreign key (tenant_id, decided_by_staff)
    references public.staff (tenant_id, id),
  add constraint payment_proofs_one_decider check (num_nonnulls(decided_by, decided_by_staff) <= 1);
create index payment_proofs_decided_by_staff on public.payment_proofs (decided_by_staff)
  where decided_by_staff is not null;
grant update (decided_by_staff) on public.payment_proofs to app_api;

alter table public.reward_claims
  add column given_by_staff uuid,
  add constraint reward_claims_given_by_staff_fk foreign key (tenant_id, given_by_staff)
    references public.staff (tenant_id, id),
  add constraint reward_claims_one_giver check (num_nonnulls(given_by, given_by_staff) <= 1);
create index reward_claims_given_by_staff on public.reward_claims (given_by_staff) where given_by_staff is not null;
grant update (given_by_staff) on public.reward_claims to app_api;

alter table public.stamp_entries
  add column staff_id uuid,
  add constraint stamp_entries_staff_fk foreign key (tenant_id, staff_id) references public.staff (tenant_id, id),
  add constraint stamp_entries_one_actor check (num_nonnulls(by_user_id, staff_id) <= 1);
create index stamp_entries_staff on public.stamp_entries (staff_id) where staff_id is not null;

alter table public.member_changes
  add column staff_id uuid,
  add constraint member_changes_staff_fk foreign key (tenant_id, staff_id) references public.staff (tenant_id, id),
  add constraint member_changes_one_actor check (
    num_nonnulls(by_user_id, staff_id) <= 1 and (staff_id is null or by_kind = 'shop')
  );
create index member_changes_staff on public.member_changes (staff_id) where staff_id is not null;

-- ---------------------------------------------------------------------------------------------
-- request_keys: a write sent again runs once, for staff too. The owner's (user_id, key) rule keeps its shape, so
-- the API that is live while this runs still finds it.
-- ---------------------------------------------------------------------------------------------
alter table public.request_keys drop constraint request_keys_pkey;
alter table public.request_keys
  add column id uuid primary key default gen_random_uuid(),
  alter column user_id drop not null,
  add column staff_id uuid references public.staff (id) on delete cascade,
  add constraint request_keys_user_key unique (user_id, key),
  add constraint request_keys_staff_key unique (staff_id, key),
  add constraint request_keys_one_login check (num_nonnulls(user_id, staff_id) = 1);

drop policy request_keys_own on public.request_keys;
create policy request_keys_own on public.request_keys
  for all to app_api, app_admin
  using (user_id = private.current_user_id() or staff_id = private.current_staff_id())
  with check (user_id = private.current_user_id() or staff_id = private.current_staff_id());

-- ---------------------------------------------------------------------------------------------
-- How much a cashier may give back alone, picked in Team, Jobs.
-- ---------------------------------------------------------------------------------------------
alter table public.shop_settings
  add column cashier_limit text not null default 'small' check (cashier_limit in ('ask', 'small', 'big', 'open'));

-- ---------------------------------------------------------------------------------------------
-- The shop's log also keeps what changed in the team: these tables only know how things are now.
-- ---------------------------------------------------------------------------------------------
alter table public.shop_log
  drop constraint shop_log_action_check,
  add constraint shop_log_action_check check (action in (
    'order_changed', 'price_changed', 'item_sold_out', 'item_back',
    'account_added', 'account_changed', 'account_removed',
    'person_added', 'job_changed', 'person_off', 'person_on', 'pin_new', 'device_added', 'device_off',
    'limit_changed', 'shop_busy', 'shop_paused', 'shop_opened'
  )),
  -- The same rule as before, and stopping or opening the shop is about nothing else, so it has no subject.
  drop constraint shop_log_shape,
  add constraint shop_log_shape check (
    (action = 'order_changed') = (order_id is not null)
    and (action in ('order_changed', 'shop_busy', 'shop_paused', 'shop_opened')) = (subject is null)
    and (action in ('order_changed', 'price_changed'))
      = (amount_before is not null and amount_after is not null)
    and (amount_before is null) = (amount_after is null)
    and (action <> 'price_changed' or amount_before <> amount_after)
    and (item_id is null or action in ('price_changed', 'item_sold_out', 'item_back'))
  );
