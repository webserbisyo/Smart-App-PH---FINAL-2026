// What a save changed that the shop wants to remember (T226): prices, sold out and back, and the accounts
// customers pay to. Pure functions, so the mock and NestJS write the same lines.
import type { OwnerItem, OwnerOptionGroup } from '../schemas/catalog.js';
import type { PauseMode } from '../schemas/enums.js';
import type { ShopLogAction } from '../schemas/owner-enums.js';
import type { PaymentAccount } from '../schemas/storefront.js';
import { accountWithEnding } from '../activity-words.js';
import { words } from '../words.js';
import { variantAvailability } from './hours.js';
import { accountEnding } from './order-rules.js';

export type MenuLogLine =
  | {
      action: 'price_changed';
      itemId: string | null;
      subject: string;
      before: number;
      after: number;
    }
  | { action: 'item_sold_out' | 'item_back'; itemId: string | null; subject: string };

interface Sellable {
  id: string;
  name: string;
  price: number;
  soldOut: boolean;
}

/**
 * One line for each size whose price or sold-out mark changed; one for the whole item when every size changed
 * the same way. New and removed sizes have no before, so they have no line.
 */
function changes(
  itemId: string | null,
  whole: string | null,
  before: readonly Sellable[],
  after: readonly Sellable[],
): MenuLogLine[] {
  const lines: { key: string; line: MenuLogLine }[] = [];
  let kept = 0;
  for (const now of after) {
    const was = before.find((b) => b.id === now.id);
    if (!was) continue;
    kept++;
    if (was.price !== now.price)
      lines.push({
        key: `${was.price}>${now.price}`,
        line: {
          action: 'price_changed',
          itemId,
          subject: now.name,
          before: was.price,
          after: now.price,
        },
      });
    if (was.soldOut !== now.soldOut) {
      const action = now.soldOut ? 'item_sold_out' : 'item_back';
      lines.push({ key: action, line: { action, itemId, subject: now.name } });
    }
  }
  const out: MenuLogLine[] = [];
  for (const key of new Set(lines.map((l) => l.key))) {
    const same = lines.filter((l) => l.key === key).map((l) => l.line);
    const [first] = same;
    if (first && whole !== null && same.length === kept) out.push({ ...first, subject: whole });
    else out.push(...same);
  }
  return out;
}

const sizes = (item: OwnerItem, now: Date): Sellable[] =>
  item.variants.map((v) => ({
    id: v.id,
    name: v.values.length > 0 ? `${item.name}, ${v.values.join(', ')}` : item.name,
    price: v.price,
    // "Sold out today" is over by itself at the next opening: nobody turned it back on. A stock count that reached zero
    // is nobody's mark either (T235).
    soldOut: variantAvailability({ ...v, left: undefined }, now) !== 'available',
  }));

/** What saving an item changed about its prices and what is sold out. */
export function itemLog(before: OwnerItem, after: OwnerItem, now: Date): MenuLogLine[] {
  return changes(after.id, after.name, sizes(before, now), sizes(after, now));
}

/** The same for a set of add-ons: each add-on is on its own line. */
export function addOnLog(before: OwnerOptionGroup, after: OwnerOptionGroup): MenuLogLine[] {
  const options = (group: OwnerOptionGroup): Sellable[] =>
    group.options.map((o) => ({
      id: o.id,
      name: `${group.name}, ${o.name}`,
      price: o.priceDelta,
      soldOut: o.soldOut,
    }));
  return changes(null, null, options(before), options(after));
}

type Account = Pick<
  PaymentAccount,
  'id' | 'method' | 'bank' | 'accountName' | 'accountNumber' | 'qr'
>;

export interface AccountLogLine {
  action: Extract<ShopLogAction, `account_${string}`>;
  subject: string;
}

/**
 * Ways to pay added, changed or removed: "GCash ending 4821". Only the last 4 digits of a number are kept, enough
 * to see that it is another account.
 */
export function accountLog(
  before: readonly Account[],
  after: readonly Account[],
): AccountLogLine[] {
  const subject = (a: Account) => {
    const ending = accountEnding(a.accountNumber);
    const name = a.bank ? words.shop.bank[a.bank] : words.shop.paymentMethod[a.method];
    return ending ? accountWithEnding(name, ending) : name;
  };
  const out: AccountLogLine[] = [];
  for (const was of before)
    if (!after.some((a) => a.id === was.id))
      out.push({ action: 'account_removed', subject: subject(was) });
  for (const now of after) {
    const was = before.find((b) => b.id === now.id);
    if (!was) out.push({ action: 'account_added', subject: subject(now) });
    else if (
      was.bank !== now.bank ||
      was.accountName !== now.accountName ||
      was.accountNumber !== now.accountNumber ||
      was.qr !== now.qr
    )
      out.push({ action: 'account_changed', subject: subject(now) });
  }
  return out;
}

export type PauseLogAction = 'shop_busy' | 'shop_paused' | 'shop_opened';

/**
 * The line for a tap on Busy, Pause or Open (T227). Null when the tap changed nothing: pausing a paused shop, or
 * opening one that already takes orders.
 */
export function pauseLog(
  mode: PauseMode,
  before: { paused: boolean; busyUntil: string | null },
  now: Date,
): PauseLogAction | null {
  const busy = before.busyUntil !== null && new Date(before.busyUntil) > now;
  switch (mode) {
    case 'busy_15':
    case 'busy_30':
      return 'shop_busy';
    case 'pause':
      return before.paused ? null : 'shop_paused';
    case 'resume':
      return before.paused || busy ? 'shop_opened' : null;
  }
}
