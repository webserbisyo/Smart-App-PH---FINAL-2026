// Words for the cash drawer (T232): My drawer, cash out and in, and Team › Drawers. Their own file, so only the screens
// that use them load them.
import type { CashInWhy, CashOutWhy } from './schemas/ask-enums.js';

const orders = (n: number) => `${n} ${n === 1 ? 'order' : 'orders'}`;

/** Why cash goes out, and why it comes in, as the buttons say it. */
export const CASH_OUT_WHY: Readonly<Record<CashOutWhy, string>> = {
  supplies: 'Buy supplies',
  rider: 'Pay a rider',
  change: 'Get change',
  safe: 'Put in the safe',
  staff: 'Pay staff',
  other: 'Something else',
};
export const CASH_IN_WHY: Readonly<Record<CashInWhy, string>> = {
  float: 'More for change',
  change: 'Change came back',
  unused: 'Not used',
  other: 'Something else',
};

/** What a line says it was for: their own words when it was something else. */
export const cashOutFor = (why: CashOutWhy, note: string | null): string =>
  note ?? CASH_OUT_WHY[why];
export const cashInFor = (why: CashInWhy, note: string | null): string => note ?? CASH_IN_WHY[why];

export const drawerWords = {
  title: 'My drawer',
  errorTitle: 'Can’t open the drawer',
  unsent: (n: number) =>
    n === 1
      ? '1 sale on this phone is not sent yet. Send it first, so the count comes out right.'
      : `${n} sales on this phone are not sent yet. Send them first, so the count comes out right.`,
  offline: 'No internet here. You can count and take cash out once you are back online.',
  saving: 'Saving',
  // Counting. A coin under one peso has its own sign.
  piece: (centavos: number) =>
    centavos < 100 ? `${centavos}¢` : `₱${(centavos / 100).toLocaleString('en-PH')}`,
  counted: 'You counted',
  addOne: (piece: string, n: number) => `Add one ${piece}. ${n} counted`,
  takeOne: (piece: string) => `Take one ${piece} away`,
  howMany: (piece: string) => `How many ${piece}`,
  typeIt: 'Type how many',
  tapIt: 'Tap instead',
  tapToCount: 'Tap the bills to count',
  startOver: 'Start over',
  // The start.
  hello: (name: string) => `Good day, ${name}`,
  helloOwner: 'Good day',
  first: 'Count the cash inside before the first order. Tap once for each bill.',
  start: (amount: string) => `Start with ${amount}`,
  startEmpty: 'Start with no cash',
  opened: 'Your drawer is open',
  // Somebody else's drawer is open.
  others: (name: string) => `${name}’s drawer is open`,
  othersLine: 'The cash you take goes in it too. Count it when you take over.',
  takeOver: 'Count and take over',
  takeOverTitle: (name: string) => `Count ${name}’s cash`,
  takeOverLine: 'Count it together if they are still here. After this it is your drawer.',
  closeFor: 'Count and close it',
  closeForLine: 'At the end of the day, or when they went home',
  theOwner: 'the owner',
  // Open.
  hi: (name: string) => `Hi ${name}`,
  hiOwner: 'Hi',
  openSince: (time: string) => `Drawer open since ${time}`,
  inARow: (n: number) => `Exact ${n} times in a row`,
  facts: {
    orders: (n: number) => (n === 1 ? 'order' : 'orders'),
    stamps: (n: number) => (n === 1 ? 'stamp given' : 'stamps given'),
    members: (n: number) => (n === 1 ? 'new member' : 'new members'),
  },
  newOrder: 'New order',
  out: { title: 'Take cash out', line: 'Supplies, a rider, the safe' },
  in: { title: 'Put cash in', line: 'More change, or what was not used' },
  close: { title: 'Count and close', line: 'The end of your shift' },
  today: 'What you did today',
  nothingYet: 'Nothing yet. Your orders and stamps show here.',
  // The end.
  countAll: 'Count all the cash inside',
  hidden: 'What it should be stays hidden',
  again: {
    title: 'Not the same yet. Count once more',
    line: 'Look for bills stuck together, coins in the corner, and the ₱20 coins.',
  },
  closeWith: (amount: string) => `Close with ${amount}`,
  takeWith: (amount: string) => `Take over with ${amount}`,
  sure: (amount: string) => `Yes, it is ${amount}`,
  closeEmpty: 'Close with no cash',
  back: 'Back',
  result: {
    exact: 'Exact!',
    off: 'Drawer closed',
    streak: (n: number, name: string) =>
      n > 1 ? `${n} in a row. Nice work, ${name}.` : `Nice work, ${name}.`,
    thanks: (name: string) => `Thank you, ${name}. The owner will check the count.`,
    ownerExact: 'What you counted is what should be there.',
    ownerOff: 'See how much it was off in Team, Drawers.',
    // Somebody else's drawer that was counted.
    yours: 'This drawer is yours now',
    othersExact: (name: string) => `${name}’s cash was exact.`,
    othersOff: 'The owner will check the count.',
    othersClosed: (name: string) => `${name}’s drawer is closed`,
  },
  next: 'Done, next person',
  seeAll: 'See the drawers',
  openAgain: 'Open a new drawer',
  // Cash out and in.
  move: {
    steps: { amount: 'How much', yes: 'Get a yes', take: 'Take' },
    howMuch: 'How much?',
    quick: 'Quick amounts',
    amount: 'Another amount',
    other: 'Another amount',
    whatFor: 'What for?',
    whereFrom: 'Where is it from?',
    note: 'What is it for?',
    noteHint: 'Like: water delivery',
    pick: 'Pick an amount',
    pickWhy: (amount: string) => `${amount} · what for?`,
    pickFrom: (amount: string) => `${amount} · where is it from?`,
    takeOut: (amount: string) => `Take ${amount}`,
    takeFrom: 'Take from the drawer',
    tookIt: 'I took it',
    putIn: (amount: string) => `Put ${amount} in`,
    out: (amount: string) => `${amount} taken out`,
    in: (amount: string) => `${amount} put in`,
    saving: 'Saving',
    saved: (name: string | null) => `Saved under your name${name ? `, ${name}` : ''}.`,
  },
  // New order, when no drawer is open.
  noDrawer: { line: 'No drawer is open. This cash will not be in any count.', link: 'Count first' },
} as const;

/** Team, Drawers: the owner and the managers. */
export const teamDrawerWords = {
  tab: 'Drawers',
  title: 'Cash drawers',
  errorTitle: 'Can’t open the drawers',
  start: {
    title: 'Know if the cash is right',
    body: 'A drawer opens when a cashier counts the starting cash.',
    steps: [
      { title: 'Count at the start', body: 'Like ₱1,000 for change.' },
      { title: 'Sell as usual', body: 'We add up every cash payment.' },
      { title: 'Count at the end', body: 'We say if it is exact, short or extra.' },
    ],
    open: 'Open a drawer',
  },
  whose: (name: string) => `${name}’s drawer`,
  yours: 'Your drawer',
  owners: 'The owner’s drawer',
  isOpen: (whose: string) => `${whose} is open`,
  insideNow: (time: string) => `Should be inside now · since ${time}`,
  openSince: (time: string) => `Open since ${time}`,
  hiddenOpen: 'You see how much should be inside after it is counted.',
  none: { title: 'No drawer is open', body: 'A cashier counts the starting cash to open one.' },
  exact: {
    title: 'Exact drawers',
    of: (n: number, all: number) => `${n} of ${all}`,
    none: 'None counted yet',
    lately: 'The last 30 days',
    streak: (name: string, n: number) => `${name} was exact ${n} times in a row`,
  },
  // Cash that no count will find.
  loose: {
    title: (amount: string) => `${amount} went in no drawer today`,
    line: (n: number) => `${orders(n)} paid in cash while no drawer was open.`,
  },
  look: 'Look at these',
  closed: 'Closed drawers',
  older: 'Show older',
  end: 'That is everything.',
  between: (from: string, to: string) => `${from} to ${to}`,
  shouldBe: (amount: string) => `Should be ${amount}`,
  countedLine: (amount: string) => `Counted ${amount}`,
  gap: {
    exact: 'Exact',
    short: (amount: string) => `${amount} short`,
    extra: (amount: string) => `${amount} extra`,
    none: 'Not counted',
  },
  talked: (name: string) => `I talked to ${name}`,
  checked: 'I checked it',
  lookedBy: (name: string, day: string) => `${name} looked at it · ${day}`,
  youLooked: (day: string) => `You looked at it · ${day}`,
  saved: 'Saved',
  // One drawer.
  openIt: (whose: string) => `Open ${whose}`,
  sums: 'How it adds up',
  opening: 'Counted at the start',
  cashIn: (n: number) => `Cash from ${orders(n)}`,
  late: (money: string, n: number) =>
    n === 1
      ? `${money} is from a sale made without internet. It reached us after the count, so the result changed.`
      : `${money} is from ${n} sales made without internet. They reached us after the count, so the result changed.`,
  cashBack: 'Given back in cash',
  movedOut: 'Taken out',
  movedIn: 'Put in',
  should: 'Should be inside',
  wasCounted: 'Counted at the end',
  difference: 'Difference',
  firstTry: (amount: string) => `The first count was ${amount}.`,
  twice: 'Counted twice, the same both times.',
  countedBy: (name: string) => `Counted by ${name}`,
  skipped: 'Closed without counting.',
  // The count at the start against the end of the drawer before it.
  before: (name: string, amount: string) =>
    `The drawer before, ${name}’s, was closed with ${amount}.`,
  beforeMine: (amount: string) => `Your drawer before this one was closed with ${amount}.`,
  gapBefore: {
    less: (amount: string) => `${amount} was taken out in between.`,
    more: (amount: string) => `${amount} was put in between.`,
  },
  moves: 'Cash out and in',
  noMoves: 'Nothing was taken out or put in.',
  saidYes: (name: string) => `${name} said yes`,
  // A drawer somebody forgot.
  forgot: 'Somebody forgot to close it?',
  skip: {
    button: 'Close without counting',
    title: 'Close it without counting?',
    line: 'Nobody will know if the cash was right. Count it instead if the cash is still there.',
    keep: 'Keep it open',
    yes: 'Close it',
    done: 'Drawer closed',
  },
  countIt: 'Count it',
  // Home.
  home: {
    short: (whose: string, amount: string, day: string) => `${whose} was ${amount} short ${day}`,
    extra: (whose: string, amount: string, day: string) => `${whose} had ${amount} extra ${day}`,
    notCounted: (whose: string, day: string) => `${whose} was not counted ${day}`,
    open: (whose: string, day: string) => `${whose} is still open since ${day}`,
    more: (n: number) => `${n} more to look at.`,
    line: 'Talk to them, then mark it.',
    openLine: 'Count it, or close it.',
  },
} as const;

/** The end-of-day slip (T247): printed, saved as a picture, and signed. */
export const daySlipWords = {
  title: 'End-of-day slip',
  // On the button.
  print: 'Print slip',
  see: 'Print the day’s slip',
  save: 'Save picture',
  hint: 'Put it in the envelope with the cash.',
  owner: 'Owner',
  support: 'Smart App PH',
  open: 'Open',
  drawerOf: 'Drawer of',
  countedBy: 'Counted by',
  closedBy: 'Closed by',
  cash: 'Cash in the drawer',
  late: (amount: string) => `${amount} came from sales made without internet, after the count.`,
  sales: {
    title: 'Sales of the day',
    soFar: (time: string) => `Sales of the day until ${time}`,
    cash: 'Cash',
    toCheck: 'Payments to check',
    toCollect: 'Still to collect',
    total: (n: number) => `Total, ${orders(n)}`,
    // Taken off already, so they are said and never added.
    discounts: 'Discounts given',
    givenBack: 'Given back',
  },
  sign: { counted: 'Signed by who counted', checked: 'Signed by who checked' },
  footer: 'For the shop’s own records. Not an official receipt.',
} as const;
