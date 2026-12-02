-- T139: how many emails we sent each day, so Super Admin can warn before Resend's free 100 a day runs out.
-- One row per UTC day (Resend's day, it resets at 8 AM Manila). Every email the API sends through Resend and
-- every login code it asks Supabase Auth to send (which goes out through Resend SMTP) adds 1. Only the API's
-- admin role reads and writes it; nothing here is about a shop or a customer.

create table public.email_sends (
  day date primary key,
  sent integer not null default 0 check (sent >= 0),
  updated_at timestamptz not null default now()
);

alter table public.email_sends enable row level security;
revoke all on public.email_sends from anon, authenticated;
grant select, insert, update (sent, updated_at) on public.email_sends to app_admin;

create policy email_sends_admin on public.email_sends
  for all to app_admin
  using (true) with check (true);
