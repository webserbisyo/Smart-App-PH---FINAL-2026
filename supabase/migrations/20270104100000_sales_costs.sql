-- The Sales page (T233, step 7 of Pro): what an item costs the shop, and the week's goal. No new table: every other
-- number on the page is worked out from orders, their lines, who took them and the money that went back.
--
-- Facts (what decides what):
--   item_variants.cost       what one costs the shop today, for each size, because a large costs more to make than a small.
--                            Empty means nobody typed it yet, never "free". It is private: customers, cashiers and the
--                            kitchen never get it (packages/core has no cost in the menu's shapes).
--   order_lines.unit_cost    the same number at the moment of the sale, written once with the line, like its price: what
--                            December made must not change when flour gets dearer in January. Empty when the cost was not
--                            typed yet; Sales then uses today's cost, so a shop that types its costs sees its last weeks too.
--   shop_settings.week_goal  the sales the owner wants from Monday to Sunday. Empty: Sales suggests one from last week.
--
-- What is left for the owner is never saved: it is the sales, less the delivery fees, less these costs.
--
-- Safe with the API that runs before this one: every column may be empty and it writes none of them.
--
-- To undo: drop index public.orders_tenant_due; alter table public.item_variants drop column cost; alter table
--   public.order_lines drop column unit_cost; alter table public.shop_settings drop column week_goal. The typed costs and
--   the goal are lost with it; orders and money stay as they were.

alter table public.item_variants
  add column cost integer constraint item_variants_cost_positive check (cost >= 0);

alter table public.order_lines
  add column unit_cost integer constraint order_lines_cost_positive check (unit_cost >= 0);

alter table public.shop_settings
  add column week_goal integer constraint shop_settings_week_goal_real check (week_goal between 1 and 2000000000);

-- Sales reads any stretch of days by the time an order is due (H1), up to half a year at once.
create index orders_tenant_due on public.orders (tenant_id, due_at);

-- The bookkeeper's Excel file goes out the same way as the owner's other downloads: a private bucket, a link for one day.
update storage.buckets
  set allowed_mime_types = array['application/zip', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
  where id = 'exports';
