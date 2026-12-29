// Words for Starter and Pro (T225). Their own file, so only the screens that use them load them.
import type { PlanTier } from './schemas/enums.js';

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
const months = (n: number) => `${n} ${n === 1 ? 'month' : 'months'}`;

/** Settings › Starter and Pro: both plans side by side, moving up and going back. */
export const proWords = {
  title: 'Starter and Pro',
  line: 'What each plan does for your shop, and how to move between them.',
  status: {
    starter: 'You are on Starter',
    pro: 'You are on Pro',
    business: 'You are on Business',
  } satisfies Record<PlanTier, string>,
  tag: 'Pro',
  yours: 'Your plan',
  free: (date: string) => `Free until ${date}`,
  paid: (date: string) => `Paid until ${date}`,
  tiles: {
    starter: 'For one owner. Your own app, orders, messages and a stamp card.',
    pro: 'For a shop with staff. Everything in Starter, plus the parts below.',
  },
  move: 'Move to Pro',
  today: (amount: string) => `${amount} today`,
  messageUs: 'Message us to move',
  partsAria: 'What Pro adds',
  aboutAria: 'About this part',
  pageAlt: (name: string) => `The ${name} page`,
  waiting: 'Opens when your payment is checked',
  both: 'In both plans',
  bothList: {
    app: 'Your own app',
    ways: 'Walk-in, pickup, delivery',
    orders: 'Orders and New order',
    menu: 'Menu',
    messages: 'Messages',
    members: 'Members and stamps',
    news: 'News',
  },
  checking: {
    title: 'We are checking your payment',
    line: 'Usually the same day. Starter keeps working, and Pro opens by itself.',
  },
  leaving: {
    title: (date: string) => `Starter from ${date}`,
    line: 'Pro stays open until then. Nothing is deleted.',
    paidLine: 'Your Starter days are already paid. Message us to stay on Pro.',
    keep: 'Keep Pro',
    kept: 'You keep Pro',
  },
  goBack: 'Go back to Starter',
  groups: {
    trust: 'Trust your team',
    counter: 'Move faster at the counter',
    know: 'Know your numbers',
    back: 'Bring customers back',
  },
  features: {
    team: {
      name: 'Staff logins',
      line: 'Up to 5 people, each with their own PIN',
      points: [
        'They tap their face and type 4 numbers, on your tablet or their phone',
        'A cashier sells, a manager runs the day, prices and settings stay yours',
        'You pick how much a cashier may give alone',
      ],
      where: 'Team',
      open: 'Open Team',
    },
    approvals: {
      name: 'A yes for big money',
      line: 'Money back over your limit waits for your yes',
      points: [
        'Your phone rings with the amount, the item and who asks',
        'A manager beside the cashier can type their PIN instead',
        'Nobody can answer? The cashier promises it, and you send it later',
      ],
      where: 'Team, Jobs',
      open: 'Set the limit',
    },
    activity: {
      name: 'Activity',
      line: 'Who did what, with every peso that went out',
      points: [
        'Money given back, discounts, prices and stamps by hand',
        'Tap a line to open its order or member',
        'Nobody can delete or change the list, not even you',
      ],
      where: 'Team, Activity',
      open: 'Open Activity',
    },
    discounts: {
      name: 'Discounts',
      line: 'Senior, PWD and pesos off, right under the total',
      points: [
        'Food shops: 20% off a senior’s or PWD’s own share, worked out for you',
        'The name and card number are kept, as the law asks',
        'Pesos off needs a reason, and your yes when it is over your limit',
      ],
      where: 'New order',
      open: 'Open New order',
    },
    kitchen: {
      name: 'Kitchen screen',
      line: 'A tablet that shows only what to make or pack',
      points: [
        'New orders arrive by themselves, with a sound',
        'Late ones stand out from across the room',
        'Tap what is done, no paper',
      ],
      where: 'Orders',
      open: 'Open the screen',
    },
    emails: {
      name: 'Order emails',
      line: 'New orders reach your email too',
      points: [
        'An email for each new order and each payment to check',
        'Send them to one inbox your shop shares',
        'Turn each kind on or off',
      ],
      where: 'Settings, Notifications',
      open: 'Open Notifications',
    },
  },
  bill: {
    steps: { bill: 'What you pay', send: 'Send it', show: 'Show us' },
    howLong: 'How long',
    pro: (n: number) => `Pro, ${months(n)}`,
    freeMonth: '1 month free',
    unused: 'Starter days you did not use',
    left: (n: number) => `${days(n)} left`,
    freeDays: 'Your free days',
    freeDaysLine: 'Added to your Pro days',
    plus: (n: number) => `+${days(n)}`,
    today: 'Today',
    until: (date: string) => `Pro until ${date}`,
    worksTitle: 'Starter keeps working while we check',
    worksLine: 'Pro opens by itself, usually the same day.',
    staysTitle: 'Nothing moves and nothing is lost',
    staysLine: 'Your menu, orders and members stay where they are.',
    pay: (amount: string) => `Pay ${amount}`,
    after: (price: string) => `Then ${price} a month. Go back to Starter anytime.`,
    back: 'Back',
    sent: 'I sent it',
    done: 'Sent. We check it soon',
    changed: 'The amount changed. Look at it again, then pay.',
  },
  back: {
    title: 'Go back to Starter?',
    line: (date: string, price: string) => `Pro stays open until ${date}. Then ${price} a month.`,
    stops: 'These stop',
    stays: 'These stay',
    stopList: [
      'The Team page and staff logins. What was done is still written down',
      'The Kitchen screen',
      'New discounts. Orders that have one keep it',
      'Emails for new orders. Alerts on your phone keep working',
    ],
    stayList: [
      'Your app, menu, orders and messages',
      'Members and their stamps',
      'Everything you saved while on Pro',
    ],
    confirm: (date: string) => `Go back on ${date}`,
    planned: (date: string) => `Starter from ${date}`,
  },
  // The plan's own card and payments, for a shop that is or was on Pro.
  plan: {
    next: (tier: string, date: string) => `${tier} from ${date}`,
    paysFor: (tier: string) => `This pays for ${tier}, after your paid days.`,
    movedUntil: (tier: string, date: string) => `${tier} until ${date}`,
    paidFor: (tier: string, length: string) => `${tier}, ${length}`,
    less: (amount: string) => `${amount} off for unused Starter days`,
  },
} as const;

/** Super Admin: moving a shop between plans and the money that goes with it. */
export const adminPlanWords = {
  next: 'Next plan',
  nextValue: (tier: string, date: string) => `${tier} from ${date}`,
  payFor: 'This pays for',
  payForAria: 'What this payment is for',
  stay: (tier: string) => `More ${tier}`,
  move: 'Move to Pro',
  moveLine: (unused: string, n: number) => `${unused} off for ${days(n)} of Starter not used.`,
  moveFree: (n: number) => `${days(n)} free stay on top.`,
  moveNone: 'Their paid days are worth more than 6 months of Pro. Move them without a payment.',
  toPro: 'Move to Pro, no payment',
  toStarter: 'Back to Starter now',
  keepPro: 'Keep on Pro',
  confirm: {
    pro: {
      title: (shop: string) => `Move ${shop} to Pro?`,
      line: 'Pro opens now. Their paid days stay the same, and the next payment is at the Pro price.',
      button: 'Move to Pro',
      done: (shop: string) => `${shop} is on Pro`,
    },
    keep: {
      title: (shop: string) => `Keep ${shop} on Pro?`,
      line: 'They no longer go back to Starter. The next payment is at the Pro price.',
      button: 'Keep on Pro',
      done: (shop: string) => `${shop} stays on Pro`,
    },
    starter: {
      title: (shop: string) => `Move ${shop} back to Starter?`,
      line: 'Pro closes now. Their paid days stay the same, and nothing is deleted.',
      button: 'Back to Starter',
      done: (shop: string) => `${shop} is on Starter`,
    },
  },
  // The founder's reminder while a payment for the move waits.
  approveMoves: 'Approving this moves the shop to Pro.',
  payment: (tier: string, length: string) => `${tier}, ${length}`,
  credit: (amount: string) => `${amount} off for unused Starter days`,
  activity: {
    moved_to_pro: 'Moved to Pro',
    starter_planned: (date: string) => `The owner goes back to Starter on ${date}`,
    kept_pro: 'Keeps Pro',
    back_to_starter: 'Back on Starter',
    back_to_starter_voided: 'Back on Starter, because the Pro payment was voided',
  },
} as const;
