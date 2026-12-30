import { Inject, Injectable } from '@nestjs/common';
import {
  MemberVouchersSchema,
  voucherState,
  type MemberVoucher,
  type Voucher,
} from '@smartapp/core';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { Db } from '../db/db.service.js';
import { vouchers } from '../db/generated/schema.js';
import { OrderReader } from './order-reader.js';
import { OrderVouchers, voucherOf, type VoucherCustomer } from './order-vouchers.js';

const NOBODY: VoucherCustomer = { memberId: null, phone: null };

/** The vouchers somebody can pick without typing a code (T241): only ones that work now, and no sums of money. */
@Injectable()
export class VoucherPicks {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(OrderVouchers) private readonly vouchers: OrderVouchers,
    @Inject(OrderReader) private readonly orders: OrderReader,
  ) {}

  /** For the counter: every voucher that is on. The price check says no when it is not for this customer. */
  async forCounter(): Promise<MemberVoucher[]> {
    return this.pick(NOBODY, () => true);
  }

  /** For a member's phone: only what they can still use themselves. */
  async forMember(member: { id: string; phone: string | null }): Promise<MemberVoucher[]> {
    const customer = { memberId: member.id, phone: member.phone };
    const first = !(await this.vouchers.ordered(customer));
    return this.pick(
      customer,
      (v, byThem) => (v.who !== 'first' || first) && (v.eachMax === null || byThem < v.eachMax),
    );
  }

  private async pick(
    customer: VoucherCustomer,
    fits: (voucher: Voucher, byThem: number) => boolean,
  ): Promise<MemberVoucher[]> {
    const rows = await this.db.tx
      .select()
      .from(vouchers)
      .where(
        and(
          eq(vouchers.tenantId, this.db.shopId),
          isNull(vouchers.removedAt),
          isNull(vouchers.offAt),
        ),
      )
      .orderBy(desc(vouchers.createdAt));
    const now = new Date();
    const facts = new Map(
      (
        await this.vouchers.facts(
          rows.map((r) => r.id),
          customer,
        )
      ).map((f) => [f.id, f]),
    );
    const list = rows.map(voucherOf).filter((v) => {
      const fact = facts.get(v.id);
      return voucherState(v, fact?.used ?? 0, now) === 'on' && fits(v, fact?.byThem ?? 0);
    });
    const itemOf = (v: Voucher) => (v.gives.kind === 'item' ? v.gives.itemId : '');
    const photos = await this.orders.photosOf(list.map(itemOf).filter(Boolean));
    return MemberVouchersSchema.parse(
      list.map((v) => ({ ...v, photo: photos.get(itemOf(v)) ?? null })),
    );
  }
}
