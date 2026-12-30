-- Points (T240, step 10a of Pro): a shop has stamps or points, never both.
--
-- Facts (what decides what):
--   stamp_cards    one card for each shop, as before. `unit` says what it counts. Its stamps_needed and reward_* columns stay
--                  the STAMP card's own while the shop has points, so going back to stamps brings that card back unchanged.
--                  pesos_per_point: 1 point for every so many pesos of what the customer really pays for the items.
--                  points_per_stamp: what one stamp was worth when the shop changed over; the same rate is used the other way,
--                  and for anything written in the old unit that comes back later (a cancelled order's stamps).
--   point_prizes   the prizes of a points shop. One that is taken off keeps its row (off_at), because orders point at it.
--   stamp_entries  still one book, add only. A balance is still the sum of its deltas, whatever the unit: changing over writes
--                  one `converted` entry for each member with the difference, so nothing old is touched. `unit` says what an
--                  entry was counted in, for the member's history.
--   orders.prize_id  which points prize the order used. A stamp card has one prize, so there it stays empty.
--
-- Worked out, never saved: a member's points, which prizes they can use, and what an order will earn.
--
-- Locks: a change of points locks the member first and the card after it. Changing over locks every member of the shop, then
-- the card. Whoever holds a member can therefore trust the unit it reads after that lock.
--
-- Safe with the API that runs before this one: every new column has a default that means stamps.
--
-- To undo (a new migration): every shop back to stamps first (private.convert_loyalty), then drop function
--   private.convert_loyalty; alter table public.orders drop column prize_id; drop table public.point_prizes; drop column unit
--   from stamp_entries and stamp_cards, and pesos_per_point and points_per_stamp from stamp_cards; put back the old checks and
--   the old index stamp_entries_reversed of 20270101100000.

alter table public.stamp_cards
  add column unit text not null default 'stamp' constraint stamp_cards_unit check (unit in ('stamp', 'point')),
  add column pesos_per_point integer
    constraint stamp_cards_pesos_per_point check (pesos_per_point between 1 and 1000),
  add column points_per_stamp integer not null default 10
    constraint stamp_cards_points_per_stamp check (points_per_stamp between 1 and 100),
  add constraint stamp_cards_points check (unit = 'stamp' or pesos_per_point is not null);

create table public.point_prizes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  points integer not null check (points between 1 and 5000),
  kind text not null check (kind in ('discount', 'free_item')),
  -- Centavos off (discount only).
  amount integer check (amount between 1 and 100000000),
  item_id uuid,
  variant_id uuid,
  title text not null check (char_length(title) between 1 and 60),
  -- Taken off by the owner: no member can pick it, but orders that used it still name it.
  off_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tenant_id, id),
  -- item_is_reward (M10): the item and the size stay while a prize gives them away. Taking the prize off frees both.
  constraint point_prizes_item_fk foreign key (tenant_id, item_id)
    references public.items (tenant_id, id) on delete restrict,
  constraint point_prizes_variant_fk foreign key (tenant_id, item_id, variant_id)
    references public.item_variants (tenant_id, item_id, id) on delete restrict,
  constraint point_prizes_discount check ((kind = 'discount') = (amount is not null)),
  constraint point_prizes_item check (
    (item_id is null) = (variant_id is null)
    and case when kind = 'free_item' and off_at is null then item_id is not null else item_id is null end
  )
);

-- Two prizes never need the same number, so the bar on the card has one mark for each.
create unique index point_prizes_points on public.point_prizes (tenant_id, points) where off_at is null;
create index point_prizes_item on public.point_prizes (item_id) where item_id is not null;
create index point_prizes_variant on public.point_prizes (variant_id) where variant_id is not null;

select private.apply_shop_rls('public.point_prizes');
grant select, insert, update (points, kind, amount, item_id, variant_id, title, off_at) on public.point_prizes to app_api;
grant select, insert, update, delete on public.point_prizes to app_admin;

alter table public.stamp_entries
  add column unit text not null default 'stamp' constraint stamp_entries_unit check (unit in ('stamp', 'point')),
  drop constraint stamp_entries_delta_check,
  add constraint stamp_entries_delta_check check (
    delta <> 0
    and case when unit = 'stamp' and kind <> 'converted' then delta between -50 and 50
      else delta between -10000000 and 10000000 end
  ),
  drop constraint stamp_entries_kind_check,
  add constraint stamp_entries_kind_check check (
    kind in ('welcome', 'earned', 'used', 'claimed', 'returned', 'reversed', 'given', 'removed', 'undone', 'converted')
  );

-- Points can go back in parts, one for each time money was given back; a stamp goes back whole, once.
drop index public.stamp_entries_reversed;
create unique index stamp_entries_reversed on public.stamp_entries (order_id) where kind = 'reversed' and unit = 'stamp';

alter table public.orders
  add column prize_id uuid,
  add constraint orders_prize_fk foreign key (tenant_id, prize_id) references public.point_prizes (tenant_id, id);
create index orders_prize on public.orders (prize_id) where prize_id is not null;

-- Changes the shop over to points or back to stamps, with every member's balance. One stamp is worth p_rate points; going back,
-- the points that don't fill a stamp are rounded up, so nobody loses one. Returns how many members changed.
create function private.convert_loyalty(p_to text, p_pesos integer, p_rate integer)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_shop uuid := private.current_tenant();
  v_from text;
  v_rate integer;
  v_changed integer;
begin
  perform 1 from public.members m where m.tenant_id = v_shop order by m.id for update;
  select c.unit, c.points_per_stamp into v_from, v_rate
    from public.stamp_cards c where c.tenant_id = v_shop for update;
  if not found then
    raise exception 'no card' using errcode = 'P0002';
  end if;
  if v_from = p_to then
    return 0;
  end if;
  if p_to = 'point' then
    v_rate := p_rate;
  end if;

  insert into public.stamp_entries (tenant_id, member_id, kind, delta, unit)
  select v_shop, b.member_id, 'converted', b.next - b.balance, p_to
    from (
      select e.member_id, sum(e.delta)::integer as balance,
        case when p_to = 'point' then sum(e.delta)::integer * v_rate
          else ceil(sum(e.delta)::numeric / v_rate)::integer end as next
        from public.stamp_entries e
       where e.tenant_id = v_shop
       group by e.member_id
    ) b
   where b.balance > 0 and b.next <> b.balance;
  get diagnostics v_changed = row_count;

  update public.stamp_cards c
     set unit = p_to,
         points_per_stamp = v_rate,
         pesos_per_point = coalesce(p_pesos, c.pesos_per_point),
         updated_at = now()
   where c.tenant_id = v_shop;
  return v_changed;
end;
$$;

revoke execute on function private.convert_loyalty(text, integer, integer) from public;
grant execute on function private.convert_loyalty(text, integer, integer) to app_api, app_admin;
