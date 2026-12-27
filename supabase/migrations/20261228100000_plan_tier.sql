-- Starter and Pro (T225): which plan a shop is on, what it pays for each, and a planned move back to Starter.
-- Additive: every shop stays on Starter and nothing changes for it. Pro is opened per shop by Super Admin, or
-- by the owner's own payment on a test shop, until Pro is sold (PLAN_CATALOG in packages/core).
-- RLS: both tables already have their policies; the owner's role gets only the two "next" columns, so an owner
-- can plan a move down but never a move up, a price or a date. A payment an owner sends is still only a request.
--
-- Facts (what decides what): the shop decides its plan, its two promised prices and its planned move. The
-- payment decides the plan it bought, the days it paid for and the Starter money taken off it.
--
-- Rollback (if ever needed, a new migration, never an edit of this one), once no shop is on Pro:
--   alter table public.tenants drop column plan_tier, drop column pro_price_monthly, drop column next_tier,
--     drop column next_tier_from;
--   alter table public.plan_payments drop column tier, drop column credit, drop column covers_from,
--     drop column tier_before;
--   and put back plan_payments_send and shop_activity_kind_check as they were.

alter table public.tenants
  add column plan_tier text not null default 'starter'
    check (plan_tier in ('starter', 'pro', 'business')),
  -- The Pro price this shop was promised (centavos), kept from its first day on Pro. price_monthly stays the
  -- Starter price it signed up at, so going back never costs more than before.
  add column pro_price_monthly integer check (pro_price_monthly >= 100),
  -- A planned move down: the plan and its first day. The day is kept, not worked out from paid_until, because
  -- paying for the next Starter month moves paid_until and must never make Pro longer.
  add column next_tier text check (next_tier in ('starter', 'pro', 'business')),
  add column next_tier_from date,
  add constraint tenants_pro_has_price check (plan_tier <> 'pro' or pro_price_monthly is not null),
  add constraint tenants_next_tier_whole check ((next_tier is null) = (next_tier_from is null)),
  -- Only one way down exists today: Pro back to Starter.
  add constraint tenants_next_tier_down check (next_tier is null or (next_tier = 'starter' and plan_tier = 'pro'));

grant update (next_tier, next_tier_from) on public.tenants to app_api;

alter table public.plan_payments
  -- The plan this payment is for. Payments before Pro were all for Starter.
  add column tier text not null default 'starter' check (tier in ('starter', 'pro', 'business')),
  -- Centavos of paid Starter days not used yet, taken off a move to Pro. amount is what was really sent.
  add column credit integer not null default 0 check (credit >= 0),
  -- The day this payment counts on from (covers_until is its last day). Kept because extra days, a trial or a
  -- pause can sit between two payments; with it the unused days of each payment have their true price.
  add column covers_from date,
  -- Set when the payment moved the shop to another plan: the plan before, so Undo and Void can put it back.
  add column tier_before text check (tier_before in ('starter', 'pro', 'business')),
  add constraint plan_payments_credit_on_move check (credit = 0 or tier <> 'starter'),
  add constraint plan_payments_covers check (covers_from is null or covers_from <= covers_until),
  add constraint plan_payments_moved check (
    tier_before is null or (tier_before <> tier and status in ('approved', 'voided'))
  );

-- Payments from before this file: a month payment that ends on a day started that many months earlier.
update public.plan_payments
  set covers_from = coalesce(
    case when paid_until_before + make_interval(months => months) = covers_until then paid_until_before end,
    (covers_until - make_interval(months => months))::date
  );

-- An owner's payment is a request: pending, never recorded by us, never one that already moved the plan.
drop policy plan_payments_send on public.plan_payments;
create policy plan_payments_send on public.plan_payments
  for insert to app_api
  with check (
    tenant_id = (select private.current_tenant())
    and status = 'pending' and recorded_by is null and tier_before is null
  );

alter table public.shop_activity drop constraint shop_activity_kind_check;
alter table public.shop_activity
  add constraint shop_activity_kind_check check (kind in (
    'signed_up', 'asked', 'approved', 'payment_sent', 'payment_approved', 'payment_rejected',
    'payment_recorded', 'payment_undone', 'reminder', 'extra_days', 'support', 'closed', 'reopened',
    'created_by_admin', 'not_yet', 'payment_voided', 'close_cancelled',
    'moved_to_pro', 'starter_planned', 'kept_pro', 'back_to_starter'
  ));
