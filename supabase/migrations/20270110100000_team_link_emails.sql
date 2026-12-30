-- A team login link can be sent to someone's email (T244).
--
-- What decides what: one row is one email that went out: whose link, and when. The address is on purpose not here: the
-- owner types it, it is used once and never kept. The link itself is not here either (only its hash is, on
-- shop_devices). The rows are only for the limits: 1 a minute and 3 a day for one person, 10 a day for a shop.
create table public.team_link_emails (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  staff_id uuid not null,
  sent_at timestamptz not null default now(),
  foreign key (tenant_id, staff_id) references public.staff (tenant_id, id) on delete cascade
);
create index team_link_emails_lately on public.team_link_emails (tenant_id, sent_at desc);
create index team_link_emails_staff on public.team_link_emails (staff_id);

select private.apply_shop_rls('public.team_link_emails');
grant select, insert on public.team_link_emails to app_api;
grant select, insert, delete on public.team_link_emails to app_admin;

-- How many emails went out on a day, for all shops together: near the day's end of them the links stop, so login codes
-- keep their room. One number; a shop still can't read the table.
create function private.emails_sent(p_day date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select sent from public.email_sends where day = p_day), 0)
$$;
revoke execute on function private.emails_sent(date) from public;
grant execute on function private.emails_sent(date) to app_api, app_admin;
