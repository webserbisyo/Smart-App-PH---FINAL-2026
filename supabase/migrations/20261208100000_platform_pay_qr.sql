-- Super Admin GCash and Maya QR (T156, founder yes 2026-12-08 on "Build all as recommended" in the thread
-- "Add brand logos and QR crop for payments"). Where owners pay Smart App PH can carry a QR for each wallet,
-- so an owner on a phone can save it and pay by QR instead of typing the number.
--
-- Each column holds the file's path in the public `qr` Storage bucket, under `platform/qr/`, never a full
-- address: NestJS turns it into the public address when it reads Setup. Null means no QR yet.
alter table public.platform_settings
  add column pay_to_gcash_qr text,
  add column pay_to_maya_qr text,
  add constraint platform_settings_pay_to_gcash_qr_check check (
    pay_to_gcash_qr is null
    or pay_to_gcash_qr ~ '^platform/qr/gcash-[0-9a-f-]{36}$'
  ),
  add constraint platform_settings_pay_to_maya_qr_check check (
    pay_to_maya_qr is null
    or pay_to_maya_qr ~ '^platform/qr/maya-[0-9a-f-]{36}$'
  );

-- RLS, policies and grants on public.platform_settings stay as they are (20261117100000_platform_core.sql):
-- app_api reads the row, app_admin reads and updates it, anon and authenticated have no access. The new
-- columns are covered by those table grants and policies.
