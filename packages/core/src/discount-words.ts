// Words for a discount at the counter (T231). Their own file, so only the screens that use them load them.
import type { CardKind } from './schemas/ask-enums.js';
import type { DiscountKind } from './schemas/discounts.js';

const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

export const discountWords = {
  title: 'Discount',
  add: 'Add a discount',
  // What it is: the two cards, or pesos.
  tiles: {
    senior: 'Senior',
    pwd: 'PWD',
    voucher: 'Voucher',
    pesos: 'Pesos off',
  } satisfies Record<CardKind | 'voucher' | Exclude<DiscountKind, 'cards'>, string>,
  tilesAria: 'What kind of discount',
  // Cards.
  look: 'Look at the card first. The law asks you to keep the name and number.',
  cardNo: 'Number on the card',
  cardNoOf: { senior: 'Senior card number', pwd: 'PWD card number' } satisfies Record<
    CardKind,
    string
  >,
  cardName: 'Name on the card',
  another: 'Add another card',
  removeCard: (n: number) => `Take off card ${n}`,
  cardOf: (n: number) => `Card ${n}`,
  share: 'Who eats this order?',
  shareLine: {
    one: 'Only the card holder',
    many: (cards: number, n: number) => `${cards} of ${people(n)}: 20% off their share`,
  },
  less: 'One less',
  more: 'One more',
  people,
  numberShort: 'Type the number on the card.',
  nameMissing: 'Type the name on the card.',
  twice: 'This card is here twice.',
  // Pesos off.
  amount: 'Pesos off',
  quick: 'Quick amounts',
  why: 'Why?',
  howMuch: 'How much comes off?',
  tellWhy: (amount: string) => `${amount} off · tell us why`,
  tooMuch: (total: string) => `More than the items cost (${total}).`,
  // Every kind.
  theyPay: 'They pay',
  take: (amount: string) => `Take ${amount} off`,
  takeOff: 'Take off',
  remove: 'Take the discount off',
  removed: 'Discount taken off',
  voucherOff: 'Voucher taken off',
  keep: 'Keep it',
  // The yes ran out before the order was made.
  ended: 'The yes ended, so the discount is off. Ask again.',
  saved: (amount: string) => `${amount} taken off`,
  saving: 'Saving',
  // The yes.
  yesPay: (amount: string) => `They pay ${amount}`,
  costsNow: (amount: string) => `It costs ${amount} now`,
  yesBody: 'The sale is smaller than when you asked, so less comes off.',
  finishFirst: 'Finish the discount first',
  instead: (amount: string) => `Take ${amount} off instead`,
  insteadLine: 'You can give this much alone.',
  full: 'Charge the full price',
  waiting: (amount: string) => `Waiting for a yes · ${amount} off`,
  waitingLine: 'Tap to open it',
  saidNo: (name: string) => `${name} said no`,
  noAnswer: 'Nobody answered',
  seeWhy: 'Tap to see what to do',
  // The row once it is on.
  row: {
    cards: (kinds: readonly CardKind[]) =>
      [...new Set(kinds)]
        .sort((a, b) => b.localeCompare(a))
        .map((k) => ({ senior: 'Senior', pwd: 'PWD' })[k])
        .join(' and '),
    // "Maya Santos ••4567", or "2 cards, 4 people".
    card: (name: string, ending: string) => `${name} ••${ending}`,
    many: (cards: number, n: number) => `${cards} cards, ${people(n)}`,
    shared: (n: number) => `shared by ${n}`,
    why: (why: string, name: string | null) => (name === null ? why : `${why} · ${name} said yes`),
  },
  // The order panel.
  onOrder: 'Discount',
  gave: (name: string) => `${name} gave it`,
  gaveYes: (name: string, boss: string) => `${name} gave it, ${boss} said yes`,
  confirmOff: {
    title: 'Take the discount off?',
    line: (total: string) => `The order goes back to ${total}.`,
    // T241: their code still works another day.
    voucherTitle: (code: string) => `Take ${code} off?`,
    voucher: (total: string) =>
      `The order goes back to ${total}, and the customer can use the code another time.`,
    button: 'Take it off',
  },
  // The food law, once, where the owner reads about it.
  law: 'Food shops give 20% to seniors and PWDs by law, for their own share.',
} as const;
