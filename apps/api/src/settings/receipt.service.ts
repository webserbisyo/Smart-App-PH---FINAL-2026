import { Inject, Injectable } from '@nestjs/common';
import {
  RECEIPT_START,
  ReceiptSettingsSchema,
  type ReceiptSettings,
  type SaveReceiptInput,
} from '@smartapp/core';
import { eq, sql } from 'drizzle-orm';
import { Db } from '../db/db.service.js';
import { receiptSettings, shopSettings } from '../db/generated/schema.js';

/** The shop's own printed receipt (T234): its look, and the facts of the shop that it prints. */
@Injectable()
export class ReceiptService {
  constructor(@Inject(Db) private readonly db: Db) {}

  async get(): Promise<ReceiptSettings> {
    const [look] = await this.db.tx
      .select()
      .from(receiptSettings)
      .where(eq(receiptSettings.tenantId, this.db.shopId));
    const [shop] = await this.db.tx
      .select({
        address: shopSettings.address,
        showAddress: shopSettings.showAddress,
        reviewUrl: shopSettings.googleReviewUrl,
        facebookUrl: shopSettings.facebookUrl,
      })
      .from(shopSettings)
      .where(eq(shopSettings.tenantId, this.db.shopId));
    return ReceiptSettingsSchema.parse({
      look: look
        ? {
            logo: look.showLogo,
            address: look.showAddress,
            served: look.showServer,
            stamps: look.showStamps,
            qr: look.qr,
            lastLine: look.lastLine ?? '',
          }
        : RECEIPT_START,
      // An address the shop hides from customers never reaches paper that a customer takes home.
      address: shop?.showAddress ? shop.address : null,
      reviewUrl: shop?.reviewUrl ?? null,
      facebookUrl: shop?.facebookUrl ?? null,
    });
  }

  async save(look: SaveReceiptInput): Promise<ReceiptSettings> {
    const values = {
      showLogo: look.logo,
      showAddress: look.address,
      showServer: look.served,
      showStamps: look.stamps,
      qr: look.qr,
      lastLine: look.lastLine || null,
    };
    await this.db.tx
      .insert(receiptSettings)
      .values({ tenantId: this.db.shopId, ...values })
      .onConflictDoUpdate({
        target: receiptSettings.tenantId,
        set: { ...values, updatedAt: sql`now()` },
      });
    return this.get();
  }
}
