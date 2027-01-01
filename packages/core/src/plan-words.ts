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
    // The trial days come from Super Admin › Setup (T261).
    items: (days: number) => [
      {
        q: 'Is there a free trial?',
        a: `Yes, ${days} days from the day your shop goes live. No card and no payment details at sign-up.`,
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

/** `trialDays` comes from Super Admin › Setup where the page can read it (T261); PLAN_TRIAL_DAYS otherwise. */
export function starterPrices(trialDays: number = PLAN_TRIAL_DAYS): StarterPrices {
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
    trialDays,
  };
}

/** A title and one short line, for the check lists on the landing page. */
export interface PlanPoint {
  title: string;
  line: string;
}

// The landing page in apps/landing (T214). planWords above stays as it is until the launch switch, because the
// page in apps/storefront still uses it. Prices, trial days and sample shop numbers are arguments, never typed.
// This page says POS on purpose (T214 changes T168): it means taking orders at the counter, and the first
// question on the page says what it does not do.
export const landingWords = {
  metaTitle: 'POS and online ordering app for PH shops · Smart App PH',
  metaDescription: (price: string, days: number) =>
    `Take walk-in, pickup and delivery orders in one place. A POS, your own ordering app and a stamp card for ${price} a month. No commission. Free for ${days} days.`,
  skip: 'Skip to the page',
  nav: {
    label: 'Page sections',
    how: 'How it works',
    benefits: 'Benefits',
    samples: 'Sample shops',
    price: 'Price',
    questions: 'Questions',
    login: 'Log in',
    start: 'Start free',
  },
  start: (days: number) => `Start ${days} days free`,
  clip: { play: 'Play clip', pause: 'Pause clip' },

  hero: {
    title: "Your shop's POS +",
    strip: 'own app',
    lead: "Ring up walk-ins on your laptop, tablet or phone. Your suki orders from an app with your shop's name on it. Every order lands on one board.",
    see: 'See one order',
    facts: (price: string) => [`${price} a month`, '0% commission', 'No card needed'],
    note: 'Real screens from a sample burger shop. The two orders shown are separate, timed to play together.',
    board: 'Real recording: a new order landing on the shop board',
    phone: 'A customer picks a burger in the shop app and taps Add',
    tapsAdd: 'Suki taps Add',
    lands: 'Lands on your POS!',
    ticket: (item: string) => `1x ${item}`,
  },

  road: {
    title: 'One order,',
    strip: '6 stops',
    line: 'Follow the burger. The times are samples, the screens are real.',
    stops: {
      scan: {
        time: '12:01',
        title: 'SCAN',
        hand: 'sa table',
        line: 'They scan the QR on your poster. Your menu opens on their phone. No download, no line.',
      },
      order: {
        time: '12:02',
        title: 'ORDER',
        hand: 'no typing',
        line: 'They see the photo, pick the size and add-ons, then tap Add. No back and forth in your inbox.',
      },
      paid: {
        time: '12:04',
        title: 'BAYAD',
        hand: 'straight to you',
        line: 'They send the GCash photo inside the order. You open it, check the amount, tap Approve.',
      },
      cook: {
        time: '12:05',
        title: 'LUTO',
        hand: 'one board',
        line: 'It lands on your board with the name, items and time. Laptop, tablet or phone, same list.',
      },
      stamp: {
        time: '12:18',
        title: 'STAMP',
        hand: 'every order',
        line: 'A stamp lands on their card by itself. They always see how many more until the free burger.',
      },
      back: {
        time: 'Next week',
        title: 'BALIK',
        hand: 'one tap',
        line: "Slow afternoon? Send one deal. It pops up on every member's phone.",
      },
    },
    again: 'Then it starts again. That is a suki.',
  },

  // What each clip or screen shows, for people who can't see it.
  screens: {
    poster: 'Kanto Smash table poster with a QR to order and a QR to get the app',
    cart: 'Customer basket with the total',
    shop: 'Customer opens the shop, picks a burger and taps Add',
    pay: 'Real recording: the owner checks a payment photo and approves it',
    send: 'Real recording: a customer sends a payment photo',
    orders: 'Real recording: new orders landing on the owner board',
    ordersPhone: 'Real recording: the same board on a phone',
    fullCard: 'A full stamp card with the reward ready',
    stamps: 'Real recording: a stamp card with 3 of 8 stamps',
    news: 'Real recording: the owner sends a deal to members',
    boardLaptop: 'Kanto Smash order board on a laptop',
    newOrder: 'Kanto Smash new order screen on a phone',
    open: 'Real recording: opening a burger order on a tablet and moving it to done',
    giveStamp: 'Real recording: giving a stamp to a member',
    menu: 'Customer menu with photos and prices',
    soldOut: 'Real recording: switching an item to sold out',
    dashboard: 'Kanto Smash sales dashboard',
    counter: 'Kanto Smash counter on a tablet in 3 steps: pick the items, check the cart, charge',
    sticker: 'Scan to order sticker on a paper bag',
    icon: 'The Kanto Smash icon lands on an iPhone home screen, then opens',
    add: 'Real recording: adding a new item on a tablet',
    sizes: 'Real recording: patty sizes with their own prices, then add-ons',
    soldToday: 'Real recording: Cheesy Bacon Smash is switched to Sold out today',
    delivery: 'Delivery fees by distance and by area',
    calendar: 'Orders calendar for the week',
    insights: 'Real recording: member insights',
  },
  // The line under a clip changes as it plays; the page holds the seconds (features/landing/media.ts).
  cues: {
    pay: [
      'Customer sends the GCash photo',
      'Open it. Check the amount.',
      'Tap Approve',
      'Paid. Start cooking.',
    ],
    orders: [
      'Every order on one board',
      'New order. It lands here by itself.',
      'Walk-in, pickup, delivery: same list',
    ],
    news: ['Pick a message', 'Choose who gets it', 'See it on a phone first', 'Sent to 41 phones'],
    open: [
      'Every order on one board',
      'Open one. Items and payment are here.',
      'Tap Start, then Ready',
      'Done. Handed over.',
      'Back to the board',
    ],
    stamp: ['Type the name', '4 of 8 stamps', 'One tap. Now 5 of 8.'],
    soldOut: ['Your menu', 'Ran out? Turn it off for today.'],
    dashboard: ['Sales today, cash and GCash', 'Best sellers', 'Suki close to a prize'],
  },

  counter: {
    title: 'Walk-in?',
    strip: 'Tap, charge.',
    line: 'Not everyone will order by phone, and that is okay. Tap the burger, take the cash, and it joins the same board.',
    points: [
      { title: 'No new device', line: 'Use the laptop, tablet or phone you have' },
      { title: 'Cash or GCash', line: 'The change is counted for you' },
      { title: 'Receipt ready', line: 'Print it or save it as a picture' },
    ] satisfies readonly PlanPoint[],
  },

  benefits: {
    title: 'What comes',
    strip: 'back to you',
    line: 'Three things a shop loses a little of every day.',
    pera: { title: 'Pera', line: 'No cut from orders in your own app.' },
    suki: { title: 'Suki', line: 'A reason to come back, on their phone.' },
    oras: { title: 'Oras', line: 'Less typing, less adding, less scrolling.' },
  },

  pera: {
    title: 'Nasaan ang',
    strip: '₱30?',
    line: 'Your suki pays ₱100. Pull the bill apart to see what a delivery app can keep.',
    bill: 'A sample 100 peso sale',
    owner: 'Bea, shop owner',
    you: (amount: string) => `You: ${amount}`,
    app: (amount: string) => `App: ${amount}`,
    gone: (amount: string) => `${amount} is gone before you even pay for ingredients.`,
    whole: 'Same burger, same price. The whole ₱100 comes to you.',
    from: 'Where the order came from',
    delivery: 'Delivery app',
    own: 'Your own app',
    rate: 'Commission rate',
    month: 'Now do one month',
    orders: 'Delivery app orders a day',
    average: 'Average order',
    commission: 'Commission in 30 days',
    flat: 'Smart App PH, flat fee in 30 days',
    keep: (amount: string) =>
      `If those orders came to your own app, you keep ${amount} more a month.`,
    oneInFive: 'Even 1 in 5 of them already pays for it.',
    small: (price: string) =>
      `At this size, commission costs less than ${price}. The POS, stamp card and one board are your reasons to join.`,
    talk: [
      {
        title: 'Is commission bad?',
        line: 'Not always. Delivery apps help new people find you and bring their own riders. That can be worth paying for.',
      },
      {
        title: 'When does it hurt?',
        line: 'When your suki, who already knows you, still orders there. You pay again and again for someone you already have.',
      },
      {
        title: 'So what do you do?',
        line: 'Use both. Get found on the delivery app. Then put your own QR on the table, the bag and your page.',
      },
    ] satisfies readonly PlanPoint[],
    // Read on klikit.io/en/learn/food-delivery-commission-fees-philippines-guide (dated May 26, 2026). Check the
    // rates there again before launch, and change the date with them.
    source:
      'Example only, before rider fees and other costs. Rates depend on the app and your contract. A May 2026 guide by Klikit lists 22 to 33% for GrabFood and 20 to 32% for foodpanda (checked on Dec 25, 2026).',
  },

  stamps: {
    quote: '"Paano kung lugi ako sa free?"',
    owner: 'Ate Joy, shop owner',
    title: 'Free burger. Hindi ka lugi.',
    line: (minOrder: string) =>
      `Watch one card fill up. The first stamp is a welcome gift. Every one after that is a paid order of ${minOrder} or more.`,
    card: (needed: number) => `${needed} stamps = 1 free Classic Smash`,
    free: 'FREE',
    stamp: (n: number) => `Stamp ${n}`,
    play: 'Play stamps',
    pause: 'Pause stamps',
    prize: 'Burger prize',
    none: 'Start with the free welcome stamp they get for joining.',
    welcome: 'A free welcome stamp for joining. They start at 1, not 0.',
    soFar: (left: number) => `in sales so far. ${left} more to the free burger.`,
    full: 'in sales before you give 1 free burger. If it costs you about ₱60 to make, the prize is already paid for. Sample numbers.',
    seeTitle: 'You see it too',
    seeLine: 'Who has 5 of 8. Who has a prize ready. Forgot to stamp? Type the name and tap once.',
  },

  oras: {
    title: 'Stop typing',
    strip: '"hm po?"',
    titleEnd: 'answers',
    line: 'Tap a question. See who answers it now.',
    group: 'Questions you get every day',
    price: {
      ask: 'hm po?',
      title: 'Your menu answers.',
      line: 'Photo, price, sizes and add-ons are already there.',
    },
    stock: {
      ask: 'available pa po?',
      title: 'One switch answers.',
      line: 'Ran out? Turn the item off. It shows Sold out today in the app.',
    },
    paid: {
      ask: 'na-send ko na po',
      title: 'The photo is in the order.',
      line: 'No scrolling through your inbox to match names and amounts.',
    },
    sales: {
      ask: '"Magkano benta ko today?"',
      title: 'Your sales are added up.',
      line: 'Today, this week, best sellers and busy hours. No calculator at closing.',
    },
  },

  samples: {
    title: 'Try it like',
    strip: 'a customer',
    line: (count: number) =>
      `${count} sample shops. Pick one, then tap through its app. See the owner side beside it.`,
    group: 'Sample shops',
    play: 'Play shops',
    pause: 'Pause shops',
    screens: { home: 'Home', menu: 'Menu', item: 'Item', prize: 'Prize' },
    screenAlt: (shop: string, screen: string) => `${shop} app: ${screen}`,
    screenGroup: (shop: string) => `${shop} app screens`,
    ownerSide: 'Owner side',
    ownerAlt: (shop: string) => `${shop} on the owner side`,
    open: (shop: string) => `Open ${shop}`,
    startOne: 'Start one like this',
    // Short names and what each shop is. The stamps come from the sample shop's own card.
    shops: {
      'kanto-smash': {
        name: 'Kanto Smash',
        kind: 'Burger shop',
        choices: 'They pick patties and add-ons',
        prize: (stamps: number) => `${stamps} stamps = free Classic Smash`,
      },
      'kape-juan': {
        name: 'Kapé Juan',
        kind: 'Coffee shop',
        choices: 'They pick size, hot or iced, sugar level',
        prize: (stamps: number) => `${stamps} stamps = free tumbler`,
      },
      'lola-remy': {
        name: 'Lola Remy',
        kind: 'Bakery',
        choices: 'They pick packs and order cakes ahead',
        prize: (stamps: number) => `${stamps} stamps = free ube cheese pandesal`,
      },
      aqualinis: {
        name: 'AquaLinis',
        kind: 'Water station',
        choices: 'They pick water type and container',
        // The founder's own line for this page (T214); the sample shop's card is different on purpose.
        prize: () => '6 stamps = free tube ice',
      },
      'tala-apparel': {
        name: 'Tala Apparel',
        kind: 'Clothes',
        choices: 'They pick size and colour',
        prize: (stamps: number) => `${stamps} stamps = limited edition tee`,
      },
    },
  },

  all: {
    title: 'Kasama na sa',
    line: 'One price. Nothing extra to unlock.',
    pos: {
      title: 'POS + sales dashboard',
      line: "Ring up orders, check payments, and see today's sales in one place. Works on the tablet, desktop, laptop or phone you already have.",
      points: [
        { title: 'Sales today', line: 'Cash and GCash, added up for you' },
        { title: 'Best sellers', line: 'Plus your busy hours' },
        { title: 'One order list', line: 'Walk-in, pickup and delivery' },
      ] satisfies readonly PlanPoint[],
    },
    qr: {
      title: 'QR codes + table poster',
      line: 'Print them once. Every table, bag and box can bring in the next order.',
      points: [
        { title: 'On the table', line: 'Scan, order, no line' },
        { title: 'On the bag or box', line: 'They order again from home' },
        { title: 'At the counter', line: 'Get the app, get a stamp' },
      ] satisfies readonly PlanPoint[],
    },
    app: {
      title: 'Your own app',
      line: "Not a page inside someone else's app. Customers see your shop, your brand, your link.",
      logo: { title: 'Your logo', line: 'On the app, the icon and the receipt' },
      colors: { title: 'Your colors', line: 'Pick them, see it live, then publish' },
      link: { title: 'Your own link', www: 'www', shop: 'yourshop', domain: '.webserbisyo.com' },
      home: 'Customers add it to their home screen from your link. No Play Store or App Store needed.',
    },
    menu: {
      title: 'Menu builder',
      line: 'Change it anytime. Customers see the new menu right away.',
      add: {
        title: 'Add your products',
        line: 'Photo, name, price, category. As many items as you sell.',
      },
      sizes: {
        title: 'Sizes and add-ons',
        line: 'Single or double, each with its own price. Set extra cheese or sauce once, use it on any item.',
      },
      try: {
        title: 'They choose, it adds up',
        line: 'Try it. The right total goes to the cart and to your order ticket.',
      },
      extras: 'Extras',
      total: 'Total',
      more: (amount: string) => `+${amount}`,
    },
    stock: {
      title: 'Basic inventory',
      line: "Stop selling what you ran out of. It's simple on and off control, not piece counting.",
      points: [
        {
          title: 'Sold out today',
          line: "One tap. Customers can't order it, and it comes back by itself the next day.",
        },
        { title: 'Per size', line: 'No more double patty? Turn off only that choice.' },
        {
          title: 'Daily limit',
          line: 'Set how many can be booked for one day, like cakes or party trays.',
        },
      ] satisfies readonly PlanPoint[],
    },
    plus: 'Plus these',
    delivery: {
      title: 'Your delivery fees',
      line: 'Set them by distance or by barangay. You book the rider.',
    },
    later: { title: 'Orders for later', line: 'See them by day, with a list of what to make.' },
    suki: { title: 'Know your suki', line: 'Who came back and who went quiet.' },
    more: [
      'GCash, Maya, QR Ph, bank or cash',
      'Order alerts on your phone',
      'Shop news to members',
      'Stamp card and prizes',
      'Ratings after each order',
      'Kitchen tickets, 58 or 80 mm',
      'Pickup and delivery',
      'Opening hours',
    ],
  },

  days: {
    title: 'Your first',
    strip: (days: number) => `${days} days`,
    today: { when: 'Today', title: 'Sign up', line: 'Shop name, email and mobile. No card.' },
    menu: {
      when: 'Next',
      title: 'Send your menu',
      line: 'A menu photo and your logo are enough. We set it up with you.',
    },
    live: {
      when: 'Within 1 working day',
      title: 'Your link goes live',
      line: (days: number) =>
        `We do a quick check, then turn it on. Your ${days} free days start here.`,
    },
    end: {
      when: (days: number) => `Day ${days}`,
      title: 'Keep it or stop',
      line: (price: string) => `Pay ${price} by GCash or Maya if you like it. If not, just stop.`,
    },
  },

  price: {
    title: 'One price. No cut.',
    line: (perDay: string) =>
      `Less than ${perDay} a day. Your customers pay you directly, not through us.`,
    length: 'Plan length',
    one: '1 month',
    six: '6 months',
    included: 'Included',
    items: [
      'POS for the counter',
      'Your own shop app',
      'Table QR posters',
      'Stamp card + members',
      'Push news',
    ],
    commission: 'Commission',
    noCommission: '₱0',
    totalOne: 'Total a month',
    totalSix: 'Total for 6 months',
    afterTrial: (days: number) => `After ${days} days free.`,
    sixLine: (free: number, perMonth: string) =>
      free > 0
        ? `Pay for ${6 - free} months, get 6. About ${perMonth} a month.`
        : `About ${perMonth} a month.`,
  },

  questions: {
    title: 'Questions',
    items: (days: number) => [
      {
        q: 'Is it a real POS?',
        a: 'Yes, for taking orders at the counter: tap the items, take cash or GCash, count the change, print or save the receipt. Stock counts and staff logins are not in this plan yet. When an item runs out, switch it to Sold out today.',
      },
      {
        q: 'Is there a free trial?',
        a: `Yes, ${days} days from the day your shop goes live. No card and no payment details at sign up.`,
      },
      {
        q: 'Do you take a cut of my sales?',
        a: 'No. The monthly plan is the only fee. Customers pay you directly, and the money is yours.',
      },
      {
        q: 'Do my customers need to download an app?',
        a: 'No. They open your link or scan your QR. They can add it to their home screen so it opens like an app.',
      },
      {
        q: 'What if I am not good with tech?',
        a: 'Send us your menu photo and logo, and we set it up with you.',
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

  end: { title: 'Your POS. Your app.', strip: 'Your suki.' },
  bar: {
    title: 'POS + your own app',
    line: (price: string, days: number) => `${price} a month, ${days} days free`,
  },
  footer: { terms: 'Terms', privacy: 'Privacy' },
} as const;
