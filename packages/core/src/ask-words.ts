// Words for a yes for big money and for items that came back (T230). Their own file, so only the screens that use
// them load them.
import type {
  AskCause,
  AskReply,
  AskStatus,
  DiscountWhy,
  ReturnReason,
} from './schemas/ask-enums.js';
import type { GiveBackCause, PaymentMethod } from './schemas/enums.js';
import { ordersWords } from './words.js';

const times = (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`;
const sentWays: Readonly<Record<PaymentMethod, string>> = ordersWords.ticket.methodShort;

export const RETURN_WHY: Readonly<Record<ReturnReason, string>> = {
  wrong: 'Wrong item',
  bad: 'Not good',
  mind: 'Changed mind',
  long: 'Took too long',
};

/** Why pesos come off an order (T231). */
export const DISCOUNT_WHY: Readonly<Record<DiscountWhy, string>> = {
  suki: 'Suki',
  many: 'Bought many',
  flaw: 'Small flaw',
  sorry: 'To say sorry',
};

const REPLIES: Readonly<Record<AskReply, { button: string; say: string }>> = {
  change_item: { button: 'Change the item instead', say: '“We’ll make you a new one right away.”' },
  check_item: { button: 'Check the item first', say: '“Let me check it with you first.”' },
  was_used: {
    button: 'It was already used',
    say: '“Sorry, we can’t give money back once it’s used.”',
  },
  call_me: { button: 'Call me first', say: '“One moment, I’m calling the owner.”' },
};

// What the money does, inside a sentence.
const DOES = {
  returned: 'give back',
  smaller_order: 'give back',
  cancelled: 'give back',
  discount: 'take off',
  cash_out: 'take out',
} as const satisfies Record<AskCause, string>;

/** The question in one line: a note over their own work, and the phone that rings. */
const asks = (cause: AskCause, name: string, amount: string) =>
  `${name} asks: ${DOES[cause]} ${amount}?`;

export const askWords = {
  // The question, as it is said at the counter.
  can: {
    returned: 'Can I give back',
    smaller_order: 'Can I give back',
    cancelled: 'Can I cancel this and give back',
    discount: 'Can I take off',
    cash_out: 'Can I take out',
  } satisfies Record<AskCause, string>,
  because: {
    smaller_order: 'The order got smaller',
    cancelled: 'The order is cancelled',
  } satisfies Record<Exclude<GiveBackCause, 'returned'>, string>,
  // The owner's and the manager's side.
  needsYes: (name: string) => `${name} needs your yes`,
  moreAfter: (n: number) => `${n} more waiting after this`,
  yes: {
    returned: 'Yes, give it back',
    smaller_order: 'Yes, give it back',
    cancelled: 'Yes, cancel it',
    discount: 'Yes, take it off',
    cash_out: 'Yes, take it',
  } satisfies Record<AskCause, string>,
  no: 'No',
  by: (method: PaymentMethod) => sentWays[method],
  firstToday: (name: string) => `First time ${name} asks this today.`,
  gaveToday: (name: string, n: number) => `${name} already gave money back ${times(n)} today.`,
  tookOffToday: (name: string, n: number) => `${name} already gave a discount ${times(n)} today.`,
  tookOutToday: (name: string, n: number) => `${name} already took cash out ${times(n)} today.`,
  askedToday: (name: string, n: number) => `${name} already asked ${times(n)} today.`,
  instead: (name: string) => `What should ${name} do instead?`,
  replies: REPLIES,
  justNo: 'Just say no',
  back: 'Back',
  goAhead: (name: string) => `${name} can go ahead`,
  toldNo: (name: string) => `${name} was told no`,
  tooLate: 'That question is over',
  stopped: (name: string) => `${name} doesn’t need it any more`,
  answeredFirst: (name: string, yes: boolean) => `${name} already said ${yes ? 'yes' : 'no'}`,
  // Home.
  title: 'Needs your yes',
  // A window of their own work is open, so the question waits behind this note.
  note: asks,
  // Pesos off a sale (T231): what the items cost, and what is left to pay.
  sale: 'New order',
  walkIn: 'Not a member',
  fromDrawer: 'From the drawer, for',
  itemsCost: 'Items',
  theyPay: 'They pay',
  // The cashier's side.
  steps: { pick: 'Pick', reason: 'Reason', yes: 'Get a yes', give: 'Give' },
  waiting: 'Waiting for a yes',
  late: 'No answer yet',
  waitingFor: (name: string) => `Waiting for ${name}`,
  rang: (names: readonly string[]) =>
    `${names.join(' and ')}’s ${names.length === 1 ? 'phone' : 'phones'} just rang. The first to answer is enough.`,
  onScreen: 'It shows on their screen now. The first to answer is enough.',
  dontKeep: 'Don’t keep your customer standing. Pick one below.',
  beside: 'Beside you? They can type their PIN',
  noPins: 'No PIN to type here. Call them, or give it back later.',
  noPinsDiscount: 'No PIN to type here. Call them.',
  typePin: (name: string) => `${name}, type your PIN`,
  to: (cause: AskCause) => `to ${DOES[cause]}`,
  pinOf: (name: string) => `${name}’s PIN`,
  later: 'Nobody can answer? Give it back later',
  laterLine: 'Take their number. The owner sends it when they see this.',
  neverMind: 'Never mind',
  answered: (name: string) => `${name} answered`,
  notThisTime: 'Not this time',
  youCanSay: 'You can say',
  stays: (amount: string) => `The ${amount} stays in the shop.`,
  fullPrice: 'They pay the full price.',
  staysInside: (amount: string) => `The ${amount} stays in the drawer.`,
  again: 'Ask again',
  ok: 'OK',
  over: {
    title: 'Nobody answered',
    body: 'The question ended after 15 minutes. You can ask again.',
    unused: 'The yes ended after 15 minutes. You can ask again.',
    stopped: 'This question is over',
    stoppedBody: 'You can ask again.',
  },
  offline: 'No internet here. The answer shows once you are back online.',
  noOne: 'Can’t show who can say yes',
  saidYes: (name: string) => `${name} said yes`,
  // On the order, while its question is still open and its window was closed.
  open: {
    waiting: (amount: string) => `Waiting for a yes · ${amount}`,
    yes: (name: string, amount: string) => `${name} said yes · ${amount}`,
    line: 'Tap to open it',
    use: 'Tap to give it back',
    useDiscount: 'Tap to take it off',
  },
  // The limit, under the button.
  limit: {
    always: 'This one needs a yes.',
    each: (each: string) => `Over ${each}, so this one needs a yes.`,
    day: (given: string) => `${given} went out today already, so this one needs a yes.`,
    left: (left: string) => `You can do this alone. ${left} more today after this.`,
  },
  askFor: (amount: string) => `Ask for a yes · ${amount}`,
} as const;

/** Give money back for items of a finished order, and what the order shows of it. */
export const giveBackWords = {
  title: 'Give money back',
  paid: 'Paid',
  what: 'What came back?',
  why: 'Why?',
  how: 'Give it back by',
  cash: 'Cash',
  lessOf: (name: string) => `One less ${name}`,
  moreOf: (name: string) => `One more ${name}`,
  ofQty: (n: number, of: number) => `${n} of ${of}`,
  free: 'Free prize',
  allBack: 'Came back already',
  someBack: (n: number) => `${n} came back already`,
  nothing: 'Nothing was paid for this',
  feeStays: 'The delivery fee stays with the shop.',
  pick: 'Pick what came back',
  tellWhy: (amount: string) => `${amount} · tell us why`,
  give: (amount: string) => `Give back ${amount}`,
  giveCash: (name: string) => `Give this cash to ${name}`,
  sendBy: (method: PaymentMethod, name: string) => `Send this by ${sentWays[method]} to ${name}`,
  giveBoth: (name: string) => `Give this back to ${name}`,
  part: (method: PaymentMethod, amount: string) => `${amount} ${sentWays[method]}`,
  gaveCash: 'I gave the cash',
  sent: 'I sent it',
  gaveBoth: 'I gave it back',
  saving: 'Saving',
  stampToo: 'If this order earned a stamp, it goes back too',
  saved: (name: string | null) =>
    `Saved under your name${name ? `, ${name}` : ''}. Sales change with it.`,
  done: (amount: string) => `${amount} given back`,
  // On the order.
  given: (why: ReturnReason) => `Given back · ${RETURN_WHY[why]}`,
  alone: (name: string) => `${name} did it alone`,
  owner: 'The owner',
  // The order's lines and its money after it.
  back: (n: number, of: number) => (n >= of ? 'Came back' : `${n} of ${of} came back`),
  givenBack: 'Given back',
  sold: 'Sold after that',
} as const;

/** "Give it back later": nobody could answer, so the shop keeps the number and sends it when somebody can. */
export const giveLaterWords = {
  to: (name: string) => `Send later to ${name}`,
  number: 'Their GCash or Maya number',
  placeholder: '0917 123 4567',
  readBack: 'Read it back to them, so it goes to the right person.',
  say: (amount: string) => `“The shop sends ${amount} to your number. Your order page shows it.”`,
  cancelToo: 'The order is cancelled now.',
  typeNumber: 'Type their number',
  promise: (amount: string) => `Promise ${amount} for later`,
  promised: (amount: string) => `${amount} promised for later`,
  // The owner's and the manager's side.
  send: (name: string) => `Send ${name} their money`,
  copy: 'Copy number',
  sameNumber: 'The number on the order',
  otherNumber: 'Not the number on the order. Call them first.',
  noNumber: 'The order has no number. Ask who took it.',
  how: 'How did you send it?',
  notThis: 'Not this one',
  sentIt: 'I sent it',
  sent: (amount: string) => `${amount} sent`,
  sentBy: (name: string) => `${name} already sent it. Don’t send it again.`,
  refusedBy: (name: string) => `${name} already said not to send it.`,
  refused: 'Marked as not sent',
  refuse: {
    title: 'Don’t send this money?',
    line: 'The customer’s order page says to message the shop.',
    button: 'Don’t send it',
  },
  // On the order.
  onOrder: (amount: string) => `${amount} still to send`,
  onOrderLine: 'Promised for later. The owner or a manager sends it.',
} as const;

/** The owner's phone rings. */
export const askPushWords = {
  title: asks,
  body: (no: string, why: string) => `Order ${no} · ${why}`,
  sale: (from: string, why: string) => `Items ${from} · ${why}`,
  drawer: (why: string) => `From the drawer · ${why}`,
} as const;

/** Activity: a question no money followed. `name` is who answered it. */
export const askedWords = {
  line: (order: string) => `asked to give money back on ${order}`,
  discount: (order: string | null) =>
    order === null ? 'asked to take money off a sale' : `asked to take money off ${order}`,
  drawer: 'asked to take cash from the drawer',
  end: {
    waiting: () => 'Waiting for an answer',
    yes: (name) => `${name} said yes, not used yet`,
    used: (name) => `${name} said yes`,
    no: (name) => `${name} said no`,
    stopped: () => 'Took it back',
    ended: () => 'Nobody answered in time',
    promised: () => 'Promised for later',
    sent: (name) => `${name} sent it`,
    refused: (name) => `${name} did not send it`,
  } satisfies Record<AskStatus, (name: string) => string>,
} as const;
