-- Big-money questions ring on a manager's phone (T246).
--
-- Until now a push address belonged to a customer or to the owner's email login. A manager has no email login, only a
-- PIN on their own work phone, so the address can also belong to that phone. Who is on it, what their job is and
-- whether the phone was logged out are never copied here: they are read from shop_devices and staff when it rings, so
-- a manager who left or changed jobs stops hearing at once.
alter table public.push_subscriptions
  add column device_id uuid,
  add constraint push_subscriptions_device_fkey foreign key (tenant_id, device_id)
    references public.shop_devices (tenant_id, id) on delete cascade,
  -- A customer's phone, an owner's device or a team phone: one of them, or none (a guest).
  drop constraint push_subscriptions_owner_or_customer,
  add constraint push_subscriptions_one_holder check (num_nonnulls(user_id, member_id, device_id) <= 1);

create index push_subscriptions_device on public.push_subscriptions (tenant_id, device_id) where device_id is not null;
