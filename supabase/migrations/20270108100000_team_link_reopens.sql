-- A team link works until someone has logged in on the device it let in (T242).
--
-- It used to stop the moment any page opened it. Messenger's own browser, a second browser or a reload was then
-- enough to use it up, and the person it was for read "This link is over". Now opening it again moves the device to
-- the browser that opened it last (a new token, so the earlier one is out), and the first PIN login ends it.
--
-- So a device can have a token and a link at the same time. No rows change: a waiting device still has only a link.
alter table public.shop_devices
  drop constraint shop_devices_link_or_token,
  add constraint shop_devices_link_or_token check (
    num_nonnulls(token_hash, link_hash) >= 1 and (link_hash is null) = (link_expires_at is null)
  );
