-- Super Admin final audit fixes (decision T134; docs/audits/super-admin-final-audit-2026-11-30.md).
--
-- 1. M2: Delete forever keeps the money a shop paid. plan_payments.tenant_id becomes "on delete set null" and
--    the payment keeps the shop's name (shop_name) for the Payments list and the monthly totals. NestJS
--    deletes the shop's other payments (pending, rejected, test and demo shops), its leads and its files.
-- 2. S5: a payment reference must be new only for GCash and Maya (a phone's transaction number); cash and
--    bank can repeat a word. Approved and recorded payments get a receipt number (SA-2026-0001).
-- 3. M4 and S16: each approval keeps the dates it changed (before and after), so Undo and Void take back
--    only that payment's days, even after extra days or another payment. A payment can be voided.
-- 4. S14, S16, S4 and S3: new kinds for "Not yet" on going live, a voided payment, a cancelled closing,
--    and a test event that waits for a test code.
-- 5. S6: request_keys, so a retried write (same Idempotency-Key) runs once and answers the same.
-- 6. S1, S2 and S9: who already has a shop (by email), and the claimed lead's id for sign-up step 3.
-- 7. One open help session per founder login, and an index for Today's delete requests.
-- Every table keeps RLS on; new grants and policies are in this file.

-- ---------------------------------------------------------------------------------------------
-- 1. Deleting a shop keeps its payments
-- ---------------------------------------------------------------------------------------------
alter table public.plan_payments alter column tenant_id drop not null;
alter table public.plan_payments drop constraint plan_payments_tenant_id_fkey;
alter table public.plan_payments
  add constraint plan_payments_tenant_id_fkey
  foreign key (tenant_id) references public.tenants (id) on delete set null;

-- The shop's name, written just before the shop is deleted (a live shop's name is read from tenants).
alter table public.plan_payments
  add column shop_name text check (char_length(shop_name) between 1 and 60);
alter table public.plan_payments
  add constraint plan_payments_kept_name check (tenant_id is not null or shop_name is not null);

-- ---------------------------------------------------------------------------------------------
-- 2. References and receipt numbers
-- ---------------------------------------------------------------------------------------------
alter table public.plan_payments drop constraint plan_payments_status_check;
alter table public.plan_payments
  add constraint plan_payments_status_check check (status in ('pending', 'approved', 'rejected', 'voided'));

drop index public.plan_payments_reference;
create unique index plan_payments_reference on public.plan_payments (reference_norm)
  where status in ('pending', 'approved') and method in ('gcash', 'maya');

create sequence public.plan_receipt_no as integer;
revoke all on sequence public.plan_receipt_no from public, anon, authenticated;
grant usage on sequence public.plan_receipt_no to app_admin;

alter table public.plan_payments
  add column receipt_no text unique check (receipt_no ~ '^SA-[0-9]{4}-[0-9]{4,}$');

-- Payments approved before today get their numbers in the order they were approved.
do $$
declare
  r record;
begin
  for r in
    select id, decided_at from public.plan_payments where status = 'approved' order by decided_at, id
  loop
    update public.plan_payments
       set receipt_no = 'SA-' || to_char(r.decided_at at time zone 'Asia/Manila', 'YYYY') || '-'
         || lpad(nextval('public.plan_receipt_no')::text, 4, '0')
     where id = r.id;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 3. The dates each approval changed, and Void
-- ---------------------------------------------------------------------------------------------
alter table public.plan_payments
  add column paid_until_before date,
  add column trial_ends_before timestamptz,
  add column paid_until_after date,
  add column void_reason text check (char_length(void_reason) between 2 and 120),
  add column voided_at timestamptz,
  add column voided_by uuid references auth.users (id) on delete set null;

alter table public.plan_payments
  add constraint plan_payments_void check ((status = 'voided') = (void_reason is not null and voided_at is not null));

create index plan_payments_voided_by on public.plan_payments (voided_by);

-- Shop columns app_admin already updates; nothing new for app_api (it only inserts a pending payment).

-- ---------------------------------------------------------------------------------------------
-- 4. New kinds
-- ---------------------------------------------------------------------------------------------
alter table public.billing_messages drop constraint billing_messages_kind_check;
alter table public.billing_messages
  add constraint billing_messages_kind_check check (kind in (
    'payment', 'approved', 'rejected', 'note', 'photo', 'reminder', 'extra_days', 'support', 'live',
    'not_yet', 'voided'
  ));
alter table public.billing_messages drop constraint billing_messages_check3;
alter table public.billing_messages
  add constraint billing_messages_check3
  check (kind not in ('payment', 'approved', 'rejected', 'voided') or payment_id is not null);
alter table public.billing_messages
  add constraint billing_messages_not_yet check (kind <> 'not_yet' or text is not null);

alter table public.shop_activity drop constraint shop_activity_kind_check;
alter table public.shop_activity
  add constraint shop_activity_kind_check check (kind in (
    'signed_up', 'asked', 'approved', 'payment_sent', 'payment_approved', 'payment_rejected',
    'payment_recorded', 'payment_undone', 'reminder', 'extra_days', 'support', 'closed', 'reopened',
    'created_by_admin', 'not_yet', 'payment_voided', 'close_cancelled'
  ));

alter table public.notification_outbox drop constraint notification_outbox_kind_check;
alter table public.notification_outbox
  add constraint notification_outbox_kind_check check (kind in (
    'new_order', 'payment_to_check', 'storage', 'plan_payment', 'shop_live', 'plan_reminder', 'plan_answer',
    'help_started', 'go_live_not_yet', 'plan_voided'
  ));

alter table public.track_events drop constraint track_events_problem_check;
alter table public.track_events
  add constraint track_events_problem_check check (problem in (
    'token_expired', 'rejected', 'timeout', 'no_match_data', 'off', 'too_old', 'not_approved', 'demo_shop',
    'test_shop', 'help_mode', 'admin', 'no_test_code', 'voided'
  ));

-- ---------------------------------------------------------------------------------------------
-- 5. Retried writes run once
-- ---------------------------------------------------------------------------------------------
-- A write sent with an Idempotency-Key header is kept with its answer for a day: the same key from the same
-- login answers the kept answer and changes nothing. The row is written in the request's own transaction, so
-- two copies at the same moment wait for each other and the second answers the first's result.
create table public.request_keys (
  user_id uuid not null references auth.users (id) on delete cascade,
  key uuid not null,
  route text not null check (char_length(route) between 1 and 200),
  response jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);

create index request_keys_created_at on public.request_keys (created_at);

alter table public.request_keys enable row level security;
revoke all on public.request_keys from anon, authenticated;
grant select, insert, update (response) on public.request_keys to app_api, app_admin;
grant delete on public.request_keys to app_admin;

create policy request_keys_own on public.request_keys
  for all to app_api, app_admin
  using (user_id = private.current_user_id())
  with check (user_id = private.current_user_id());

-- The daily clean-up runs as app_admin without a login.
create policy request_keys_clean on public.request_keys
  for delete to app_admin
  using (created_at < now() - interval '1 day');

-- ---------------------------------------------------------------------------------------------
-- 6. Who already has a shop, and the claimed lead's id
-- ---------------------------------------------------------------------------------------------
-- Sign-up step 1 and the account step ask this: a shop customer (member) may sign up as an owner with the
-- same email; an owner or staff of a shop is told to log in.
create function private.account_has_shop(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    join public.tenant_members tm on tm.user_id = u.id
    where lower(u.email) = lower(p_email)
  )
$$;

revoke execute on function private.account_has_shop(text) from public;
grant execute on function private.account_has_shop(text) to app_api;

-- Same as 20261202100000_prelaunch_audit.sql, and it now answers the lead's id too, so CompleteRegistration
-- points at the lead that was really claimed (S9: a stale id from the page is never used).
drop function private.claim_signup_lead(uuid, text);
create function private.claim_signup_lead(p_lead_id uuid, p_email text)
returns table (id uuid, channel text, campaign text, phone text)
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
    returning l.id, l.channel, l.campaign, l.phone;
end;
$$;

revoke execute on function private.claim_signup_lead(uuid, text) from public;
grant execute on function private.claim_signup_lead(uuid, text) to app_api;

-- ---------------------------------------------------------------------------------------------
-- 7. Help mode and Today
-- ---------------------------------------------------------------------------------------------
-- Starting help ends the founder's open session first; the index makes "one at a time" a rule.
update public.support_sessions s
   set ended_at = greatest(s.started_at, least(now(), s.ends_at))
 where s.ended_at is null
   and exists (
     select 1 from public.support_sessions n
     where n.admin_user_id = s.admin_user_id and n.ended_at is null and n.started_at > s.started_at
   );
drop index public.support_sessions_admin;
create unique index support_sessions_one_open on public.support_sessions (admin_user_id) where ended_at is null;

-- Today lists an owner's open delete request (S15).
create index audit_log_action on public.audit_log (action, at desc);
