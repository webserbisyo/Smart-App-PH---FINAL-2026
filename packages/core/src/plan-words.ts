// The public Starter plan page (T168). Its own file, so shop pages never carry these words. Only what Starter
// does today: no unbuilt feature, no "Coming soon", no made-up numbers (AGENTS.md rule 7, decision T136).
// Prices come from PLAN_CATALOG and planAmount, never typed here.
import { formatPeso } from './rules/money.js';
import { PLAN_CATALOG, planAmount } from './rules/platform.js';
import { PLAN_TRIAL_DAYS } from './rules/settings.js';

export const PLANS_PATH = '/plans';

/** One line under a group: an id (the screen picks its icon), a title and one sentence. */
export interface PlanFeatureLine {
  id: string;
  title: string;
  line: string;
}

export interface PlanFeatureGroup {
  id: string;
  title: string;
  subtitle: string;
  lines: readonly PlanFeatureLine[];
}

export const planWords = {
  title: 'Starter plan',
  metaTitle: 'Starter plan · Smart App PH',
  metaDescription: (price: string, days: number) =>
    `Your own ordering app with a stamp card built in. ${price} a month, free for ${days} days. No cut per order.`,
  brand: 'Smart App PH by Webserbisyo',
  // The landing page's top bar (T184): page sections on laptops, and the sample shops always in sight.
  nav: {
    label: 'Page sections',
    how: 'How it works',
    stamps: 'Stamp card',
    price: 'Price',
    questions: 'Questions',
    samples: 'Try a sample shop',
    samplesShort: 'Samples',
    login: 'Log in',
    start: 'Start free',
  },
  eyebrow: 'For food and retail shops in the Philippines',
  headline: 'Your own ordering app. Customers who keep coming back.',
  intro:
    'Customers order from your own link, pay you by GCash or cash, and earn a stamp every time. No cut per order, no hidden fees.',
  heroStart: (days: number) => `Start ${days} days free`,
  heroSample: 'Open a sample shop',
  heroFacts: (price: string) => [
    `${price} a month after the trial`,
    'No card needed',
    '0% commission',
  ],
  // The recorded tour in the iPhone (T184): a real sample shop, so the words say what plays.
  tourLabel:
    'A sample shop on a phone: a customer orders, pays by GCash, gets a stamp and shop news, then the owner sees the order.',
  samples: {
    title: 'Try it like a customer',
    line: 'Five sample shops, food and retail. Order, get a stamp, see your receipt. Nothing is charged.',
    open: 'Open shop',
    openLabel: (name: string) => `Open ${name}, a sample shop`,
    all: 'See all sample shops',
  },
  card: {
    name: 'Starter',
    trialBadge: (days: number) => `${days} days free`,
    perMonth: '/ month',
    perDay: (price: string) => `Less than ${price} a day.`,
    sixTitle: (price: string) => `Or ${price} for 6 months`,
    sixLine: (free: number, perMonth: string) =>
      free > 0
        ? `Pay for ${6 - free}, get 6. That's about ${perMonth} a month.`
        : `That's ${perMonth} a month.`,
    sixBadge: '1 month free',
    start: (days: number) => `Start ${days} days free`,
    promises: ['No card needed to start', 'No cut per order, ever', 'Stop anytime'],
    payWith: 'You pay us by',
  },
  suki: {
    eyebrow: 'The main event',
    title: 'Turn first-timers into suki',
    intro:
      "Every order earns a stamp. Fill the card, get the prize. It's the reason customers order from your app instead of somewhere else.",
    videoLabel: "A sample customer's stamp card filling up until the prize is ready.",
    lines: [
      {
        id: 'stamp',
        title: 'A stamp for every order',
        line: 'Added by itself when the order is done. No paper cards to lose.',
      },
      {
        id: 'prize',
        title: 'A prize you choose',
        line: 'A free drink, free fries, ₱50 off. You pick it and how many stamps it takes.',
      },
      {
        id: 'members',
        title: 'Members you can see',
        line: 'Who your regulars are, how often they order and what they like.',
      },
      {
        id: 'news',
        title: 'Shop news to their phones',
        line: 'New item? Promo today? Tell your members with one tap.',
      },
      {
        id: 'welcome',
        title: 'A welcome stamp',
        line: 'New members get their first stamp when they turn on your news.',
      },
    ],
  },
  everything: {
    title: 'Everything in Starter',
    intro: 'No add-ons to buy. No limits on orders or menu items.',
  },
  groups: [
    {
      id: 'app',
      title: 'Your own app',
      subtitle: 'Yours to share, on any phone',
      lines: [
        {
          id: 'link',
          title: 'Your own shop link',
          line: 'yourshop.webserbisyo.com, ready for Facebook, Messenger and your posters.',
        },
        {
          id: 'install',
          title: 'Installs like an app',
          line: 'Customers add it to their home screen. No Play Store, no big download.',
        },
        {
          id: 'look',
          title: 'Your look',
          line: 'Your logo, your colours and your own opening screen.',
        },
        {
          id: 'menu',
          title: 'Unlimited menu',
          line: 'Photos, sizes, add-ons and as many items as you sell.',
        },
      ],
    },
    {
      id: 'orders',
      title: 'Orders, handled',
      subtitle: 'From the first tap to Done',
      lines: [
        {
          id: 'alerts',
          title: 'Order alerts on your phone',
          line: 'A ping for every new order and every payment photo.',
        },
        {
          id: 'paid',
          title: 'Paid straight to you',
          line: 'GCash, Maya, QR Ph, bank or cash. We never touch your money.',
        },
        {
          id: 'counter',
          title: 'Counter orders',
          line: 'Ring up walk-ins in the same order list as online orders.',
        },
        {
          id: 'delivery',
          title: 'Pickup and delivery',
          line: 'Your fees by distance or by area. Order now or for later.',
        },
        {
          id: 'print',
          title: 'Printed tickets',
          line: 'For the kitchen or packing table, on 58 or 80 mm paper.',
        },
      ],
    },
    {
      id: 'know',
      title: 'Know your shop',
      subtitle: 'The numbers that matter, on Home',
      lines: [
        {
          id: 'sales',
          title: 'Sales at a glance',
          line: 'Today, this week and your best sellers.',
        },
        {
          id: 'calendar',
          title: 'Orders calendar',
          line: 'See your busy days and orders booked for later.',
        },
        {
          id: 'messenger',
          title: 'Messenger on every order',
          line: 'Customers reach you in one tap from their receipt.',
        },
      ],
    },
    {
      id: 'help',
      title: 'We help you start',
      subtitle: 'A real person, not a ticket',
      lines: [
        {
          id: 'setup',
          title: 'Set up with you',
          line: 'Send your menu photo and logo, and we set it up together.',
        },
        {
          id: 'posters',
          title: 'QR posters, ready to print',
          line: 'Table and counter posters straight from Settings.',
        },
        {
          id: 'storage',
          title: '500 MB for photos',
          line: 'Room for item photos and payment proofs.',
        },
        {
          id: 'yours',
          title: 'Your customers stay yours',
          line: 'Their details are for your shop only. We never sell them.',
        },
      ],
    },
  ] satisfies readonly PlanFeatureGroup[],
  steps: {
    title: 'Three steps to your own app',
    signup: { title: 'Sign up in 5 minutes', line: 'Your name, email, shop name and type.' },
    live: {
      title: (days: number) => `Go live, free for ${days} days`,
      line: 'Add your items, logo, hours and how customers pay. We check and turn it on.',
    },
    pay: {
      title: (price: string) => `Keep going for ${price} a month`,
      line: 'Pay by GCash or Maya in the app. We confirm within 1 working day.',
    },
  },
  questions: {
    title: 'Questions',
    intro: 'Something else? Email us and a real person answers.',
    moreTitle: 'Need staff logins, stock counts or a full POS?',
    moreLine:
      "Those belong to bigger plans we are building now. Tell us what your shop needs and you'll hear first.",
    moreLink: 'Tell us what you need',
    items: [
      {
        q: 'Is there a free trial?',
        // Says 14 days: plan-words.test.ts fails if PLAN_TRIAL_DAYS changes without this line.
        a: 'Yes, 14 days from the day your shop goes live. No card and no payment details at sign-up.',
      },
      {
        q: 'Do you take a cut of my sales?',
        a: 'No. The monthly plan is the only fee. Customers pay you directly, and the money is yours.',
      },
      {
        q: 'Do my customers need to download an app?',
        a: 'No. They open your link. They can add it to their home screen so it opens like an app.',
      },
      {
        q: 'How do I pay for Starter?',
        a: 'By GCash or Maya. In your dashboard open Settings, then Plan, send the amount and upload the receipt. We confirm within 1 working day.',
      },
      {
        q: 'What if I stop paying?',
        a: 'We remind you before the due date. After a short grace period your shop stops taking new orders until you pay. Your menu, members and history stay.',
      },
      {
        q: 'Can I stop anytime?',
        a: 'Yes. Tell us in the Billing chat and we close your shop on the day you pick.',
      },
    ],
  },
  price: {
    title: 'One plan. No cut per order.',
    line: 'Delivery apps take a share of every sale. Starter is one flat price a month, and every peso of your orders stays yours.',
  },
  // The bar pinned to the bottom of a phone screen.
  bar: {
    price: (price: string) => `${price} a month`,
    trial: (days: number) => `${days} days free`,
    start: 'Start free',
  },
  closing: {
    title: (days: number) => `Try it free for ${days} days`,
    line: 'See how your shop looks as an app before you pay a peso.',
    start: 'Start free',
    sample: 'Open a sample shop',
  },
  footer: { terms: 'Terms', privacy: 'Privacy' },
  // On the platform home and in Settings › Plan.
  seePlan: 'See plans and prices',
  seeEverything: 'See everything in Starter',
} as const;

/** The numbers the page shows, all from the plan catalog (T136): never typed into the words above. */
export interface StarterPrices {
  monthly: string;
  perDay: string;
  six: string;
  sixPerMonth: string;
  freeMonths: number;
  trialDays: number;
}

export function starterPrices(): StarterPrices {
  const monthly = PLAN_CATALOG.starter.priceMonthly;
  // The six-month bonus is on by default in Setup (platform_settings.six_month_bonus).
  const six = planAmount(6, monthly, true);
  return {
    monthly: formatPeso(monthly),
    // "Less than ₱14 a day": a 30-day month, rounded up to the next whole peso.
    perDay: formatPeso(Math.ceil(monthly / 30 / 100) * 100),
    six: formatPeso(six),
    sixPerMonth: formatPeso(Math.round(six / 6 / 100) * 100),
    freeMonths: 6 - six / monthly,
    trialDays: PLAN_TRIAL_DAYS,
  };
}
