-- A yes for big money (T230, step 5 of Pro): items that come back after an order is finished, a cashier's question
-- when the money is more than they may give back alone, and money promised for later when nobody can answer.
--
-- Facts (what decides what):
--   order_returns        what came back of one finished order, and why. Its money is one row in order_payments; a return
--   order_return_lines   without that row was only asked for and never happened. Items and quantities only: the amount is
--                        worked out from the order's own lines (packages/core, returnAmount).
--   asks                 one question of one person: "Can I give back 350 pesos?", its answer, who answered, and when the
--                        yes was used. A yes is for exactly that act on that order, once. A question nobody answers in
--                        15 minutes is over: that is read from asked_at, so nothing has to run to close it.
--   order_payments       says with whose yes the money went (ask_id) and for which return (return_id). Neither is there
--                        when someone gave it back alone.
--   orders.returned_amount   the third copy kept on purpose, beside paid_amount and refund_amount: lists, Home and exports
--                        read thousands of orders. private.order_payment_differences() proves all three every night.
--
-- Safe with the API that runs before this one: every new column is empty or 0, and it writes none of the new values.
--
-- Rollback (if ever needed, a new migration, never an edit of this one), only while no order has a return:
--   alter table public.order_payments drop column ask_id, drop column return_id; put back order_payments_cause_check;
--   drop table public.asks, public.order_return_lines, public.order_returns; put back order_payment_differences() from
--   20261229100000; alter table public.orders drop column returned_amount; drop index public.stamp_entries_reversed;
--   put back push_outbox_kind_check.

-- ---------------------------------------------------------------------------------------------
-- What came back. The shop's own people never pick more than the order had: the API checks it with the order locked.
-- ---------------------------------------------------------------------------------------------
create table public.order_returns (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  order_id uuid not null,
  why text not null check (why in ('wrong', 'bad', 'mind', 'long')),
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  -- For the rows that name the order and the return together: they can never be about two orders.
  unique (order_id, id),
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id) on delete cascade
);
create index order_returns_tenant on public.order_returns (tenant_id);

create table public.order_return_lines (
  return_id uuid not null,
  line_id uuid not null,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  qty integer not null check (qty between 1 and 99),
  primary key (return_id, line_id),
  foreign key (tenant_id, return_id) references public.order_returns (tenant_id, id) on delete cascade,
  -- No action: a line somebody returned can't be rewritten. Deleting a whole shop removes both in one statement.
  foreign key (tenant_id, line_id) references public.order_lines (tenant_id, id)
);
create index order_return_lines_line on public.order_return_lines (line_id);
create index order_return_lines_tenant on public.order_return_lines (tenant_id);

select private.apply_shop_rls('public.order_returns');
select private.apply_shop_rls('public.order_return_lines');
-- Add only, like the money itself.
grant select, insert on public.order_returns, public.order_return_lines to app_api, app_admin;

-- ---------------------------------------------------------------------------------------------
-- asks: the question and its answer. What was asked never changes; only the answer, the promise and the use are filled in.
-- ---------------------------------------------------------------------------------------------
create table public.asks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  order_id uuid not null,
  -- The act the yes is for: items came back, change after the order got smaller, or the order is cancelled.
  cause text not null check (cause in ('returned', 'smaller_order', 'cancelled')),
  amount integer not null check (amount > 0),
  -- returned: what and why, and the way the money goes back. cancelled: the reason the customer reads.
  return_id uuid,
  method text check (method in ('cash', 'cod', 'gcash', 'maya', 'bank', 'qr_ph')),
  reason text check (char_length(reason) between 1 and 200),
  asked_by uuid not null,
  asked_at timestamptz not null default now(),
  -- ended: nobody answered, and the same order was asked about again.
  state text not null default 'waiting' check (state in ('waiting', 'yes', 'no', 'stopped', 'ended')),
  answered_by uuid,
  answered_at timestamptz,
  -- login: on their own phone or screen. pin: typed on the tablet of the person who asked.
  way text check (way in ('login', 'pin')),
  -- What to do instead, sent with a no.
  reply text check (reply in ('change_item', 'check_item', 'was_used', 'call_me')),
  -- When the money went with this yes. A yes is used once.
  used_at timestamptz,
  -- "Give it back later": the customer left their number, and the question waits without an end. The number is
  -- deleted 30 days after the money was sent or refused.
  promised_at timestamptz,
  send_to text check (char_length(send_to) between 1 and 20),
  unique (tenant_id, id),
  unique (order_id, id),
  unique (id, return_id),
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id) on delete cascade,
  foreign key (order_id, return_id) references public.order_returns (order_id, id) on delete cascade,
  foreign key (tenant_id, asked_by) references public.staff (tenant_id, id),
  foreign key (tenant_id, answered_by) references public.staff (tenant_id, id),
  constraint asks_about check (
    (cause = 'returned') = (return_id is not null)
    and (cause = 'returned') = (method is not null)
    and (cause = 'cancelled') = (reason is not null)
  ),
  constraint asks_answer check (
    (state in ('yes', 'no')) = (answered_by is not null)
    and (answered_by is null) = (answered_at is null)
    and (answered_by is null) = (way is null)
    and (reply is null or state = 'no')
  ),
  -- The second person is always another person.
  constraint asks_two_people check (answered_by <> asked_by),
  constraint asks_used check (used_at is null or state = 'yes'),
  -- A promise is about money of an order that is over; the yes to it is the sending itself.
  constraint asks_promise check (
    (promised_at is not null or send_to is null)
    and (promised_at is null or cause in ('returned', 'cancelled'))
    and (promised_at is null or state in ('waiting', 'yes', 'no'))
    and (promised_at is null or state <> 'waiting' or send_to is not null)
    and (promised_at is null or state <> 'yes' or used_at is not null)
  )
);

-- One open question at the counter for each order; a promise does not stand in the way of another item coming back.
create unique index asks_one_waiting on public.asks (order_id) where state = 'waiting' and promised_at is null;
-- One question for each return.
create unique index asks_return on public.asks (return_id) where return_id is not null;
-- What waits for the owner or the manager: read every few seconds.
create index asks_waiting on public.asks (tenant_id, asked_at) where state = 'waiting';
create index asks_tenant on public.asks (tenant_id, asked_at desc);
create index asks_order on public.asks (order_id);
create index asks_asked_by on public.asks (asked_by);
create index asks_answered_by on public.asks (answered_by) where answered_by is not null;

select private.apply_shop_rls('public.asks');
grant select, insert on public.asks to app_api, app_admin;
grant update (state, answered_by, answered_at, way, reply, used_at, promised_at, send_to) on public.asks to app_api;
grant update (send_to) on public.asks to app_admin;

-- ---------------------------------------------------------------------------------------------
-- The money: for which return, and with whose yes.
-- ---------------------------------------------------------------------------------------------
alter table public.order_payments
  drop constraint order_payments_cause_check,
  add constraint order_payments_cause_check check (cause in ('smaller_order', 'cancelled', 'returned')),
  add column return_id uuid,
  add column ask_id uuid,
  add constraint order_payments_return check ((cause is not distinct from 'returned') = (return_id is not null)),
  add constraint order_payments_ask check (ask_id is null or kind = 'give_back'),
  add constraint order_payments_return_fk foreign key (order_id, return_id)
    references public.order_returns (order_id, id) on delete cascade,
  add constraint order_payments_ask_fk foreign key (order_id, ask_id)
    references public.asks (order_id, id) on delete cascade,
  -- With both, the yes was for that very return.
  add constraint order_payments_ask_return_fk foreign key (ask_id, return_id) references public.asks (id, return_id);

-- A return pays once.
create unique index order_payments_return on public.order_payments (return_id) where return_id is not null;
create index order_payments_ask on public.order_payments (ask_id) where ask_id is not null;

alter table public.orders
  add column returned_amount integer not null default 0,
  add constraint orders_returned_within check (returned_amount between 0 and subtotal - discount),
  add constraint orders_returned_finished check (returned_amount = 0 or status = 'completed');

-- The nightly check, now with what came back.
drop function private.order_payment_differences(timestamptz);
create function private.order_payment_differences(p_since timestamptz)
returns table (tenant_id uuid, order_id uuid, paid_missing integer, refund_missing integer, returned_missing integer)
language sql
stable
set search_path = ''
as $$
  select o.tenant_id, o.id, o.paid_amount - coalesce(p.paid, 0), coalesce(o.refund_amount, 0) - coalesce(p.back, 0),
    o.returned_amount - coalesce(p.returned, 0)
  from public.orders o
  left join lateral (
    select
      sum(case when r.kind = 'payment' then r.amount when r.cause = 'smaller_order' then -r.amount else 0 end)::integer
        as paid,
      sum(case when r.cause = 'cancelled' then r.amount else 0 end)::integer as back,
      sum(case when r.cause = 'returned' then r.amount else 0 end)::integer as returned
    from public.order_payments r
    where r.order_id = o.id
  ) p on true
  where (o.placed_at >= p_since or o.last_step_at >= p_since)
    and (o.paid_amount <> coalesce(p.paid, 0) or coalesce(o.refund_amount, 0) <> coalesce(p.back, 0)
      or o.returned_amount <> coalesce(p.returned, 0))
$$;
revoke execute on function private.order_payment_differences(timestamptz) from public;
grant execute on function private.order_payment_differences(timestamptz) to app_admin;

-- An order that came back whole takes its stamp back, once.
create unique index stamp_entries_reversed on public.stamp_entries (order_id) where kind = 'reversed';

-- ---------------------------------------------------------------------------------------------
-- The owner's phone rings for a question, and the customer's phone says when money went back.
-- ---------------------------------------------------------------------------------------------
alter table public.push_outbox
  drop constraint push_outbox_kind_check,
  add constraint push_outbox_kind_check check (kind in (
    'order_status', 'owner_new_order', 'owner_payment', 'stamp_added', 'reward_ready', 'owner_ask', 'money_back'
  ));
