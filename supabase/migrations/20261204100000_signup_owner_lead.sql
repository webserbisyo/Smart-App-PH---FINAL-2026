-- T135: sign-up step 1 for an email that already runs a shop saves no lead. Before, an owner who opened the
-- sign-up page again became a new lead (and a second Meta Lead) for the founder to call. The answer is no
-- lead id and is_new false. Same signature as 20261202100000_prelaunch_audit.sql, so the grants are restated.
create or replace function private.save_signup_lead(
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
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
      from auth.users u
      join public.tenant_members m on m.user_id = u.id
     where lower(u.email) = lower(p_email)
  ) then
    return query select null::uuid, false;
    return;
  end if;
  return query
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
end;
$$;

revoke execute on function private.save_signup_lead(text, text, text, text, text, text, text, text) from public;
grant execute on function private.save_signup_lead(text, text, text, text, text, text, text, text) to app_api;
