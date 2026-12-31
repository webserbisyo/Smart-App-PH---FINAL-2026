// Words for the shop's own printed receipt and its printer (T234). Their own file, so only the dashboard's screens that
// print load them.
import type { ReceiptLook, ReceiptQr } from './schemas/receipt.js';

/** What a shop's receipt looks like until the owner changes it. */
export const RECEIPT_START: ReceiptLook = {
  logo: true,
  address: true,
  served: true,
  stamps: true,
  qr: 'app',
  lastLine: 'Salamat po! See you again.',
};

const QR_UNDER: Readonly<Record<Exclude<ReceiptQr, 'none'>, string>> = {
  app: 'Scan to order next time',
  review: 'Scan to rate us on Google',
  facebook: 'Scan to follow us',
};

export const receiptWords = {
  title: 'Receipt',
  line: 'Logo, QR and printer',
  loadError: 'Your receipt could not load',

  show: {
    title: 'What to show',
    logo: 'Your logo',
    address: 'Address',
    served: 'Who served',
    stamps: 'Their stamp card',
    stampsHelp: 'Members see how close they are to the prize',
    noLogo: 'Add your logo in My App first',
    noAddress: 'Your address is empty or hidden in Settings, Shop info',
    stampsOff: 'Shows once your stamp card is on',
  },

  qr: {
    title: 'QR at the bottom',
    choices: {
      app: 'Your app',
      review: 'Google rating',
      facebook: 'Facebook',
      none: 'No QR',
    } satisfies Record<ReceiptQr, string>,
    missing: {
      review: 'Add your Google link to use it',
      facebook: 'Add your Facebook link to use it',
      both: 'Add your Google or Facebook link to use them',
    },
    addLink: 'Add the link',
    under: QR_UNDER,
  },

  lastLine: {
    title: 'Last line',
    placeholder: 'A short thank you',
    // Never a prize for a rating: Google takes ratings down when a shop pays for them.
    ideas: [
      'Salamat po! See you again.',
      'Order ahead next time, no need to line up.',
      'Rate us on Google, it helps a small shop a lot.',
    ],
    left: (n: number) => `${n} ${n === 1 ? 'letter' : 'letters'} left`,
  },

  preview: {
    title: 'How it looks',
    note: 'Changes as you pick on the left.',
    // A sample person, so the switch shows what it adds.
    served: 'Mika',
    // For a shop with no items yet.
    item: 'Your item',
  },

  paper: {
    served: (name: string) => `Served by ${name}`,
    order: (no: string, type: string) => `Order ${no} · ${type}`,
    for: (name: string) => `For ${name}`,
    // What the customer waits for: "Pickup Sat 2 Jan, 3 PM".
    when: (type: string, when: string) => `${type} ${when}`,
    subtotal: 'Subtotal',
    discount: 'Discount',
    delivery: 'Delivery fee',
    givenBack: 'Given back',
    prize: (title: string) => `Prize: ${title}`,
    total: 'Total',
    // "Cash ₱500" beside "Change ₱43".
    paid: (way: string, amount: string) => `${way} ${amount}`,
    change: (amount: string) => `Change ${amount}`,
    left: 'Still to pay',
    code: (delivery: boolean) => (delivery ? 'Code' : 'Pickup code'),
    stamps: (have: number, goal: number) => `Stamp card: ${have} of ${goal}`,
    ready: 'Your prize is ready. Ask for it next time.',
    // T256: the receipt's own words, so the customer's slip never loads the owner's words.
    lineNote: (text: string) => `Note: ${text}`,
    walkIn: 'Walk-in',
    void: {
      cancelled: 'CANCELLED',
      cancelledRefunded: 'CANCELLED · REFUNDED',
      expired: 'EXPIRED · NOT PLACED',
    },
    points: {
      line: (n: number) => `You have ${n} ${n === 1 ? 'point' : 'points'}`,
      ready: 'You can get a prize. Ask for it next time.',
      more: (n: number) => `${n} more for your next prize`,
    },
    // Fixed on every receipt (T170): ours is never the shop's official BIR receipt.
    footer: 'Not an official receipt',
  },

  print: {
    receipt: 'Print receipt',
    ticket: 'Print order ticket',
    printing: 'Printing…',
    // A small printer never tells us it is done, so this says only what we know.
    sent: 'Sent to the printer',
    again: 'Print again',
    failed: 'It did not print',
    paper: 'Your receipt',
    connect: 'Connect a printer',
    savePicture: 'Save receipt picture',
    saveFailed: 'The picture could not be saved. Try again.',
  },

  printer: {
    title: 'Printer',
    none: { phone: 'No printer on this phone', computer: 'No printer on this computer' },
    noneLine:
      'Turn on your Bluetooth printer, pair it in this device’s Bluetooth settings, then tap Connect.',
    connect: 'Connect',
    looking: 'Looking…',
    ready: 'Bluetooth printer',
    readyLine: 'Connected to this device only',
    // After the page was closed, some printers ask for one tap to come back.
    asleep: 'Tap Connect to use it again',
    test: 'Print a test',
    testDone: 'Test receipt sent',
    forget: 'Forget this printer',
    forgotten: 'Printer forgotten',
    connected: 'Printer connected',
    other: 'Printer not in the list?',
    otherLine: 'Some small printers use the newer kind of Bluetooth. Look for yours there.',
    otherButton: 'Look again',
    auto: 'Print by itself after a sale',
    autoHelp: 'A receipt comes out when you finish a sale here',
    paper: 'Paper size',
    paperHelp: 'If a line breaks in two or the QR looks cut, pick the other size.',
    papers: { '58': 'Small, 58 mm', '80': 'Wide, 80 mm' },
    // iPhones and some browsers cannot talk to a Bluetooth printer.
    cannot: 'This browser can’t talk to a Bluetooth printer',
    cannotLine:
      'Use Chrome on an Android phone, an Android tablet or a laptop. Here, Print opens this device’s own printing, and Save receipt makes a picture for your printer’s app.',
    errors: {
      off: 'The printer did not answer. Check that it is on, close by, and not used by another phone.',
      blocked: 'Bluetooth is off or not allowed here. Turn it on, then try again.',
      notPrinter: 'That one is not a receipt printer. Pick another.',
      lost: 'The printer stopped answering. Check its paper and battery, then print again.',
    },
  },
} as const;
