import { sql, type SQL } from 'drizzle-orm';

/**
 * What one piece costs the shop right now, kept on the line it is sold on (T233). Read inside the insert, so the cost is
 * never part of the menu the order code passes around, which customers' phones also get. Empty when nobody typed one.
 */
export const costNow = (shopId: string, variantId: string | null): SQL<number | null> =>
  sql<number | null>`(select v.cost from public.item_variants v
    where v.tenant_id = ${shopId}::uuid and v.id = ${variantId}::uuid)`;
