// Words for stock counts (T235). Their own file, so only the screens that use them load them.
const things = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Menu › Stock. */
export const stockWords = {
  tab: 'Stock',
  choose: 'Choose items',
  show: 'Show',
  tiles: {
    all: 'Counted',
    low: 'Running low',
    out: 'Sold out',
    fine: (n: number) => (n === 1 ? '1 is fine' : `${n} are fine`),
    buySoon: 'Buy soon',
    buyNow: 'Buy now',
    none: 'None right now',
  },
  list: 'Stock',
  // On the item itself, when the count says none are left.
  outByCount: 'None left in your stock count. Add what came in to sell it again.',
  openStock: 'Open Stock',
  errorTitle: 'Stock did not load',
  nothingHere: 'Nothing here right now',
  left: 'left',
  add: 'Add',
  addTo: (name: string) => `Add ${name}`,
  lasts: {
    until: (time: string) => `Enough until about ${time}`,
    today: 'Enough for today',
    days: (n: number) => `Enough for about ${things(n, 'day', 'days')}`,
    unknown: 'Every sale takes one off',
    out: 'Sold out in your app',
    // Sold at the counter past the last one.
    over: (n: number) => `Sold ${n} more than you counted`,
  },
  // More on the shelf than can be sold, because open orders still take some.
  promised: (n: number) => `${n} more for open orders`,
  notYet: {
    title: (n: number) => `${things(n, 'size has', 'sizes have')} no count yet`,
    body: 'They sell as usual until you count them.',
    act: 'Count now',
  },
  buy: {
    title: 'What to buy',
    line: 'Made from what is running low',
    noneTitle: 'Nothing to buy',
    none: 'What runs low writes itself here, with how many to buy.',
    noneLeft: 'None left',
    someLeft: (n: number) => `${n} left`,
    buy: 'Buy',
    send: 'Copy the list',
    copied: 'List copied. Paste it in Messenger',
    cantCopy: 'Your browser didn’t copy it. Try again',
    // The copied text itself.
    head: (shop: string, date: string) => `To buy for ${shop}, ${date}`,
    row: (name: string, n: number) => `${n} x ${name}`,
  },
  fast: {
    title: 'Going fastest',
    line: 'Never run out of these',
    aDay: 'a day',
  },
  fill: {
    now: 'Now',
    onShelf: 'On the shelf',
    doing: 'What are you doing',
    came: 'New stock came',
    counted: 'I counted it',
    how: (mode: 'add' | 'fix') => (mode === 'add' ? 'How many came' : 'How many are there'),
    less: 'One less',
    more: 'One more',
    quick: 'Add more',
    note: 'Every sale takes one off. At zero your app says Sold out by itself.',
    countNote: (n: number) =>
      `Count all that you see. ${things(n, 'is', 'are')} for open orders, we take ${n === 1 ? 'it' : 'them'} off.`,
    save: (left: number) => `Save, ${left} left`,
    saving: 'Saving',
    saved: (name: string, left: number) => `${name}: ${left} left`,
    changed: 'One was sold while you counted. Here is the new number.',
  },
  start: {
    title: 'Pick what to count',
    body: 'Only the things that run out. You can change this any time.',
    tip: 'Do you make it fresh every day? A daily limit fits better. It is in the item’s own page.',
    countTitle: 'How many do you have now?',
    countBody: 'Leave one empty to count it later. Every sale then takes one off by itself.',
    all: (n: number) => `All ${n}`,
    none: 'None',
    tap: 'Tap the ones that run out',
    picked: (n: number) => `${n} picked`,
    next: 'Count them',
    back: 'Back',
    save: (n: number) => `Save ${things(n, 'count', 'counts')}`,
    saved: (n: number) => `${things(n, 'count', 'counts')} saved`,
    thenPick: 'Then pick here what to count.',
  },
  chooser: {
    title: 'Choose items to count',
    save: 'Save',
    next: 'Next',
    stopped: (n: number) => `${things(n, 'item is', 'items are')} not counted any more`,
  },
} as const;

/** New order and the kitchen: a count helps, a person decides. */
export const stockSellWords = {
  left: (n: number) => `${n} left`,
  noneLeft: 'None left',
  // The cart, when it takes more than the count says.
  over: (name: string, left: number) =>
    left <= 0
      ? `The count says no ${name} left. You can still sell it if you see one.`
      : `The count says ${left} ${name} left. You can still sell more if you see them.`,
  // What ran out: the count said so, not a person.
  countFirst: 'The stock count says none are left. Add the new stock in Menu, Stock.',
  // Cancel an order whose items were made already.
  gone: 'The items are used up',
  goneLine: 'Leave this off to put them back in your stock count.',
} as const;
