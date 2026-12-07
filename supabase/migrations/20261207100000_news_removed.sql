-- Remove a sent news (T150, founder yes 2026-12-07 on "News fix + small QR fixes").
-- A sent news can't be unsent from phones, but the owner can take it off the shop: it leaves the owner's
-- News list and the customers' News inbox. The row stays, so it still counts toward the day and week
-- limits (removing can't free a slot) and its results stay in the 30-day totals.
alter table public.push_campaigns
  add column removed_at timestamptz,
  add column removed_by uuid references auth.users (id) on delete set null,
  -- Only a sent news is removed; drafts and cancelled news are deleted instead.
  add constraint push_campaigns_removed_check check (removed_at is null or status = 'sent'),
  add constraint push_campaigns_removed_by_check check (removed_by is null or removed_at is not null);

create index push_campaigns_removed_by on public.push_campaigns (removed_by);

-- RLS, policies and grants on public.push_campaigns stay as they are (20261121100000_push_news.sql):
-- app_api and app_admin already have select, insert, update and delete on the whole table, behind the
-- shop policy.
