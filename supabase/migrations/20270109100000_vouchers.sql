-- Vouchers (T241, step 10b of Pro): a code that takes something off one order, in the shop's app and at the counter.
--
-- Facts (what decides what):
--   vouchers       the voucher decides its code, what it gives, who may use it, how often and until when. Its code is one of a
--                  kind among the shop's vouchers; a removed one keeps its row (its orders still name it) and frees the code.
--                  What it gives never changes once somebody used it (the API checks), so an old order always says the truth.
--   voucher_uses   one use of one voucher by one order, and what it saved the customer on that order. Who used it is the
--                  order's own member or mobile, not copied here. A cancelled or expired order gives its use back (undone_at).
--
-- Worked out, never saved: how often a voucher was used, what its orders sold, what the shop gave, and whether it ended.
--
-- Where the money is: pesos off, a percent and a free item are inside orders.discount, like a prize. Free delivery is not a
-- discount on the items: the order's delivery_fee is 0 and the use says how much the fee would have been. So the sums of
-- sales, points and money given back stay as they are.
--
-- One order has one voucher or one prize or one card discount, never two (the API checks; two vouchers can't even be saved).
--
-- Locks: whoever uses a voucher holds its row until the order is saved, so the last use can't go to two phones.
--
-- Safe with the API that runs before this one: it reads and writes none of this.
--
-- To undo (a new migration): drop table public.voucher_uses, public.vouchers; put back shop_log_action_check of
-- 20261230100000 after deleting the voucher lines. The orders keep their sums.
create table public.vouchers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  -- Capitals and numbers only: how a customer types it (small letters, spaces) does not matter.
  code text not null check (code ~ '^[A-Z0-9]{3,12}$'),
  kind text not null check (kind in ('pesos', 'percent', 'item', 'delivery')),
  -- Centavos off (pesos only).
  amount integer check (amount between 100 and 10000000),
  -- A percent always has a most: 10% of a party order can be a lot of money.
  percent smallint check (percent between 1 and 100),
  most integer check (most between 100 and 10000000),
  item_id uuid,
  variant_id uuid,
  -- What the customer reads: "₱50 off", "Free Iced Latte".
  title text not null check (char_length(title) between 1 and 60),
  -- What the items must cost, the delivery fee not counted.
  min_order integer not null default 0 check (min_order between 0 and 10000000),
  who text not null default 'all' check (who in ('all', 'members', 'first')),
  -- How often one person may use it; empty is as often as they like.
  each_max smallint default 1 check (each_max between 1 and 100),
  -- How often it can be used by everyone together; empty is no end.
  total_max integer check (total_max between 1 and 100000),
  -- The last day it works, in Manila; empty is until it is turned off.
  last_day date,
  off_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  constraint vouchers_item_fk foreign key (tenant_id, item_id)
    references public.items (tenant_id, id) on delete restrict,
  constraint vouchers_variant_fk foreign key (tenant_id, item_id, variant_id)
    references public.item_variants (tenant_id, item_id, id) on delete restrict,
  constraint vouchers_shape check (
    (kind = 'pesos') = (amount is not null)
    and (kind = 'percent') = (percent is not null)
    and (kind = 'percent') = (most is not null)
    and (item_id is null) = (variant_id is null)
    -- A removed voucher lets its item go, so the menu can delete it.
    and case when kind = 'item' and removed_at is null then item_id is not null else item_id is null end
  )
);
create unique index vouchers_code on public.vouchers (tenant_id, code) where removed_at is null;
create index vouchers_tenant on public.vouchers (tenant_id, created_at desc);
create index vouchers_item on public.vouchers (item_id) where item_id is not null;
create index vouchers_variant on public.vouchers (variant_id) where variant_id is not null;

select private.apply_shop_rls('public.vouchers');
grant select, insert, update (
  code, kind, amount, percent, most, item_id, variant_id, title, min_order, who, each_max, total_max, last_day, off_at,
  removed_at
) on public.vouchers to app_api;
grant select, insert, update, delete on public.vouchers to app_admin;

create table public.voucher_uses (
  order_id uuid primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  voucher_id uuid not null,
  -- What it saved the customer: a part of orders.discount, or the delivery fee nobody paid. Follows an edited order, and is 0
  -- while the order is too small for it.
  amount integer not null check (amount >= 0),
  at timestamptz not null default now(),
  undone_at timestamptz,
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id) on delete cascade,
  foreign key (tenant_id, voucher_id) references public.vouchers (tenant_id, id)
);
create index voucher_uses_voucher on public.voucher_uses (voucher_id, at desc);
create index voucher_uses_tenant on public.voucher_uses (tenant_id, at desc);

select private.apply_shop_rls('public.voucher_uses');
grant select, insert, update (amount, undone_at) on public.voucher_uses to app_api;
grant select, insert, update, delete on public.voucher_uses to app_admin;

-- Making, stopping and removing a voucher is money too, so the shop's log keeps who did it. The subject is the code.
alter table public.shop_log
  drop constraint shop_log_action_check,
  add constraint shop_log_action_check check (action in (
    'order_changed', 'price_changed', 'item_sold_out', 'item_back',
    'account_added', 'account_changed', 'account_removed',
    'person_added', 'job_changed', 'person_off', 'person_on', 'pin_new', 'device_added', 'device_off',
    'limit_changed', 'shop_busy', 'shop_paused', 'shop_opened',
    'voucher_added', 'voucher_changed', 'voucher_off', 'voucher_on', 'voucher_removed'
  ));
