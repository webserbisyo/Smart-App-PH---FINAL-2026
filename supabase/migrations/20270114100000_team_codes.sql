-- Short team codes (T255): a person types `KS4H-7QP2` in the app instead of pasting a long link.
--
-- Why: on an iPhone the app on the Home Screen keeps its own login, apart from Safari, so a link tapped in Messenger
-- never logs the app in. A long link is too hard to type, so each new link also gets a short code with the same life.
--
-- Facts:
--   shop_devices.code_hash   the SHA-256 (base64url, 43 characters) of the device's short code, beside its link. It
--                            goes when the link goes (first PIN login, turned off, or time ran out).
--   private.team_code_shop   the one way to find whose shop a code is for, before the API knows the shop. It answers
--                            only for a code that still works, and only with the shop's id.
--
-- Safe with the API that runs before this one: the new column is empty, and the old API never reads it.
--
-- Rollback (if ever needed, a new migration, never an edit of this one):
--   drop function private.team_code_shop(text); drop index public.shop_devices_code_hash;
--   alter table public.shop_devices drop constraint shop_devices_code_with_link, drop column code_hash.

alter table public.shop_devices
  add column code_hash text check (char_length(code_hash) = 43),
  add constraint shop_devices_code_with_link check (code_hash is null or link_hash is not null);

-- Across all shops: a code is typed before anyone knows the shop.
create unique index shop_devices_code_hash on public.shop_devices (code_hash) where code_hash is not null;

grant update (code_hash) on public.shop_devices to app_api;

create function private.team_code_shop(p_code_hash text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.tenant_id
  from public.shop_devices d
  where d.code_hash = p_code_hash
    and d.revoked_at is null
    and d.link_expires_at > now()
$$;
revoke execute on function private.team_code_shop(text) from public;
grant execute on function private.team_code_shop(text) to app_api;
