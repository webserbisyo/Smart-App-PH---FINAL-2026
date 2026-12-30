-- The cash drawer (T232, step 6 of Pro): who counted it at the start and at the end, the cash taken out or put in
-- between, and a cashier's question about more cash than they may take out alone.
--
-- Facts (what decides what):
--   cash_shifts     one drawer from the count at the start to the count at the end. A shop has one open at a time and all
--                   its cash goes in it, whoever takes it: a small shop has one cash box, and two half-true drawers would
--                   show one short and one over every time somebody covers for somebody else.
--                   What should be inside is never saved: it is the count at the start, plus the cash of its orders, less
--                   the cash that went back, plus and less its moves (packages/core, shouldBe). Only `first_count` and
--                   `counted` are facts, because a person said them.
--   cash_moves      cash that went in or out for something else than an order: one row each, with why. Add only.
--   order_payments  gains the drawer its cash went in. Only cash has one, and cash taken while none was open has none:
--                   the owner sees it apart, instead of a sale being refused.
--   asks            can now be about cash from the drawer: why, and the words when it is something else.
--
-- A drawer that is closed never changes. Money is written while its open row is held (for share), and closing holds it
-- alone (for update), so a sale is either in the count or in the next drawer, never lost between the two.
--
-- Safe with the API that runs before this one: every new column may be empty and it writes none of the new values. Cash
-- it takes in the minutes of the deploy has no drawer, and no drawer can be open yet.
--
-- Rollback (if ever needed, a new migration, never an edit of this one): alter table public.order_payments drop column
--   shift_id; drop table public.cash_moves, public.cash_shifts; delete from public.asks where cause = 'cash_out'; put back
--   asks_cause_check, asks_why_check, asks_about, asks_basket and asks_one_waiting_basket from 20270102100000.

-- ---------------------------------------------------------------------------------------------
-- The drawer.
-- ---------------------------------------------------------------------------------------------
create table public.cash_shifts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  opened_by uuid not null,
  opened_at timestamptz not null default now(),
  -- What was inside at the start, counted.
  opening integer not null check (opening >= 0),
  -- The first count at the end, kept only when it was not the same: the person was asked to count once more.
  first_count integer check (first_count >= 0),
  -- The count that closed it. Empty on a closed drawer: a manager or the owner closed it without counting.
  counted integer check (counted >= 0),
  closed_by uuid,
  closed_at timestamptz,
  -- "I talked to Jen": somebody else looked at a drawer that was not exact.
  looked_by uuid,
  looked_at timestamptz,
  unique (tenant_id, id),
  foreign key (tenant_id, opened_by) references public.staff (tenant_id, id),
  foreign key (tenant_id, closed_by) references public.staff (tenant_id, id),
  foreign key (tenant_id, looked_by) references public.staff (tenant_id, id),
  constraint cash_shifts_closed check (
    (closed_at is null) = (closed_by is null)
    and closed_at >= opened_at
    and (counted is null or closed_at is not null)
  ),
  constraint cash_shifts_looked check (
    (looked_at is null) = (looked_by is null)
    and (looked_at is null or closed_at is not null)
    and looked_by <> opened_by
  )
);
create unique index cash_shifts_one_open on public.cash_shifts (tenant_id) where closed_at is null;
create index cash_shifts_tenant on public.cash_shifts (tenant_id, opened_at desc);
create index cash_shifts_opened_by on public.cash_shifts (opened_by, opened_at desc);
create index cash_shifts_closed_by on public.cash_shifts (closed_by) where closed_by is not null;
create index cash_shifts_looked_by on public.cash_shifts (looked_by) where looked_by is not null;

-- ---------------------------------------------------------------------------------------------
-- Cash in and out that is not an order.
-- ---------------------------------------------------------------------------------------------
create table public.cash_moves (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  shift_id uuid not null,
  kind text not null,
  why text not null,
  -- In their own words, when it is something else.
  note text check (char_length(note) between 1 and 80),
  amount integer not null check (amount > 0),
  staff_id uuid not null,
  at timestamptz not null default now(),
  -- Whose yes, when it was more than the person may take out alone.
  ask_id uuid,
  unique (tenant_id, id),
  foreign key (tenant_id, shift_id) references public.cash_shifts (tenant_id, id) on delete cascade,
  foreign key (tenant_id, staff_id) references public.staff (tenant_id, id),
  foreign key (tenant_id, ask_id) references public.asks (tenant_id, id) on delete cascade,
  constraint cash_moves_why check (
    (kind = 'out' and why in ('supplies', 'rider', 'change', 'safe', 'staff', 'other'))
    or (kind = 'in' and why in ('float', 'change', 'unused', 'other'))
  ),
  constraint cash_moves_note check ((why = 'other') = (note is not null)),
  constraint cash_moves_yes check (ask_id is null or kind = 'out')
);
-- A yes is used once.
create unique index cash_moves_ask on public.cash_moves (ask_id) where ask_id is not null;
create index cash_moves_shift on public.cash_moves (shift_id, at);
create index cash_moves_tenant on public.cash_moves (tenant_id, at desc);
create index cash_moves_staff on public.cash_moves (staff_id, at desc);

-- ---------------------------------------------------------------------------------------------
-- The drawer an order's cash went in.
-- ---------------------------------------------------------------------------------------------
alter table public.order_payments
  add column shift_id uuid,
  add constraint order_payments_shift_fk foreign key (tenant_id, shift_id) references public.cash_shifts (tenant_id, id),
  add constraint order_payments_shift_cash check (shift_id is null or method in ('cash', 'cod'));
create index order_payments_shift on public.order_payments (shift_id) where shift_id is not null;

-- ---------------------------------------------------------------------------------------------
-- A question about cash from the drawer.
-- ---------------------------------------------------------------------------------------------
alter table public.asks
  drop constraint asks_cause_check,
  add constraint asks_cause_check check (cause in ('returned', 'smaller_order', 'cancelled', 'discount', 'cash_out')),
  drop constraint asks_why_check,
  add constraint asks_why_check check (
    (cause = 'discount' and why in ('suki', 'many', 'flaw', 'sorry'))
    or (cause = 'cash_out' and why in ('supplies', 'rider', 'change', 'safe', 'staff', 'other'))
    or (cause not in ('discount', 'cash_out') and why is null)
  ),
  drop constraint asks_about,
  add constraint asks_about check (
    (cause = 'returned') = (return_id is not null)
    and (cause = 'returned') = (method is not null)
    and (cause = 'cancelled' or (cause = 'cash_out' and why = 'other')) = (reason is not null)
    and (cause in ('discount', 'cash_out')) = (why is not null)
  ),
  drop constraint asks_basket,
  add constraint asks_basket check (
    (cause = 'discount') = (basket_total is not null)
    and (basket_total is null or basket_total >= amount)
    and (member_id is null or cause = 'discount')
    -- A sale has no order until its yes is used; cash from the drawer never has one.
    and (cause <> 'cash_out' or order_id is null)
    and (order_id is not null or cause = 'cash_out' or (cause = 'discount' and used_at is null))
  );
drop index public.asks_one_waiting_basket;
-- One open question of each kind for each person when no order can hold it: a sale on the screen, cash from the drawer.
create unique index asks_one_waiting_loose on public.asks (asked_by, cause) where state = 'waiting' and order_id is null;

-- ---------------------------------------------------------------------------------------------
-- The shop wall, and what the app may change.
-- ---------------------------------------------------------------------------------------------
select private.apply_shop_rls('public.cash_shifts');
select private.apply_shop_rls('public.cash_moves');
grant select, insert on public.cash_shifts, public.cash_moves to app_api, app_admin;
-- Who opened it, when and with how much is never edited; a move is never edited or deleted.
grant update (first_count, counted, closed_by, closed_at, looked_by, looked_at) on public.cash_shifts to app_api;
