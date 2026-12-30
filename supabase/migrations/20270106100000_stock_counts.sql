-- Stock counts (T235, step 9 of Pro): how many of each size can still be sold, and every change to that number.
--
-- Facts (what decides what):
--   stock_units     one row for each size (item_variants) the shop counts. `available` is what can still be sold: what is on
--                   the shelf, less what open orders still have to take from it. A size without a row was never counted and
--                   sells as before. `counting` false keeps the row and its history while the shop does not count it.
--   stock_moves     why the number changed: one row each, add only. `available` is always the sum of its `delta`s (the
--                   nightly check compares them); it is kept beside them so two phones can be stopped at the last one with
--                   one row lock instead of adding up a year of sales.
--
-- Worked out, never saved: what is on the shelf (available + what open orders hold), how many a full shelf has (the highest
-- number after the last deliveries), how fast it sells (order_lines), and what to buy.
--
-- An order takes its items when it is placed, also a booking for later, so nobody can buy what is promised already. It gives
-- them back when it is cancelled or expires. What an order has taken is the sum of its own moves, so settling it again
-- changes nothing.
--
-- Locks: settling an order takes the shop's stock lock shared and then its sizes in the order of their ids; a count takes the
-- shop's lock alone. So a first count sees every order that is being placed, and orders never wait for each other unless they
-- sell the same size. Stock is the last thing an order takes, so the two can never wait for each other in a circle.
--
-- Safe with the API that runs before this one: it writes none of these tables, and nothing is counted yet.
--
-- To undo (a new migration): drop function private.settle_stock, private.count_stock, private.add_stock,
--   private.stop_stock, private.stock_held, private.stock_differences; drop table public.stock_moves, public.stock_units.

create table public.stock_units (
  variant_id uuid primary key,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  counting boolean not null default true,
  -- Below zero: sold anyway (the owner's yes, or a sale made without internet). The next count puts it right.
  available integer not null default 0,
  unique (tenant_id, variant_id),
  foreign key (tenant_id, variant_id) references public.item_variants (tenant_id, id) on delete cascade
);

create table public.stock_moves (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  variant_id uuid not null,
  kind text not null check (kind in ('sold', 'put_back', 'received', 'started', 'counted', 'corrected')),
  delta integer not null,
  available_after integer not null,
  order_id uuid,
  -- Who did it by hand. An order's own moves have nobody: its events already say who.
  by text check (by in ('staff', 'support')),
  staff_id uuid,
  at timestamptz not null default clock_timestamp(),
  unique (tenant_id, id),
  foreign key (tenant_id, variant_id) references public.stock_units (tenant_id, variant_id) on delete cascade,
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id) on delete cascade,
  foreign key (tenant_id, staff_id) references public.staff (tenant_id, id),
  constraint stock_moves_order check ((kind in ('sold', 'put_back')) = (order_id is not null)),
  constraint stock_moves_who check (
    (order_id is null) = (by is not null)
    and (by is not distinct from 'staff') = (staff_id is not null)
  ),
  -- 'started' is the first count, or the first after nobody counted for a while: a difference there says nothing.
  -- A count that was right already is worth keeping: it says that somebody looked.
  constraint stock_moves_delta check (
    (kind = 'sold' and delta < 0) or (kind in ('put_back', 'received', 'corrected') and delta > 0) or kind in ('started', 'counted')
  )
);
create index stock_moves_unit on public.stock_moves (tenant_id, variant_id, at desc);
create index stock_moves_order on public.stock_moves (order_id) where order_id is not null;
create index stock_moves_staff on public.stock_moves (staff_id) where staff_id is not null;
-- What people did by hand: Activity, and the last deliveries of each size.
create index stock_moves_by_hand on public.stock_moves (tenant_id, at desc) where by is not null;

select private.apply_shop_rls('public.stock_units');
select private.apply_shop_rls('public.stock_moves');
grant select, insert on public.stock_units, public.stock_moves to app_api, app_admin;
grant update (counting, available) on public.stock_units to app_api, app_admin;

-- ---------------------------------------------------------------------------------------------
-- One order.
-- ---------------------------------------------------------------------------------------------

-- Makes the moves of an order equal to its lines as they are now: call it after they were written or changed, and after it
-- was cancelled or expired (it then gives everything back). p_gone: what was used up already and does not go back, 'made'
-- (the ticked lines), 'all', or 'none'.
-- Answers the sizes that are short because of this order. The caller decides: undo everything, or sell them anyway.
-- p_pro false (the shop went back to Starter): nothing is counted any more, and what this order sells needs a new count.
-- p_sold_at: when a sale made without internet left the shelf. A size counted by hand after that moment is skipped, because
-- that count saw the shelf without it already.
create function private.settle_stock(
  p_order uuid, p_pro boolean, p_gone text default 'none', p_sold_at timestamptz default null)
returns table (variant_id uuid, available integer)
language plpgsql
volatile
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_tenant uuid := private.current_tenant();
  v_open boolean;
  r record;
  v_after integer;
begin
  if p_gone not in ('none', 'made', 'all') then
    raise exception 'p_gone is none, made or all' using errcode = '22023';
  end if;
  if not p_pro then
    update public.stock_units u set counting = false
    where u.tenant_id = v_tenant and u.counting
      and u.variant_id in (select l.variant_id from public.order_lines l where l.tenant_id = v_tenant and l.order_id = p_order);
    return;
  end if;
  perform pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('stock:' || v_tenant::text, 0));
  select o.status not in ('cancelled', 'expired') into v_open
  from public.orders o where o.tenant_id = v_tenant and o.id = p_order;
  if v_open is null then
    raise exception 'no such order' using errcode = 'P0002';
  end if;
  -- Every size of the order, before and now, held in one order of ids.
  perform 1 from public.stock_units u
  where u.tenant_id = v_tenant and u.counting and u.variant_id in (
    select l.variant_id from public.order_lines l where l.tenant_id = v_tenant and l.order_id = p_order
    union
    select m.variant_id from public.stock_moves m where m.tenant_id = v_tenant and m.order_id = p_order
  )
  order by u.variant_id
  for update;
  for r in
    select u.variant_id, coalesce(w.qty, 0) - coalesce(t.qty, 0) as need
    from public.stock_units u
    left join (
      select l.variant_id, sum(l.qty)::integer as qty
      from public.order_lines l
      where l.tenant_id = v_tenant and l.order_id = p_order
        and (v_open or p_gone = 'all' or (p_gone = 'made' and l.made_at is not null))
      group by l.variant_id
    ) w on w.variant_id = u.variant_id
    left join (
      select m.variant_id, -sum(m.delta)::integer as qty
      from public.stock_moves m
      where m.tenant_id = v_tenant and m.order_id = p_order
      group by m.variant_id
    ) t on t.variant_id = u.variant_id
    where u.tenant_id = v_tenant and u.counting and coalesce(w.qty, 0) <> coalesce(t.qty, 0)
    order by u.variant_id
  loop
    -- A cancelled order never takes more: a size counted again after it was closed has no moves of it.
    continue when r.need > 0 and not v_open;
    continue when p_sold_at is not null and exists (
      select 1 from public.stock_moves c
      where c.tenant_id = v_tenant and c.variant_id = r.variant_id and c.kind in ('started', 'counted') and c.at > p_sold_at);
    update public.stock_units u set available = u.available - r.need
    where u.tenant_id = v_tenant and u.variant_id = r.variant_id
    returning u.available into v_after;
    insert into public.stock_moves (tenant_id, variant_id, kind, delta, available_after, order_id)
    values (v_tenant, r.variant_id, case when r.need > 0 then 'sold' else 'put_back' end, -r.need, v_after, p_order);
    if r.need > 0 and v_after < 0 then
      variant_id := r.variant_id;
      available := v_after;
      return next;
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- What people do by hand.
-- ---------------------------------------------------------------------------------------------

-- How many of a size open orders still have to take from the shelf: a line that is not made yet. Once an order is ready its
-- items are off the shelf.
create function private.stock_held(p_variant uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(l.qty), 0)::integer
  from public.order_lines l
  join public.orders o on o.tenant_id = l.tenant_id and o.id = l.order_id
  where l.tenant_id = private.current_tenant() and l.variant_id = p_variant and l.made_at is null
    and o.status in ('placed', 'preparing')
$$;

-- "I counted it": p_shelf is what is on the shelf now. p_seen is the shelf number the person was shown (empty for a first
-- count); when a sale changed it since, nothing is saved and the answer is empty, so they look once more.
-- p_at: one moment for everything that was counted together, so Activity says it in one line.
create function private.count_stock(p_variant uuid, p_shelf integer, p_seen integer, p_by text, p_staff uuid, p_at timestamptz)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_tenant uuid := private.current_tenant();
  v_counting boolean;
  v_now integer;
  v_held integer;
  v_target integer;
  r record;
begin
  if p_shelf < 0 then
    raise exception 'a shelf never holds less than nothing' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('stock:' || v_tenant::text, 0));
  insert into public.stock_units (tenant_id, variant_id, counting) values (v_tenant, p_variant, false)
  on conflict do nothing;
  select u.counting, u.available into v_counting, v_now
  from public.stock_units u where u.tenant_id = v_tenant and u.variant_id = p_variant for update;
  if not found then
    raise exception 'no such size' using errcode = 'P0002';
  end if;
  v_held := private.stock_held(p_variant);
  if v_counting and v_now + v_held is distinct from p_seen then
    return null;
  end if;
  if not v_counting then
    -- Orders that came in while nobody counted: written down now, so a cancel or an edit gives back the right number.
    for r in
      select o.id, coalesce(l.qty, 0) + coalesce(m.delta, 0) as need
      from public.orders o
      left join lateral (
        select sum(x.qty)::integer as qty from public.order_lines x
        where x.tenant_id = v_tenant and x.order_id = o.id and x.variant_id = p_variant
      ) l on true
      left join lateral (
        select sum(x.delta)::integer as delta from public.stock_moves x
        where x.tenant_id = v_tenant and x.order_id = o.id and x.variant_id = p_variant
      ) m on true
      where o.tenant_id = v_tenant and o.status in ('placed', 'preparing', 'ready', 'out_for_delivery')
        and coalesce(l.qty, 0) + coalesce(m.delta, 0) <> 0
      order by o.placed_at, o.id
    loop
      v_now := v_now - r.need;
      insert into public.stock_moves (tenant_id, variant_id, kind, delta, available_after, order_id)
      values (v_tenant, p_variant, case when r.need > 0 then 'sold' else 'put_back' end, -r.need, v_now, r.id);
    end loop;
  end if;
  v_target := p_shelf - v_held;
  insert into public.stock_moves (tenant_id, variant_id, kind, delta, available_after, by, staff_id, at)
  values (v_tenant, p_variant, case when v_counting then 'counted' else 'started' end, v_target - v_now, v_target, p_by, p_staff, p_at);
  update public.stock_units u set available = v_target, counting = true
  where u.tenant_id = v_tenant and u.variant_id = p_variant;
  return v_target;
end;
$$;

-- "New stock came". A shelf that was sold below empty was wrong before: it is put at empty first, so what came is all there.
-- Empty when the size is not counted.
create function private.add_stock(p_variant uuid, p_qty integer, p_by text, p_staff uuid)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_tenant uuid := private.current_tenant();
  v_now integer;
  v_short integer;
begin
  if p_qty < 1 then
    raise exception 'qty must be positive' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock_shared(pg_catalog.hashtextextended('stock:' || v_tenant::text, 0));
  select u.available into v_now
  from public.stock_units u where u.tenant_id = v_tenant and u.variant_id = p_variant and u.counting for update;
  if not found then
    return null;
  end if;
  v_short := -(v_now + private.stock_held(p_variant));
  if v_short > 0 then
    v_now := v_now + v_short;
    insert into public.stock_moves (tenant_id, variant_id, kind, delta, available_after, by, staff_id)
    values (v_tenant, p_variant, 'corrected', v_short, v_now, p_by, p_staff);
  end if;
  v_now := v_now + p_qty;
  insert into public.stock_moves (tenant_id, variant_id, kind, delta, available_after, by, staff_id)
  values (v_tenant, p_variant, 'received', p_qty, v_now, p_by, p_staff);
  update public.stock_units u set available = v_now where u.tenant_id = v_tenant and u.variant_id = p_variant;
  return v_now;
end;
$$;

-- Not counted any more: these sizes sell like before, and their history stays.
create function private.stop_stock(p_variants uuid[])
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('stock:' || private.current_tenant()::text, 0));
  update public.stock_units u set counting = false
  where u.tenant_id = private.current_tenant() and u.counting and u.variant_id = any (p_variants);
end;
$$;

-- Sizes whose number is not the sum of its moves: a bug, told to the founder at night.
create function private.stock_differences()
returns table (tenant_id uuid, variant_id uuid, off integer)
language sql
stable
set search_path = ''
as $$
  select u.tenant_id, u.variant_id, (u.available - coalesce(m.total, 0))::integer
  from public.stock_units u
  left join lateral (
    select sum(x.delta) as total from public.stock_moves x
    where x.tenant_id = u.tenant_id and x.variant_id = u.variant_id
  ) m on true
  where u.available <> coalesce(m.total, 0)
$$;

revoke execute on function private.settle_stock(uuid, boolean, text, timestamptz) from public;
revoke execute on function private.stock_held(uuid) from public;
revoke execute on function private.count_stock(uuid, integer, integer, text, uuid, timestamptz) from public;
revoke execute on function private.add_stock(uuid, integer, text, uuid) from public;
revoke execute on function private.stop_stock(uuid[]) from public;
revoke execute on function private.stock_differences() from public;
grant execute on function private.settle_stock(uuid, boolean, text, timestamptz) to app_api, app_admin;
grant execute on function private.stock_held(uuid) to app_api, app_admin;
grant execute on function private.count_stock(uuid, integer, integer, text, uuid, timestamptz) to app_api;
grant execute on function private.add_stock(uuid, integer, text, uuid) to app_api;
grant execute on function private.stop_stock(uuid[]) to app_api;
grant execute on function private.stock_differences() to app_admin;
