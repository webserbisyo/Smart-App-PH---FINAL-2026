-- Short sign up (T215): a new owner gives only the shop's name, what it sells, an email and a mobile. Their
-- own name, the city and a password come later, before Ask to go live.
--
--   1. signup_leads: the owner's name may be empty; the shop's name and type are kept with the lead.
--   2. private.save_signup_lead gets a second form that takes the shop. The old 8-value form is NOT touched,
--      so the API that is running now keeps working until the new one is live.
--   3. profiles: a name guessed from an email is cleared, and no new one is guessed.
--   4. profiles.password_set_at: when this person chose a password, empty when we can't tell.
--   5. private.shop_owner_setup: has the shop's owner given a name and a password.
--
-- tenants.city needs no change: it is `not null default ''`, so a shop with no city holds '' and never null.
-- RLS: both tables keep their policies. signup_leads has table-level grants, which cover the new columns.
--
-- Launch order: this file, then the API, then the dashboard.
--
-- Undo, in this order (docs/launch.md, "Undo short sign up"): the dashboard, then step a below, then the API.
-- Leave the columns and functions: the old API ignores them. Each change below goes in a new migration, never
-- in an edit of this one:
--   -- a. Before the old API returns. Its Leads list can't read a lead with no name. Its shop list, shop page
--   --    and plan pages can't read a shop whose city is null; an empty one ('') loads. Fill the names, and
--   --    see that the count is 0. Never fill the city with words: they would tick "City or town" and reach Meta.
--   update public.signup_leads set full_name = 'No name yet' where full_name is null;
--   select count(*) from public.tenants where city is null;
--   -- Before launching short sign up again:
--   -- update public.signup_leads set full_name = null where full_name = 'No name yet';
--   -- b. The old shape (only once a is done and the old API is live).
--   alter table public.signup_leads alter column full_name set not null,
--     drop column shop_name, drop column shop_kind;
--   drop function private.save_signup_lead(text, text, text, text, text, text, text, text, text, text);
--   drop function private.shop_owner_setup();
--   alter table public.profiles drop column password_set_at;
--   -- and private.handle_new_user() again as in 20261018000000_auth_profiles.sql.
--   -- Cleared guesses need no undo: every reader falls back to the start of the email by itself.

-- ---------------------------------------------------------------------------------------------
-- 1. Leads: no owner name yet, but the shop
-- ---------------------------------------------------------------------------------------------
alter table public.signup_leads
  alter column full_name drop not null,
  add column shop_name text check (char_length(shop_name) between 2 and 60),
  add column shop_kind text check (shop_kind in ('food', 'retail'));

-- ---------------------------------------------------------------------------------------------
-- 2. Step 2 of sign up: a new lead, or the same open lead with what was typed last. The source stays the
-- first one. A name, shop or type we already have is never wiped by an empty one.
-- ---------------------------------------------------------------------------------------------
create function private.save_signup_lead(
  p_full_name text,
  p_email text,
  p_phone text,
  p_terms_version text,
  p_channel text,
  p_campaign text,
  p_fbp text,
  p_fbc text,
  p_shop_name text,
  p_shop_kind text
)
returns table (lead_id uuid, is_new boolean)
language sql
security definer
set search_path = ''
as $$
  insert into public.signup_leads as l
    (full_name, email, phone, terms_version, channel, campaign, fbp, fbc, shop_name, shop_kind)
  values
    (p_full_name, lower(p_email), p_phone, p_terms_version, p_channel, p_campaign, p_fbp, p_fbc,
     p_shop_name, p_shop_kind)
  on conflict (email) where tenant_id is null do update
    set full_name = coalesce(excluded.full_name, l.full_name),
        phone = excluded.phone,
        terms_version = excluded.terms_version,
        fbp = coalesce(excluded.fbp, l.fbp),
        fbc = coalesce(excluded.fbc, l.fbc),
        shop_name = coalesce(excluded.shop_name, l.shop_name),
        shop_kind = coalesce(excluded.shop_kind, l.shop_kind)
  returning l.id, (l.xmax = 0);
$$;

revoke execute on function private.save_signup_lead(text, text, text, text, text, text, text, text, text, text)
  from public;
grant execute on function private.save_signup_lead(text, text, text, text, text, text, text, text, text, text)
  to app_api;

-- ---------------------------------------------------------------------------------------------
-- 3. Names: only what the person typed
-- ---------------------------------------------------------------------------------------------
-- Owners and shop customers share these accounts. A customer's own name lives in public.members, per shop,
-- and is not read from here, so an empty name changes nothing for them.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, created_at)
  values (new.id, nullif(left(btrim(new.raw_user_meta_data->>'full_name'), 80), ''), now())
  on conflict (id) do nothing;

  return new;
end;
$$;

-- The names the old trigger guessed: no name came with the account, and the profile still holds exactly the
-- start of the email. An owner whose sign-up lead has the name they typed gets that one.
update public.profiles p
   set full_name = (
         select l.full_name
           from public.tenant_members m
           join public.signup_leads l on l.tenant_id = m.tenant_id
          where m.user_id = p.id and m.role = 'owner' and l.full_name is not null
          order by l.created_at desc
          limit 1
       ),
       updated_at = now()
  from auth.users u
 where u.id = p.id
   and nullif(btrim(u.raw_user_meta_data->>'full_name'), '') is null
   and p.full_name = left(coalesce(nullif(split_part(u.email, '@', 1), ''), 'User'), 80);

-- ---------------------------------------------------------------------------------------------
-- 4. When the person chose a password
-- ---------------------------------------------------------------------------------------------
-- Supabase gives an account made by email code a random password nobody knows, so auth.users can't tell.
alter table public.profiles add column password_set_at timestamptz;
grant update (password_set_at) on public.profiles to app_api;

-- Only proof counts: a login that is still open and was made WITH a password. A login by email code, having a
-- shop, or a shop made in Super Admin prove nothing, so those stay empty; the API fills the date the next
-- time the person logs in with a password.
update public.profiles p
   set password_set_at = s.first_at
  from (
    select x.user_id, min(x.created_at) as first_at
      from auth.sessions x
      join auth.mfa_amr_claims c on c.session_id = x.id
     where c.authentication_method = 'password'
     group by x.user_id
  ) s
 where s.user_id = p.id;

-- ---------------------------------------------------------------------------------------------
-- 5. The checklist's two facts about the owner
-- ---------------------------------------------------------------------------------------------
-- For the request's own shop only. In help mode the signed-in person is the founder and RLS hides the owner's
-- profile, so this trusted function answers two yes or no facts about the OWNER and nothing else.
create function private.shop_owner_setup()
returns table (has_name boolean, has_password boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select btrim(coalesce(p.full_name, '')) <> '', p.password_set_at is not null
    from public.tenant_members m
    join public.profiles p on p.id = m.user_id
   where m.tenant_id = private.current_tenant() and m.role = 'owner'
   order by m.created_at
   limit 1
$$;

revoke execute on function private.shop_owner_setup() from public;
grant execute on function private.shop_owner_setup() to app_api;
