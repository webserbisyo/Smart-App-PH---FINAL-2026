// Words for Team › Activity and the payments on an order (T226). Their own file, so only the screens that use
// them load them.
import type { GiveBackCause, LoyaltyUnit } from './schemas/enums.js';
import type { ActivityGroup } from './schemas/owner-enums.js';
import type { ActivityLine } from './schemas/activity.js';

const times = (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`;
const given = (n: number, unit: LoyaltyUnit = 'stamp') => `${n} ${n === 1 ? unit : `${unit}s`}`;

export const activityWords = {
  team: 'Team',
  tab: 'Activity',
  title: 'Team activity',
  tabsAria: 'Team',
  // Who did it. In help mode our support reads the same list, so there "You" is the owner.
  you: 'You',
  owner: 'The owner',
  support: 'Smart App PH',
  supportTag: 'Our support',
  whoAria: 'Who',
  kindAria: 'Kind',
  groups: {
    all: 'All',
    money: 'Money',
    orders: 'Orders',
    members: 'Members',
    menu: 'Menu',
    team: 'Team',
  } satisfies Record<ActivityGroup, string>,
  now: 'Now',
  minutesAgo: (n: number) => `${n} min ago`,
  today: 'Today',
  yesterday: 'Yesterday',
  older: 'Show older',
  safe: 'Nobody can delete or change this list, not even you.',
  end: 'That is everything.',
  none: { title: 'Nothing here yet', body: 'Pick another face or kind.' },
  errorTitle: 'Can’t open the activity',
  start: {
    title: 'Everything gets written down here',
    body: 'Money given back, discounts, cash, prices, stamps and who did it.',
    steps: [
      { title: 'Work as usual', body: 'You don’t need to write anything.' },
      { title: 'Look when something is off', body: 'See the order, the time and who did it.' },
      { title: 'Nobody can erase it', body: 'Not even you.' },
    ],
  },
  out: {
    title: 'Money that went out today',
    giveBack: 'Given back',
    cancelled: 'Cancelled orders',
    discounts: 'Discounts',
    cashOut: 'Spent from the drawer',
    none: 'None',
    times,
  },
  byHand: {
    title: 'Stamps by hand today',
    line: 'One member gets 3 by hand a day at most, each with a reason.',
  },
  rules: {
    title: 'How your money stays safe',
    list: [
      { title: 'Everyone has their own PIN', line: 'So every line here has a name on it.' },
      { title: 'Every peso is written down', line: 'Money in and money back, with the time.' },
      { title: 'Big money needs a yes', line: 'You set how much in Jobs.' },
      { title: 'We count again every night', line: 'Payments and orders must match.' },
    ],
  },
  // One line reads "You gave money back ₱189": who, then this, then the amount.
  line: {
    give_back: 'gave money back',
    cancelled: (order: string) => `cancelled ${order}`,
    cancelledPaid: (order: string) => `cancelled ${order} and gave back`,
    photo_approved: 'approved a payment photo',
    photo_refused: 'refused a payment photo',
    order_changed: (order: string) => `changed ${order}`,
    stampsGiven: (n: number, name: string, unit?: LoyaltyUnit) => `gave ${name} ${given(n, unit)}`,
    stampsTaken: (n: number, name: string, unit?: LoyaltyUnit) =>
      `took ${given(n, unit)} from ${name}`,
    stampsUndone: (name: string) => `undid a stamp change of ${name}`,
    prize_given: (name: string) => `gave ${name} a prize`,
    member: {
      added: (name: string) => `added ${name} as a member`,
      addedMany: (n: number) => `added ${n} members`,
      name: (name: string) => `changed the name of ${name}`,
      phone: (name: string) => `changed the mobile number of ${name}`,
      email: (name: string) => `changed the email of ${name}`,
      starter_pin: (name: string) => `gave ${name} a starter PIN`,
    },
    price_changed: (item: string) => `changed the price of ${item}`,
    // T235.
    stock_started: (what: string) => `started counting ${what}`,
    stock_counted: (what: string) => `counted ${what}`,
    stock_added: (n: number, item: string) => `added ${n} ${item} to the stock`,
    stockSizes: (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`,
    stockOff: (missing: number, extra: number) =>
      missing > 0 && extra > 0
        ? `${missing} missing, ${extra} extra`
        : missing > 0
          ? `${missing} missing`
          : extra > 0
            ? `${extra} extra`
            : 'All there',
    item_sold_out: (item: string) => `marked ${item} sold out`,
    item_back: (item: string) => `put ${item} back on sale`,
    account_added: 'added a way to pay',
    account_changed: 'changed a way to pay',
    account_removed: 'removed a way to pay',
    person_added: (name: string) => `added ${name} to the team`,
    job_changed: (name: string) => `changed the job of ${name}`,
    person_off: (name: string) => `turned off the login of ${name}`,
    person_on: (name: string) => `turned the login of ${name} back on`,
    pin_new: (name: string) => `made a new PIN for ${name}`,
    device_added: (name: string) => `let ${name} in`,
    device_off: (name: string) => `logged ${name} out`,
    limit_changed: 'changed how much a cashier can give alone',
    voucher_added: (code: string) => `made the voucher ${code}`,
    voucher_changed: (code: string) => `changed the voucher ${code}`,
    voucher_off: (code: string) => `turned off the voucher ${code}`,
    voucher_on: (code: string) => `turned the voucher ${code} back on`,
    voucher_removed: (code: string) => `removed the voucher ${code}`,
    link_changed: (link: string) => `changed the shop link to ${link}`,
    // T231: "gave a senior discount on order #012".
    discount: (what: string, order: string) => `gave ${what} on ${order}`,
    discountOf: { pesos: 'a discount', senior: 'a senior discount', pwd: 'a PWD discount' },
    discount_off: (order: string) => `took the discount off ${order}`,
    // T232.
    drawer_opened: 'opened the cash drawer with',
    drawer_closed: {
      own: 'closed the cash drawer',
      others: (whose: string) => `closed ${whose}`,
    },
    cash_out: 'took cash from the drawer',
    cash_in: 'put cash in the drawer',
    shop_busy: 'set the shop to Busy',
    shop_paused: 'paused the shop',
    shop_opened: 'opened the shop for orders again',
  },
  order: (no: string) => `Order ${no}`,
  // Inside a sentence.
  theOrder: (no: string) => `order ${no}`,
  by: (method: string) => `By ${method}`,
  // The same card on more orders of one day (T231): often a family, sometimes a trick.
  cardAgain: (n: number) =>
    `This card was used on ${n} other ${n === 1 ? 'order' : 'orders'} that day`,
  fromTo: (before: string, after: string) => `${before} to ${after}`,
  menuPrize: 'From the menu',
} as const;

/** "GCash ending 4821". */
export const accountWithEnding = (name: string, ending: string) => `${name} ending ${ending}`;

/** The rows behind an order's money, on its panel. */
export const orderPaymentWords = {
  title: 'Money on this order',
  paid: 'Paid',
  photo: 'From a payment photo',
  copied: 'From before we kept each payment',
  bySupport: 'By Smart App PH',
  cause: {
    smaller_order: 'The order got smaller',
    cancelled: 'The order was cancelled',
    returned: 'Items came back',
  } satisfies Record<GiveBackCause, string>,
  gaveBack: 'Given back',
} as const;

/** Lines whose amount is shown big, beside the words. */
export function activityAmount(line: ActivityLine): number | null {
  switch (line.kind) {
    case 'give_back':
    case 'asked':
    case 'photo_approved':
    case 'discount':
    case 'discount_off':
    case 'drawer_opened':
    case 'cash_out':
    case 'cash_in':
      return line.amount;
    case 'cancelled':
      return line.amount > 0 ? line.amount : null;
    default:
      return null;
  }
}
