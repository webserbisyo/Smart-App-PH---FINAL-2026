import { Inject, Injectable } from '@nestjs/common';
import {
  CatalogSchema,
  PublicShopSchema,
  ShopKindEnum,
  StorefrontContentSchema,
  type PublicShop,
  type PublicStampCard,
  manilaDate,
  planStatus,
  withPrizePhotos,
  savedMessenger,
  type PointPrize,
} from '@smartapp/core';
import { and, asc, count, eq, gte, isNull, or, sql } from 'drizzle-orm';
import { CatalogReader } from '../catalog/catalog-reader.js';
import { ApiFailure } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import {
  closures,
  deliveryDistanceRows,
  deliveryZones,
  members,
  openingHours,
  paymentAccounts,
  shopSettings,
  pointPrizes,
  stampCards,
  storefrontContent,
  tenants,
  vouchers,
} from '../db/generated/schema.js';
import { MediaService } from '../media/media.service.js';
import { downpaymentOf } from './downpayment-columns.js';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// A shop that never set up its stamp card shows it Off, with the same starting rule as a blank shop
// (core demo test-blank). Nothing is stored until the owner saves the card (phase 6).
export const OFF_CARD: PublicStampCard = {
  status: 'off',
  rule: { minOrderTotal: 0, stampsNeeded: 10, welcomeStamps: 1, maxEarned: 1, period: 'day' },
  reward: {
    kind: 'discount',
    amount: 10000,
    itemId: null,
    variantId: null,
    title: '₱100 off',
    description: null,
    image: null,
    quantityTotal: null,
    quantityLeft: null,
    onePerCustomer: false,
  },
};

/** "09:00:00" from Postgres to our "09:00". */
function clock(value: string): string {
  return value.slice(0, 5);
}

function iso(value: string | null): string | null {
  return value ? new Date(value).toISOString() : null;
}

/**
 * What a customer's phone reads for one shop (api.md "Storefront", `PublicShop`): the shop's facts, the look
 * it published in the Editor (or the draft, for the owner's preview link), its hours, ways to order and pay,
 * delivery, stamp card and menu. Built from the tables in the request's transaction after `enterShop`, so
 * RLS keeps every read inside that one shop.
 */
@Injectable()
export class ShopReader {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(CatalogReader) private readonly catalog: CatalogReader,
    @Inject(MediaService) private readonly media: MediaService,
  ) {}

  /**
   * Finds a live (or demo) shop by its link and makes it the transaction's shop. Anything else is Not found
   * (rule 12): a shop still setting up, closed, or a link that never existed all answer the same.
   */
  async enterShop(slug: string): Promise<string> {
    const id = await this.shopIdOf(slug);
    if (!id) throw new ApiFailure('shop_not_found', 404);
    await this.db.useShop(id);
    return id;
  }

  /** The shop behind a link, or null; the transaction's shop is left as it was. */
  async shopIdOf(slug: string): Promise<string | null> {
    const clean = slug.trim().toLowerCase();
    if (!SLUG.test(clean) || clean.length > 40) return null;
    const result = await this.db.tx.execute<{ id: string | null }>(
      sql`select private.tenant_by_slug(${clean}) as id`,
    );
    return result.rows[0]?.id ?? null;
  }

  /**
   * The shop for a customer's page, quote or order: a live shop whose plan has paused (T118 Q11) shows
   * "Not taking orders right now" and refuses orders, like the owner's own pause. Demo shops never pause.
   * `pause.plan` tells the owner's dashboard the plan did it, so it offers Pay instead of Resume (T140).
   */
  async readForCustomers(): Promise<PublicShop> {
    const shop = await this.read('published');
    if (!(await this.planPaused())) return shop;
    return {
      ...shop,
      storefront: {
        ...shop.storefront,
        pause: { ...shop.storefront.pause, paused: true, plan: true },
      },
    };
  }

  async planPaused(): Promise<boolean> {
    const [row] = await this.db.tx
      .select({
        stage: tenants.stage,
        isDemo: tenants.isDemo,
        trialEndsAt: tenants.trialEndsAt,
        paidUntil: tenants.paidUntil,
      })
      .from(tenants)
      .where(eq(tenants.id, this.db.shopId));
    if (!row || row.isDemo || row.stage !== 'live') return false;
    // A payment waiting for the founder's check holds the pause for a few days (T140).
    const pending = await this.db.tx.execute<{ sent: string | null }>(sql`
      select to_char(min(created_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as sent
      from public.plan_payments where tenant_id = ${this.db.shopId}::uuid and status = 'pending'`);
    const plan = {
      trialEndsAt: iso(row.trialEndsAt),
      paidUntil: row.paidUntil?.slice(0, 10) ?? null,
      pendingSentAt: pending.rows[0]?.sent ?? null,
    };
    return planStatus(plan, new Date()) === 'paused';
  }

  /** The transaction's shop as customers see it (`published`), or the Editor's draft (`draft`). */
  async read(content: 'published' | 'draft' = 'published'): Promise<PublicShop> {
    const shopId = this.db.shopId;
    const tx = this.db.tx;
    const [shop] = await tx
      .select({
        slug: tenants.slug,
        name: tenants.name,
        kind: tenants.kind,
        isDemo: tenants.isDemo,
        isTest: tenants.isTest,
      })
      .from(tenants)
      .where(eq(tenants.id, shopId));
    const [s] = await tx.select().from(shopSettings).where(eq(shopSettings.tenantId, shopId));
    const [look] = await tx
      .select({ draft: storefrontContent.draft, published: storefrontContent.published })
      .from(storefrontContent)
      .where(eq(storefrontContent.tenantId, shopId));
    if (!shop || !s || !look) throw new ApiFailure('shop_not_found', 404);
    const shown = StorefrontContentSchema.parse(content === 'draft' ? look.draft : look.published);

    const hours = await tx
      .select({ day: openingHours.weekday, open: openingHours.opens, close: openingHours.closes })
      .from(openingHours)
      .where(eq(openingHours.tenantId, shopId))
      .orderBy(asc(openingHours.weekday), asc(openingHours.opens));
    const daysOff = await tx
      .select({ date: closures.date, reason: closures.reason })
      .from(closures)
      .where(
        and(
          eq(closures.tenantId, shopId),
          gte(closures.date, sql`(now() at time zone 'Asia/Manila')::date`),
        ),
      )
      .orderBy(asc(closures.date));
    const distance = await tx
      .select()
      .from(deliveryDistanceRows)
      .where(eq(deliveryDistanceRows.tenantId, shopId))
      .orderBy(asc(deliveryDistanceRows.fromM));
    const zones = await tx
      .select()
      .from(deliveryZones)
      .where(eq(deliveryZones.tenantId, shopId))
      .orderBy(asc(deliveryZones.sort), asc(deliveryZones.createdAt));
    const accounts = await tx
      .select()
      .from(paymentAccounts)
      .where(and(eq(paymentAccounts.tenantId, shopId), isNull(paymentAccounts.removedAt)))
      .orderBy(asc(paymentAccounts.sort), asc(paymentAccounts.createdAt));
    const [joined] = await tx
      .select({ n: count() })
      .from(members)
      .where(and(eq(members.tenantId, shopId), isNull(members.erasedAt)));

    const payments: unknown[] = [];
    for (const a of accounts) {
      payments.push({
        id: a.id,
        method: a.method,
        bank: a.bank,
        accountName: a.accountName,
        accountNumber: a.accountNumber,
        qr: await this.media.refById(a.qrMediaId),
        sample: a.isSample,
      });
    }
    // A shop that has not added a way to pay yet still takes cash at the counter (like core's blank shop).
    if (payments.length === 0) {
      payments.push({
        id: 'cash',
        method: 'cash',
        bank: null,
        accountName: null,
        accountNumber: null,
        qr: null,
        sample: false,
      });
    }

    const orderTypes: string[] = [];
    if (s.walkInOn) orderTypes.push('walk_in');
    if (s.pickupOn) orderTypes.push('pickup');
    if (s.deliveryOn) orderTypes.push('delivery');

    const catalog = await this.menu(shop.isDemo);
    return PublicShopSchema.parse({
      storefront: {
        slug: shop.slug,
        info: {
          name: shop.name,
          tagline: shown.tagline,
          about: shown.about,
          kind: ShopKindEnum.parse(shop.kind),
          isDemo: shop.isDemo,
          isTest: shop.isTest,
          logo: shown.logo,
          contact: {
            phone: s.phone,
            // T156: the clean name, so a full link saved before still opens the chat.
            messengerUsername: savedMessenger(s.messengerUsername),
            facebookUrl: s.facebookUrl,
            googleReviewUrl: s.googleReviewUrl,
            address: s.address,
            showAddress: s.showAddress,
            pin: s.pinLat !== null && s.pinLng !== null ? { lat: s.pinLat, lng: s.pinLng } : null,
            pickupNote: s.pickupNote,
          },
        },
        look: shown.look,
        hours: hours.map((h) => ({ day: h.day, open: clock(h.open), close: clock(h.close) })),
        closures: daysOff,
        pause: { busyUntil: iso(s.busyUntil), paused: s.paused },
        orderTypes,
        prepMinutes: s.prepMinutes,
        takeOrdersWhileClosed: s.takeOrdersWhileClosed,
        daysAhead: s.daysAhead,
        slotMinutes: s.slotMinutes,
        ordersPerSlot: s.ordersPerSlot,
        payments,
        codMaxTotal: s.codMaxTotal,
        downpayment: downpaymentOf(s),
        delivery: {
          distance: distance.map((r) => ({
            fromKm: r.fromM / 1000,
            toKm: r.toM / 1000,
            fee: r.fee,
            etaText: r.etaText,
            minOrder: r.minOrder,
          })),
          zones: zones.map((z) => ({ id: z.id, name: z.name, fee: z.fee, etaText: z.etaText })),
          freeDeliveryFrom: s.freeDeliveryFrom,
        },
        // A free-item prize with no prize photo shows the item's photo (T143). Customers' read only: the
        // owner's card settings keep their own choice.
        stampCard: withPrizePhotos(await this.stampCard(), catalog.items),
        membersCount: joined?.n ?? 0,
        vouchers: await this.hasVoucher(shopId),
      },
      catalog,
    });
  }

  /** Whether a voucher is on today (T241). One that is all used still has its place: checkout says so. */
  private async hasVoucher(shopId: string): Promise<boolean> {
    const [row] = await this.db.tx
      .select({ id: vouchers.id })
      .from(vouchers)
      .where(
        and(
          eq(vouchers.tenantId, shopId),
          isNull(vouchers.removedAt),
          isNull(vouchers.offAt),
          or(isNull(vouchers.lastDay), gte(vouchers.lastDay, manilaDate(new Date()))),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  /** The public stamp card: the shop's saved card, or Off until the owner sets it up. */
  async stampCard(): Promise<PublicStampCard> {
    const [card] = await this.db.tx
      .select()
      .from(stampCards)
      .where(eq(stampCards.tenantId, this.db.shopId));
    if (!card) return OFF_CARD;
    const prizes = card.unit === 'point' ? await this.pointPrizes() : [];
    return {
      status: card.status === 'on' || card.status === 'paused' ? card.status : 'off',
      rule: {
        minOrderTotal: card.minOrderTotal,
        stampsNeeded: card.stampsNeeded,
        welcomeStamps: card.welcomeStamps === 0 ? 0 : 1,
        maxEarned: card.maxEarned,
        period:
          card.period === 'day' || card.period === 'week' || card.period === 'month'
            ? card.period
            : null,
      },
      reward: {
        kind:
          card.rewardKind === 'free_item' || card.rewardKind === 'custom'
            ? card.rewardKind
            : 'discount',
        amount: card.rewardAmount,
        itemId: card.rewardItemId,
        variantId: card.rewardVariantId,
        title: card.rewardTitle,
        description: card.rewardDescription,
        image: await this.media.refById(card.rewardMediaId),
        quantityTotal: card.quantityTotal,
        quantityLeft: card.quantityLeft,
        onePerCustomer: card.onePerCustomer,
      },
      points:
        prizes.length > 0
          ? { pesosPerPoint: card.pesosPerPoint ?? 1, perStamp: card.pointsPerStamp, prizes }
          : null,
    };
  }

  /** The prizes of a points shop (T240), lowest points first. */
  private async pointPrizes(): Promise<PointPrize[]> {
    const rows = await this.db.tx
      .select()
      .from(pointPrizes)
      .where(and(eq(pointPrizes.tenantId, this.db.shopId), isNull(pointPrizes.offAt)))
      .orderBy(pointPrizes.points);
    return rows.map((p) => ({
      id: p.id,
      points: p.points,
      kind: p.kind === 'free_item' ? 'free_item' : 'discount',
      amount: p.amount,
      itemId: p.itemId,
      variantId: p.variantId,
      title: p.title,
      image: null,
    }));
  }

  /**
   * The menu customers see: archived items stay out (hidden ones stay in, so an order or the prize can still
   * name them; the storefront shows active items only). Sample items show only on a demo shop.
   */
  private async menu(isDemo: boolean) {
    // The schema drops the owner-only fields (hasOrders, usedBy).
    return CatalogSchema.parse({
      categories: await this.catalog.listCategories(),
      items: (await this.catalog.listItems()).filter(
        (item) => item.status !== 'archived' && (isDemo || !item.sample),
      ),
      optionGroups: await this.catalog.listOptionGroups(),
    });
  }
}
