-- Pre-launch audit fixes (decision T132; docs/audits/prelaunch-audit-2026-11-30.md).
--
-- 1. M3: a shop closed "at period end" stays open on its last paid day. closes_on is that last paid day,
--    so the storefront finds the shop while closes_on >= today; the nightly job closes it the day after
--    (plan-jobs closeDue: closes_on < today). Same body as 20261117100000_platform_core.sql otherwise.
-- 2. S2: the 5 demo shops' links, and the other webserbisyo.com names, are reserved so no real shop
--    takes them (a real "tala-apparel" would get the demo's icons and pre-built pages).
--    Data only: reserved_slugs already has its RLS, grants and policies (20261117100000_platform_core.sql).
-- 3. One sign-up lead per person: pressing Next on step 1 again, or starting over later, updates the same
--    open lead (and Meta gets one Lead), and finishing sign-up claims it by the owner's email even when the
--    page lost the lead id. Existing duplicates are merged into the first one (it keeps the ad that
--    brought them; the name and mobile come from the latest). signup_leads keeps its RLS and grants; the
--    two functions below are the only way in, as before.

-- ---------------------------------------------------------------------------------------------
-- 1. Open on the last paid day
-- ---------------------------------------------------------------------------------------------
create or replace function private.tenant_by_slug(p_slug text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id
  from public.tenants t
  where t.slug = lower(p_slug)
    and (t.stage = 'live' or t.is_demo)
    and (t.closes_on is null or t.closes_on >= (now() at time zone 'Asia/Manila')::date)
$$;

-- create or replace keeps the grants; restated so this file reads on its own.
revoke execute on function private.tenant_by_slug(text) from public;
grant execute on function private.tenant_by_slug(text) to app_api;

-- ---------------------------------------------------------------------------------------------
-- 2. Reserved links
-- ---------------------------------------------------------------------------------------------
insert into public.reserved_slugs (slug) values
  ('kanto-smash'), ('aqualinis'), ('tala-apparel'), ('kape-juan'), ('lola-remy'),
  ('demo'), ('stays'), ('rsvp'), ('codes')
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------------------------
-- 3. One open sign-up lead per email
-- ---------------------------------------------------------------------------------------------
-- Merge open duplicates: the first lead keeps its id, date and source; it takes the latest name and mobile.
with ranked as (
  select id, email,
         row_number() over (partition by email order by created_at, id) as first_rank,
         row_number() over (partition by email order by created_at desc, id desc) as last_rank
  from public.signup_leads
  where tenant_id is null
),
latest as (
  select l.email, l.full_name, l.phone
  from public.signup_leads l
  join ranked r on r.id = l.id and r.last_rank = 1
)
update public.signup_leads l
   set full_name = latest.full_name, phone = latest.phone
  from ranked r, latest
 where r.id = l.id and r.first_rank = 1 and latest.email = l.email
   and exists (select 1 from ranked r2 where r2.email = l.email and r2.first_rank > 1);

-- tracking_events.lead_id is "on delete set null", so a merged copy's Lead event stays, without the link.
delete from public.signup_leads l
 using (
   select id, row_number() over (partition by email order by created_at, id) as first_rank
   from public.signup_leads where tenant_id is null
 ) r
 where r.id = l.id and r.first_rank > 1;

create unique index signup_leads_open_email on public.signup_leads (email) where tenant_id is null;

-- Step 1 of sign-up: a new lead, or the same open lead with the latest name and mobile. is_new says
-- whether Meta should hear a Lead. The source (ad, link) stays the first one.
create function private.save_signup_lead(
  p_full_name text,
  p_email text,
  p_phone text,
  p_terms_version text,
  p_channel text,
  p_campaign text,
  p_fbp text,
  p_fbc text
)
returns table (lead_id uuid, is_new boolean)
language sql
security definer
set search_path = ''
as $$
  insert into public.signup_leads as l
    (full_name, email, phone, terms_version, channel, campaign, fbp, fbc)
  values
    (p_full_name, lower(p_email), p_phone, p_terms_version, p_channel, p_campaign, p_fbp, p_fbc)
  on conflict (email) where tenant_id is null do update
    set full_name = excluded.full_name,
        phone = excluded.phone,
        terms_version = excluded.terms_version,
        fbp = coalesce(excluded.fbp, l.fbp),
        fbc = coalesce(excluded.fbc, l.fbc)
  returning l.id, (l.xmax = 0);
$$;

revoke execute on function private.save_signup_lead(text, text, text, text, text, text, text, text) from public;
grant execute on function private.save_signup_lead(text, text, text, text, text, text, text, text) to app_api;

-- Finishing sign-up claims the owner's open lead by their (confirmed) email. The lead id from the page is no
-- longer needed: there is at most one open lead per email. Same signature, so the grants stay.
create or replace function private.claim_signup_lead(p_lead_id uuid, p_email text)
returns table (channel text, campaign text, phone text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant uuid := private.current_tenant();
begin
  if v_tenant is null then
    raise exception 'no shop in this request' using errcode = '42501';
  end if;
  return query
    update public.signup_leads l
       set tenant_id = v_tenant
     where l.email = lower(p_email)
       and l.tenant_id is null
    returning l.channel, l.campaign, l.phone;
end;
$$;

revoke execute on function private.claim_signup_lead(uuid, text) from public;
grant execute on function private.claim_signup_lead(uuid, text) to app_api;
