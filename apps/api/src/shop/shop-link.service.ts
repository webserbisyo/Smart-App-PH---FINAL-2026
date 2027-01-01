import { Inject, Injectable } from '@nestjs/common';
import { ShopLinkSchema, SHOP_LINK_WAIT_DAYS, type ShopLink } from '@smartapp/core';
import { desc, eq, sql } from 'drizzle-orm';
import { ShopLog } from '../activity/shop-log.js';
import { notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { shopActivity, tenantOldSlugs, tenants } from '../db/generated/schema.js';
import { StorefrontCache } from '../public/pages-cache.service.js';

const WAIT_MS = SHOP_LINK_WAIT_DAYS * 24 * 60 * 60 * 1000;

/**
 * The shop's link, <slug>.webserbisyo.com (T263). The database does the change itself
 * (`private.change_shop_link`), so the old link is always kept and two shops never get the same one; this
 * service says who is asking, writes the activity books and has the shop's pages read again.
 */
@Injectable()
export class ShopLinkService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(ShopLog) private readonly log: ShopLog,
    @Inject(StorefrontCache) private readonly pages: StorefrontCache,
  ) {}

  async read(): Promise<ShopLink> {
    const [shop] = await this.db.tx
      .select({
        slug: tenants.slug,
        isDemo: tenants.isDemo,
        liveAt: tenants.liveAt,
        changedAt: tenants.slugChangedAt,
      })
      .from(tenants)
      .where(eq(tenants.id, this.db.shopId));
    if (!shop) throw notFound();
    const old = await this.db.tx
      .select({ slug: tenantOldSlugs.slug })
      .from(tenantOldSlugs)
      .where(eq(tenantOldSlugs.tenantId, this.db.shopId))
      .orderBy(desc(tenantOldSlugs.replacedAt), tenantOldSlugs.slug);
    const from =
      shop.liveAt && shop.changedAt && !this.db.helping
        ? new Date(new Date(shop.changedAt).getTime() + WAIT_MS)
        : null;
    return ShopLinkSchema.parse({
      slug: shop.slug,
      oldSlugs: old.map((o) => o.slug),
      changeFrom: from && from.getTime() > Date.now() ? from.toISOString() : null,
      wentLive: shop.liveAt !== null,
      fixed: shop.isDemo,
    });
  }

  /** The owner's own change. In help mode the founder is doing it, so there is no 30-day wait. */
  async change(slug: string): Promise<ShopLink> {
    const helping = this.db.helping !== null;
    const before = await this.move(slug, !helping, helping ? 'admin' : 'owner');
    if (before !== slug) await this.log.add([{ action: 'link_changed', subject: slug }]);
    return this.read();
  }

  /** Super Admin's change, for a shop already made the transaction's shop. Answers the link it had. */
  changeAsAdmin(slug: string): Promise<string> {
    return this.move(slug, false, 'admin');
  }

  private async move(slug: string, limited: boolean, by: 'owner' | 'admin'): Promise<string> {
    const result = await this.db.tx.execute<{ before: string }>(
      sql`select private.change_shop_link(${slug}, ${limited}) as before`,
    );
    const before = result.rows[0]?.before;
    if (!before) throw notFound();
    if (before === slug) return before;
    await this.db.tx
      .insert(shopActivity)
      .values({ tenantId: this.db.shopId, kind: 'link_changed', by, note: `${before} → ${slug}` });
    await this.pages.shopChanged();
    return before;
  }
}
