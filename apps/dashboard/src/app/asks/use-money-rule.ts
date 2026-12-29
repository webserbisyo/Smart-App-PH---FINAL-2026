import {
  askWords,
  formatPeso,
  GIVE_BACK_LIMITS,
  giveBackRoom,
  type CashierLimit,
} from '@smartapp/core';
import { useGiveBackLimit } from '@smartapp/data';
import { useStaff } from '../me.js';

const W = askWords.limit;

export interface MoneyRule {
  // This amount needs a yes from the owner or a manager.
  asks: boolean;
  // One short line beside the button, or null when nothing needs saying.
  line: string | null;
}

const FREE: MoneyRule = { asks: false, line: null };

/**
 * What the owner's limit says about money this person is about to give back (T230). `on` while it is about to
 * happen: what they gave back earlier today is read then. The API checks the same rule again.
 */
export function useMoneyRule(amount: number, on: boolean): MoneyRule {
  const staff = useStaff();
  const cashier = staff?.person.role === 'cashier';
  const now = useGiveBackLimit({ enabled: cashier && on });
  if (!cashier || amount <= 0) return FREE;
  const limit: CashierLimit = now.data?.limit ?? staff.limit ?? 'ask';
  const given = now.data?.givenAlone ?? 0;
  const room = giveBackRoom('cashier', limit, amount, given);
  switch (room.asks) {
    case 'always':
      return { asks: true, line: W.always };
    case 'each':
      return { asks: true, line: W.each(formatPeso(GIVE_BACK_LIMITS[limit].each ?? 0)) };
    case 'day':
      return { asks: true, line: W.day(formatPeso(given)) };
    case null:
      return { asks: false, line: room.left === null ? null : W.left(formatPeso(room.left)) };
  }
}
