import { Inject, Injectable } from '@nestjs/common';
import type { AccountLogLine, CashierLimit, MenuLogLine, PauseLogAction } from '@smartapp/core';
import { Db } from '../db/db.service.js';
import { shopLog } from '../db/generated/schema.js';
import { Actors } from './actors.js';

/** A change in the team (T227): the person's or device's name, or the limit picked. */
export type TeamLogEntry =
  | {
      action:
        | 'person_added'
        | 'job_changed'
        | 'person_off'
        | 'person_on'
        | 'pin_new'
        | 'device_added'
        | 'device_off';
      subject: string;
    }
  | { action: 'limit_changed'; subject: CashierLimit };

/** A voucher made, changed, stopped or removed (T241): its code. */
export interface VoucherLogEntry {
  action: 'voucher_added' | 'voucher_changed' | 'voucher_off' | 'voucher_on' | 'voucher_removed';
  subject: string;
}

export type LogEntry =
  | { action: 'order_changed'; orderId: string; before: number; after: number }
  | MenuLogLine
  | AccountLogLine
  | TeamLogEntry
  | VoucherLogEntry
  // The shop's link (T263): the new one.
  | { action: 'link_changed'; subject: string }
  | { action: PauseLogAction };

const SUBJECT_MAX = 120;

/**
 * The shop's own book of what no other table remembers (T226), written in the same transaction as the change:
 * if the line can't be saved, the change doesn't happen. Payments, cancels, photos, stamps, prizes and member
 * changes are not written here; their own tables already say who and when.
 */
@Injectable()
export class ShopLog {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(Actors) private readonly actors: Actors,
  ) {}

  async add(entries: readonly LogEntry[]): Promise<void> {
    if (entries.length === 0) return;
    const who = await this.actors.current();
    await this.db.tx.insert(shopLog).values(
      entries.map((e) => ({
        tenantId: this.db.shopId,
        ...who,
        action: e.action,
        orderId: 'orderId' in e ? e.orderId : null,
        itemId: 'itemId' in e ? e.itemId : null,
        subject: 'subject' in e ? e.subject.slice(0, SUBJECT_MAX) : null,
        amountBefore: 'before' in e ? e.before : null,
        amountAfter: 'after' in e ? e.after : null,
      })),
    );
  }
}
