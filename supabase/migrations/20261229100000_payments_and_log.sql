-- Every payment on its own row, who did it, and the shop's activity log (T226, step 3 of Pro).
-- For every shop, Starter too: a shop that moves to Pro later already has its money history.
--
-- Facts (what decides what):
--   staff            one person who works in the shop. For now only the owner; staff logins add the others.
--   order_payments   one amount that came in or went back on one order: how, when and by whom. Add only.
--   order_events     gets who moved the order. shop_log keeps only what no other table keeps (a price before and
--                    after, an order's total before and after, a payment account): the Activity page reads the
--                    tables that already hold the rest, so no fact is saved twice.
--   orders.paid_amount and refund_amount stay as copies kept on purpose (lists and Home read thousands of
--                    orders); private.order_payment_differences() proves they match, here and every night.
--
-- The end of this file copies the money already taken into rows and stops, changing nothing, if a single order
-- does not match.
--
-- Rollback (if ever needed, a new migration, never an edit of this one):
--   drop table public.shop_log, public.order_payments; drop the two private functions on order payments;
--   alter table public.order_events drop column staff_id; put back order_events_by_check;
--   drop table public.staff; drop function private.owner_staff_id(); put back orders_check9 and
--   member_changes_tenant.

-- ---------------------------------------------------------------------------------------------
-- staff: the people of a shop. The owner's login is in tenant_members and their name on the login, so neither is
-- written here again.
-- ---------------------------------------------------------------------------------------------
create table public.staff (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  role text not null default 'owner' check (role in ('owner')),
  created_at timestamptz not null default now(),
  unique (tenant_id, id)
);

create unique index staff_one_owner on public.staff (tenant_id) where role = 'owner';

select private.apply_shop_rls('public.staff');
grant select on public.staff to app_api, app_admin;

-- The owner's row of the current shop, made the first time it is needed (a new shop, or one from before this).
create function private.owner_staff_id()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if private.current_tenant() is null then
    return null;
  end if;
  select id into v_id from public.staff where tenant_id = private.current_tenant() and role = 'owner';
  if v_id is null then
    insert into public.staff (tenant_id, role) values (private.current_tenant(), 'owner') on conflict do nothing;
    select id into v_id from public.staff where tenant_id = private.current_tenant() and role = 'owner';
  end if;
  return v_id;
end;
$$;
revoke execute on function private.owner_staff_id() from public;
grant execute on function private.owner_staff_id() to app_api, app_admin;

insert into public.staff (tenant_id, role) select id, 'owner' from public.tenants;

-- ---------------------------------------------------------------------------------------------
-- order_payments: add only. A mistake is a new row, never an edit. A resend after a bad connection is caught
-- before it gets here, by the request's own key (request_keys, T134).
-- ---------------------------------------------------------------------------------------------
alter table public.payment_proofs add constraint payment_proofs_tenant_id_id_key unique (tenant_id, id);

create table public.order_payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  order_id uuid not null,
  kind text not null check (kind in ('payment', 'give_back')),
  -- Why money went back: the order got smaller after it was paid, or it was cancelled.
  cause text check (cause in ('smaller_order', 'cancelled')),
  method text not null check (method in ('cash', 'cod', 'gcash', 'maya', 'bank', 'qr_ph')),
  amount integer not null check (amount > 0),
  -- The shop's account it went to or came from, when the customer picked one.
  account_id uuid,
  -- The payment photo that was approved for it; its reference number stays there.
  proof_id uuid,
  -- 'support' = Smart App PH in help mode. 'copied' = made from the order's own numbers, for money taken before
  -- this table (or by an older version of the app while this one goes live): its time is the best we know.
  by text not null check (by in ('staff', 'support', 'copied')),
  staff_id uuid,
  at timestamptz not null default now(),
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id) on delete cascade,
  -- No action, not restrict: deleting a whole shop removes both sides in one statement.
  foreign key (tenant_id, account_id) references public.payment_accounts (tenant_id, id),
  foreign key (tenant_id, proof_id) references public.payment_proofs (tenant_id, id) on delete set null (proof_id),
  foreign key (tenant_id, staff_id) references public.staff (tenant_id, id),
  constraint order_payments_cause check ((kind = 'give_back') = (cause is not null)),
  constraint order_payments_who check ((by = 'staff') = (staff_id is not null)),
  constraint order_payments_transfer check (
    (account_id is null and proof_id is null) or method in ('gcash', 'maya', 'bank', 'qr_ph')
  ),
  constraint order_payments_photo check (proof_id is null or kind = 'payment')
);

create index order_payments_order on public.order_payments (order_id, at);
create index order_payments_tenant on public.order_payments (tenant_id, at desc);
-- One photo pays once.
create unique index order_payments_proof on public.order_payments (proof_id) where proof_id is not null;
create index order_payments_account on public.order_payments (account_id) where account_id is not null;
create index order_payments_staff on public.order_payments (staff_id) where staff_id is not null;

select private.apply_shop_rls('public.order_payments');
grant select, insert on public.order_payments to app_api, app_admin;

-- A shop only adds what it does itself; 'copied' rows are ours.
drop policy shop_own on public.order_payments;
create policy shop_read on public.order_payments for select to app_api
  using (tenant_id = (select private.current_tenant()));
create policy shop_add on public.order_payments for insert to app_api
  with check (tenant_id = (select private.current_tenant()) and by <> 'copied');

-- Everything a customer paid goes back when an order is cancelled, also change that was still owed after an
-- edit made the order smaller. The old check stopped at the new, smaller total.
alter table public.orders drop constraint orders_check9;
alter table public.orders
  add constraint orders_refund_within_paid check (
    refund_amount is null or refund_amount <= greatest(total, paid_amount)
  );

-- ---------------------------------------------------------------------------------------------
-- Who moved an order. Empty on steps from before this (then it was the shop's one login), and on steps of
-- the customer, the system and Smart App PH support.
-- ---------------------------------------------------------------------------------------------
alter table public.order_events drop constraint order_events_by_check;
alter table public.order_events
  add constraint order_events_by_check check (by in ('customer', 'shop', 'support', 'system')),
  add column staff_id uuid,
  add constraint order_events_staff check (staff_id is null or by = 'shop'),
  add foreign key (tenant_id, staff_id) references public.staff (tenant_id, id);
create index order_events_staff_id on public.order_events (staff_id) where staff_id is not null;

-- ---------------------------------------------------------------------------------------------
-- shop_log: what people changed that no other table remembers. Add only. No customer details.
-- ---------------------------------------------------------------------------------------------
create table public.shop_log (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  at timestamptz not null default now(),
  by text not null check (by in ('staff', 'support')),
  staff_id uuid,
  action text not null check (action in (
    'order_changed', 'price_changed', 'item_sold_out', 'item_back',
    'account_added', 'account_changed', 'account_removed'
  )),
  order_id uuid,
  item_id uuid,
  -- What it was about, as it was called then ("Kanto Burger, Large", "GCash ending 4821").
  subject text check (char_length(subject) between 1 and 120),
  -- Centavos, for the actions that change an amount.
  amount_before integer check (amount_before >= 0),
  amount_after integer check (amount_after >= 0),
  foreign key (tenant_id, staff_id) references public.staff (tenant_id, id),
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id) on delete cascade,
  foreign key (tenant_id, item_id) references public.items (tenant_id, id) on delete set null (item_id),
  constraint shop_log_who check ((by = 'staff') = (staff_id is not null)),
  constraint shop_log_shape check (
    (action = 'order_changed') = (order_id is not null)
    and (action = 'order_changed') = (subject is null)
    and (action in ('order_changed', 'price_changed'))
      = (amount_before is not null and amount_after is not null)
    and (amount_before is null) = (amount_after is null)
    and (action <> 'price_changed' or amount_before <> amount_after)
    and (item_id is null or action in ('price_changed', 'item_sold_out', 'item_back'))
  )
);

create index shop_log_tenant on public.shop_log (tenant_id, at desc);
create index shop_log_order on public.shop_log (order_id) where order_id is not null;
create index shop_log_item on public.shop_log (item_id) where item_id is not null;
create index shop_log_staff on public.shop_log (staff_id) where staff_id is not null;

select private.apply_shop_rls('public.shop_log');
grant select, insert on public.shop_log to app_api;
-- Lines older than a year are removed by a nightly job.
grant select, insert, delete on public.shop_log to app_admin;

-- The Activity page reads each table's newest rows of one shop.
create index order_events_cancelled on public.order_events (tenant_id, at desc) where status = 'cancelled';
create index payment_proofs_decided on public.payment_proofs (tenant_id, decided_at desc)
  where decided_at is not null;
create index stamp_entries_by_hand on public.stamp_entries (tenant_id, created_at desc)
  where kind in ('given', 'removed', 'undone') or (kind = 'used' and order_id is null);
create index reward_claims_given on public.reward_claims (tenant_id, given_at desc) where given_at is not null;
create index member_changes_shop on public.member_changes (tenant_id, created_at desc);
drop index public.member_changes_tenant;

-- ---------------------------------------------------------------------------------------------
-- The check, and the copy of money taken before this table.
-- ---------------------------------------------------------------------------------------------

-- Orders placed or paid since a time whose own numbers do not equal the sum of their rows.
create function private.order_payment_differences(p_since timestamptz)
returns table (tenant_id uuid, order_id uuid, paid_missing integer, refund_missing integer)
language sql
stable
set search_path = ''
as $$
  select o.tenant_id, o.id, o.paid_amount - coalesce(p.paid, 0), coalesce(o.refund_amount, 0) - coalesce(p.back, 0)
  from public.orders o
  left join lateral (
    select
      sum(case when r.kind = 'payment' then r.amount when r.cause = 'smaller_order' then -r.amount else 0 end)::integer
        as paid,
      sum(case when r.cause = 'cancelled' then r.amount else 0 end)::integer as back
    from public.order_payments r
    where r.order_id = o.id
  ) p on true
  where (o.placed_at >= p_since or o.last_step_at >= p_since)
    and (o.paid_amount <> coalesce(p.paid, 0) or coalesce(o.refund_amount, 0) <> coalesce(p.back, 0))
$$;

-- Adds a 'copied' row for money an order has and its rows do not. The first part keeps the order's own way to
-- pay (and its approved photo), the rest the way the balance was paid; a refund goes back the same way.
-- Running it again adds nothing. Answers how many rows it added.
create function private.copy_order_payments(p_since timestamptz)
returns integer
language sql
volatile
set search_path = ''
as $$
  with missing as (
    select
      d.tenant_id, d.order_id, d.paid_missing, d.refund_missing,
      o.payment_method as first_method,
      coalesce(o.balance_method, o.payment_method) as rest_method,
      case when o.payment_method in ('gcash', 'maya', 'bank', 'qr_ph') then o.payment_account_id end as account_id,
      case when o.payment_method in ('gcash', 'maya', 'bank', 'qr_ph') then photo.id end as proof_id,
      -- What the first payment was, when the rest came another time.
      case when o.balance_method is not null and o.downpayment > 0 and o.downpayment < o.paid_amount
        then o.downpayment else o.paid_amount end as first_part,
      exists (select 1 from public.order_payments r where r.order_id = o.id and r.kind = 'payment') as started,
      coalesce(
        photo.decided_at,
        case when o.status = 'completed' and o.source = 'storefront' then o.last_step_at else o.placed_at end
      ) as first_at,
      case when o.status = 'completed' then o.last_step_at else o.placed_at end as rest_at,
      o.refunded_at
    from private.order_payment_differences(p_since) d
    join public.orders o on o.id = d.order_id
    left join lateral (
      select x.id, x.decided_at from public.payment_proofs x
      where x.order_id = o.id and x.status = 'approved'
        and not exists (select 1 from public.order_payments r where r.proof_id = x.id)
      order by x.decided_at
      limit 1
    ) photo on true
  ),
  parts as (
    -- Nothing written yet: the first payment, then the rest.
    select tenant_id, order_id, 'payment' as kind, null::text as cause, first_method as method,
      least(first_part, paid_missing) as amount, account_id, proof_id, first_at as at
    from missing where paid_missing > 0 and not started
    union all
    select tenant_id, order_id, 'payment', null, rest_method, paid_missing - first_part, null, null,
      greatest(first_at, rest_at)
    from missing where not started and paid_missing > first_part
    union all
    -- Some rows are there: what is missing came last.
    select tenant_id, order_id, 'payment', null, rest_method, paid_missing, null, null, greatest(first_at, rest_at)
    from missing where paid_missing > 0 and started
    union all
    select tenant_id, order_id, 'give_back', 'cancelled', first_method, least(first_part, refund_missing),
      account_id, null, refunded_at
    from missing where refund_missing > 0
    union all
    select tenant_id, order_id, 'give_back', 'cancelled', rest_method, refund_missing - first_part, null, null,
      refunded_at
    from missing where refund_missing > first_part
  ),
  added as (
    insert into public.order_payments (tenant_id, order_id, kind, cause, method, amount, account_id, proof_id, by, at)
    select tenant_id, order_id, kind, cause, method, amount, account_id, proof_id, 'copied', at
    from parts
    returning 1
  )
  select count(*)::integer from added
$$;

revoke execute on function private.order_payment_differences(timestamptz) from public;
revoke execute on function private.copy_order_payments(timestamptz) from public;
grant execute on function private.order_payment_differences(timestamptz) to app_admin;
grant execute on function private.copy_order_payments(timestamptz) to app_admin;

select private.copy_order_payments('-infinity');

do $$
declare
  v_count integer;
begin
  select count(*) into v_count from private.order_payment_differences('-infinity');
  if v_count > 0 then
    raise exception 'order_payments: % orders do not match their payments, nothing was changed', v_count;
  end if;
end;
$$;
