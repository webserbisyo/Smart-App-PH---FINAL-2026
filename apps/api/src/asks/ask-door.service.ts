import { Inject, Injectable } from '@nestjs/common';
import { roleAllows, StaffRoleEnum, type Ask, type PinYesInput } from '@smartapp/core';
import { and, eq, isNull } from 'drizzle-orm';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { staff } from '../db/generated/schema.js';
import { uuidOrNull } from '../orders/order-book.js';
import { StaffDoors, type TeamBrowser } from '../team/staff-door.service.js';
import { StaffPins } from '../team/staff-pins.js';
import { AskReader, statusOf } from './ask-reader.js';
import { AsksService } from './asks.service.js';

/** The yes of a manager who stands beside the cashier: their face and their PIN, on the cashier's device (T230). */
@Injectable()
export class AskDoor {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(StaffDoors) private readonly doors: StaffDoors,
    @Inject(StaffPins) private readonly pins: StaffPins,
    @Inject(AskReader) private readonly reader: AskReader,
    @Inject(AsksService) private readonly asks: AsksService,
  ) {}

  async yes(browser: TeamBrowser, askId: string, input: PinYesInput): Promise<Ask> {
    // First everything that needs no PIN, so nobody can try PINs without an open question on their own login.
    const shopId = await this.doors.asPerson(browser, async (me) => {
      await this.needOpen(askId, me);
      return this.db.shopId;
    });
    const right = await this.pins.check(shopId, input.staffId, input.pin);
    // A first PIN from the owner only opens "pick your own PIN".
    if (right?.kind !== 'own') throw new ApiFailure('staff_pin_wrong', 401);
    return this.doors.asPerson(browser, async (me) => {
      await this.needOpen(askId, me);
      if (!(await this.mayAnswer(input.staffId)) || !(await this.pins.settle(input.staffId, right)))
        throw new ApiFailure('staff_pin_wrong', 401);
      return this.asks.answer(
        askId,
        { yes: true, reply: null },
        { staffId: input.staffId, way: 'pin' },
      );
    });
  }

  private async needOpen(askId: string, me: string): Promise<void> {
    const id = uuidOrNull(askId);
    const row = id ? await this.reader.row(id) : null;
    if (row?.askedBy !== me) throw notFound();
    if (statusOf(row) !== 'waiting') throw new ApiFailure('ask_ended', 409);
  }

  private async mayAnswer(staffId: string): Promise<boolean> {
    const id = uuidOrNull(staffId);
    if (!id) return false;
    const [person] = await this.db.tx
      .select({ role: staff.role })
      .from(staff)
      .where(and(eq(staff.tenantId, this.db.shopId), eq(staff.id, id), isNull(staff.offAt)));
    return person !== undefined && roleAllows(StaffRoleEnum.parse(person.role), 'asks:answer');
  }
}
