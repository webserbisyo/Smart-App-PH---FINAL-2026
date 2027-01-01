-- A shop can change its own link, <slug>.webserbisyo.com (T263).
--
-- 1. tenant_old_slugs: every link a shop had before. An old link keeps opening its shop (printed QR codes never
--    break) and nobody else can take it. Which link is the shop's now stays one fact: tenants.slug.
-- 2. tenants.slug_changed_at: when the owner last changed the link of a shop that was already live. The next
--    change is 30 days later; before going live there is no wait.
-- 3. private.change_shop_link: the only way to change a link, so the old one is always kept in the same step.
--    The API may not update tenants.slug by itself.
-- 4. private.tenant_by_slug and private.slug_is_free know the old links.
-- 5. Both activity books may say that the link changed.
--
-- To go back: drop change_shop_link and tenant_old_slugs, drop the column, and put back the two functions and the
-- two checks as they were (20261202100000, 20261117100000, 20270109100000, 20261228100000).

-- ---------------------------------------------------------------------------------------------
-- 1. Links a shop had before
-- ---------------------------------------------------------------------------------------------
create table public.tenant_old_slugs (
  slug text primary key
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 40),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  replaced_at timestamptz not null default now()
);
create index tenant_old_slugs_tenant on public.tenant_old_slugs (tenant_id, replaced_at desc);

select private.apply_shop_rls('public.tenant_old_slugs');
-- Written only by change_shop_link below.
grant select on public.tenant_old_slugs to app_api, app_admin;

-- ---------------------------------------------------------------------------------------------
-- 2. The 30-day wait
-- ---------------------------------------------------------------------------------------------
alter table public.tenants add column slug_changed_at timestamptz;

-- ---------------------------------------------------------------------------------------------
-- 3. Changing it
-- ---------------------------------------------------------------------------------------------
-- The request's shop takes a new link. p_limited is the owner's own change: at most once in 30 days once the shop
-- has gone live, and at most 10 old links. Super Admin (and help mode) passes false.
-- Answers the link it had; the same link again changes nothing.
create function private.change_shop_link(p_slug text, p_limited boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shop public.tenants%rowtype;
  v_own_old boolean;
begin
  -- Two shops never trade links in the same moment: one change at a time.
  perform pg_advisory_xact_lock(hashtextextended('shop-link', 0));
  select * into v_shop from public.tenants where id = private.current_tenant() for update;
  if not found then
    raise exception 'no such shop' using errcode = 'P0002';
  end if;
  if v_shop.slug = p_slug then
    return v_shop.slug;
  end if;
  -- The sample shops' pages and pictures are built under their own links.
  if v_shop.is_demo then
    raise exception 'a sample shop keeps its link' using hint = 'not_allowed';
  end if;

  v_own_old := exists (
    select 1 from public.tenant_old_slugs o where o.slug = p_slug and o.tenant_id = v_shop.id
  );
  if not v_own_old and not private.slug_is_free(p_slug) then
    raise exception 'link taken' using hint = 'slug_taken';
  end if;
  if p_limited then
    if v_shop.live_at is not null and v_shop.slug_changed_at > now() - interval '30 days' then
      raise exception 'changed lately' using hint = 'link_wait';
    end if;
    if not v_own_old
      and (select count(*) from public.tenant_old_slugs o where o.tenant_id = v_shop.id) >= 10 then
      raise exception 'too many old links' using hint = 'link_full';
    end if;
  end if;

  delete from public.tenant_old_slugs where slug = p_slug and tenant_id = v_shop.id;
  update public.tenants
  set slug = p_slug,
      slug_changed_at = case when p_limited and live_at is not null then now() else slug_changed_at end,
      updated_at = now()
  where id = v_shop.id;
  insert into public.tenant_old_slugs (slug, tenant_id) values (v_shop.slug, v_shop.id);
  return v_shop.slug;
end
$$;

revoke execute on function private.change_shop_link(text, boolean) from public;
grant execute on function private.change_shop_link(text, boolean) to app_api, app_admin;

-- ---------------------------------------------------------------------------------------------
-- 4. Finding a shop, and is a link free
-- ---------------------------------------------------------------------------------------------
-- The same rule for who is open as 20261202100000_prelaunch_audit.sql; an old link finds its shop too.
create or replace function private.tenant_by_slug(p_slug text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id
  from public.tenants t
  where t.id = coalesce(
      (select now_at.id from public.tenants now_at where now_at.slug = lower(p_slug)),
      (select o.tenant_id from public.tenant_old_slugs o where o.slug = lower(p_slug))
    )
    and (t.stage = 'live' or t.is_demo)
    and (t.closes_on is null or t.closes_on >= (now() at time zone 'Asia/Manila')::date)
$$;

create or replace function private.slug_is_free(p_slug text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.tenants t where t.slug = lower(p_slug))
     and not exists (select 1 from public.reserved_slugs r where r.slug = lower(p_slug))
     and not exists (select 1 from public.tenant_old_slugs o where o.slug = lower(p_slug))
$$;

-- create or replace keeps the grants; restated so this file reads on its own.
revoke execute on function private.tenant_by_slug(text) from public;
revoke execute on function private.slug_is_free(text) from public;
grant execute on function private.tenant_by_slug(text) to app_api;
grant execute on function private.slug_is_free(text) to app_api;

-- ---------------------------------------------------------------------------------------------
-- 5. The activity books
-- ---------------------------------------------------------------------------------------------
alter table public.shop_log
  drop constraint shop_log_action_check,
  add constraint shop_log_action_check check (action in (
    'order_changed', 'price_changed', 'item_sold_out', 'item_back',
    'account_added', 'account_changed', 'account_removed',
    'person_added', 'job_changed', 'person_off', 'person_on', 'pin_new', 'device_added', 'device_off',
    'limit_changed', 'shop_busy', 'shop_paused', 'shop_opened',
    'voucher_added', 'voucher_changed', 'voucher_off', 'voucher_on', 'voucher_removed',
    'link_changed'
  ));

alter table public.shop_activity
  drop constraint shop_activity_kind_check,
  add constraint shop_activity_kind_check check (kind in (
    'signed_up', 'asked', 'approved', 'payment_sent', 'payment_approved', 'payment_rejected',
    'payment_recorded', 'payment_undone', 'reminder', 'extra_days', 'support', 'closed', 'reopened',
    'created_by_admin', 'not_yet', 'payment_voided', 'close_cancelled',
    'moved_to_pro', 'starter_planned', 'kept_pro', 'back_to_starter', 'link_changed'
  ));
