-- Downpayment (T195): a shop can ask for part of the money ahead on orders booked for later (catering,
-- cakes). Additive only: two columns on shop_settings and two on orders, all empty by default, so every shop
-- stays on full payment until its owner turns it on.
-- RLS: both tables already have shop_own and shop_admin (private.apply_shop_rls), and their table-level
-- grants cover the new columns, so no policy or grant changes here.
--
-- Rollback (if ever needed, a new migration, never an edit of this one):
--   alter table public.orders drop column downpayment, drop column balance_method;
--   alter table public.shop_settings drop constraint shop_settings_downpayment_shape,
--     drop column downpayment_kind, drop column downpayment_value;

alter table public.shop_settings
  -- Off when both are empty. 'percent' = 5 to 95 of the total, 'amount' = centavos, at least one peso.
  add column downpayment_kind text check (downpayment_kind in ('percent', 'amount')),
  add column downpayment_value integer,
  add constraint shop_settings_downpayment_shape check (
    (downpayment_kind is null and downpayment_value is null)
    or (downpayment_kind = 'percent' and downpayment_value is not null and downpayment_value between 5 and 95)
    or (downpayment_kind = 'amount' and downpayment_value is not null and downpayment_value >= 100)
  );

alter table public.orders
  -- Centavos the customer sends ahead, saved when the order is made so a later change in Settings never
  -- moves it. For an order the owner takes, the first part that was paid. Empty = paid in one go.
  add column downpayment integer check (downpayment > 0),
  -- How the rest was paid. payment_method stays the way the first part came in.
  add column balance_method text
    check (balance_method in ('cash', 'cod', 'gcash', 'maya', 'bank', 'qr_ph'));
