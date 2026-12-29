-- Discounts at the counter (T231, step 5 of Pro): the senior and PWD discount with the cards it was given on, pesos off
-- with a reason, and a cashier's question about pesos off that are more than they may give alone.
--
-- Facts (what decides what):
--   order_discounts      one discount of one order: what kind, how much it takes off now, who gave it and with whose yes.
--                        An order has one at a time beside the member's free prize; another one ends the one before, so
--                        nothing that was given is ever gone from Activity. orders.discount stays the sum of the prize
--                        and this row, so the prize is that sum less this amount and is not saved twice.
--   order_discount_cards the cards it was given on. The law wants the name and the number of each one on record, and one
--                        table can have two. The name is what was read from the card that day: a copy on purpose, like
--                        the customer's name on an order, written once.
--   asks                 can now be about a discount (why): basket_total says what the items cost when it was asked, and
--                        the yes never counts for a smaller sale. Also for a sale that is not an order yet: member_id
--                        says whose it is, and the order is filled in when the yes is used.
--   ask_lines            what is in that sale, as the owner sees it: names and quantities, no prices.
--
-- Safe with the API that runs before this one: it writes none of the new values and reads none of the new tables. Only a
-- question about a sale has no order, and only the new API can ask one.
--
-- Rollback (if ever needed, a new migration, never an edit of this one), only while no order has a discount row:
--   drop table public.ask_lines, public.order_discount_cards, public.order_discounts; delete from public.asks where
--   cause = 'discount'; alter table public.asks drop column why, drop column basket_total, drop column member_id, alter
--   column order_id set not null; put back asks_cause_check and asks_about from 20270101100000; revoke update (order_id) on public.asks.

-- ---------------------------------------------------------------------------------------------
-- A question about a discount.
-- ---------------------------------------------------------------------------------------------
alter table public.asks
  alter column order_id drop not null,
  drop constraint asks_cause_check,
  add constraint asks_cause_check check (cause in ('returned', 'smaller_order', 'cancelled', 'discount')),
  add column why text check (why in ('suki', 'many', 'flaw', 'sorry')),
  -- What the items cost when it was asked, the free prize taken off.
  add column basket_total integer,
  -- The member a sale is for while there is no order that says it. No name is copied here: a guest stays a guest.
  add column member_id uuid,
  add constraint asks_member_fk foreign key (tenant_id, member_id) references public.members (tenant_id, id)
    on delete set null (member_id),
  drop constraint asks_about,
  add constraint asks_about check (
    (cause = 'returned') = (return_id is not null)
    and (cause = 'returned') = (method is not null)
    and (cause = 'cancelled') = (reason is not null)
    and (cause = 'discount') = (why is not null)
  ),
  add constraint asks_basket check (
    (cause = 'discount') = (basket_total is not null)
    and (basket_total is null or basket_total >= amount)
    and (member_id is null or cause = 'discount')
    -- Only a sale has no order, and used means it is an order now.
    and (order_id is not null or (cause = 'discount' and used_at is null))
  );
create index asks_member on public.asks (member_id) where member_id is not null;

-- One open question about a sale for each person; the sale has no order that could hold it.
create unique index asks_one_waiting_basket on public.asks (asked_by) where state = 'waiting' and order_id is null;
grant update (order_id) on public.asks to app_api;

create table public.ask_lines (
  ask_id uuid not null,
  sort smallint not null check (sort between 0 and 49),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  item_id uuid,
  name text not null check (char_length(name) between 1 and 200),
  qty integer not null check (qty between 1 and 99),
  primary key (ask_id, sort),
  foreign key (tenant_id, ask_id) references public.asks (tenant_id, id) on delete cascade,
  foreign key (tenant_id, item_id) references public.items (tenant_id, id) on delete set null (item_id)
);
create index ask_lines_tenant on public.ask_lines (tenant_id);
create index ask_lines_item on public.ask_lines (item_id) where item_id is not null;

select private.apply_shop_rls('public.ask_lines');
grant select, insert on public.ask_lines to app_api, app_admin;

-- ---------------------------------------------------------------------------------------------
-- The discount of an order.
-- ---------------------------------------------------------------------------------------------
create table public.order_discounts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  order_id uuid not null,
  kind text not null check (kind in ('cards', 'pesos')),
  -- What it takes off now. Follows the order when its items change (packages/core, discountOff).
  amount integer not null check (amount > 0),
  -- cards: the percent of that day, and how many people the bill is shared by.
  percent smallint check (percent between 1 and 100),
  people smallint check (people between 1 and 20),
  -- pesos: why.
  why text check (why in ('suki', 'many', 'flaw', 'sorry')),
  staff_id uuid not null,
  at timestamptz not null default now(),
  -- Whose yes, when it was more than the person may give alone.
  ask_id uuid,
  -- Taken off again, or another one came in its place.
  ended_at timestamptz,
  ended_by uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id) on delete cascade,
  foreign key (tenant_id, staff_id) references public.staff (tenant_id, id),
  foreign key (tenant_id, ended_by) references public.staff (tenant_id, id),
  foreign key (order_id, ask_id) references public.asks (order_id, id) on delete cascade,
  constraint order_discounts_shape check (
    (kind = 'cards') = (percent is not null)
    and (kind = 'cards') = (people is not null)
    and (kind = 'pesos') = (why is not null)
    and (ask_id is null or kind = 'pesos')
  ),
  constraint order_discounts_ended check ((ended_at is null) = (ended_by is null) and ended_at >= at)
);
create unique index order_discounts_one on public.order_discounts (order_id) where ended_at is null;
-- A yes is used once.
create unique index order_discounts_ask on public.order_discounts (ask_id) where ask_id is not null;
create index order_discounts_order on public.order_discounts (order_id);
create index order_discounts_tenant on public.order_discounts (tenant_id, at desc);
create index order_discounts_removed on public.order_discounts (tenant_id, ended_at desc) where ended_at is not null;
create index order_discounts_staff on public.order_discounts (staff_id, at desc);
create index order_discounts_ended_by on public.order_discounts (ended_by) where ended_by is not null;

create table public.order_discount_cards (
  discount_id uuid not null,
  kind text not null check (kind in ('senior', 'pwd')),
  -- As typed, without spaces, in capitals: the same card is found again however it was written.
  id_no text not null check (id_no ~ '^[A-Z0-9-]{3,30}$'),
  name text not null check (char_length(name) between 1 and 80),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  primary key (discount_id, kind, id_no),
  foreign key (tenant_id, discount_id) references public.order_discounts (tenant_id, id) on delete cascade
);
-- For the shop wall, and for "this card on 3 orders today".
create index order_discount_cards_card on public.order_discount_cards (tenant_id, kind, id_no);

select private.apply_shop_rls('public.order_discounts');
select private.apply_shop_rls('public.order_discount_cards');
grant select, insert on public.order_discounts, public.order_discount_cards to app_api, app_admin;
-- Only how much it is now, and that it ended. What was given, by whom and on which card is never edited or deleted.
grant update (amount, ended_at, ended_by) on public.order_discounts to app_api;
