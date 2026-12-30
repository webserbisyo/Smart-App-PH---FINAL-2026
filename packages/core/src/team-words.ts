// Words for Team: people, jobs, devices, and the lock screen of a shared tablet (T227). Their own file, so only the
// screens that use them load them.
import type { ShopKind } from './schemas/demo-shop.js';
import type { CashierLimit, StaffJob, StaffRole } from './schemas/enums.js';

export interface JobText {
  name: string;
  line: string;
  // The page they land on after their PIN.
  opens: string;
}

const JOBS: Readonly<Record<Exclude<StaffRole, 'kitchen'>, JobText>> = {
  owner: { name: 'Owner', line: 'Runs everything', opens: 'Home' },
  manager: { name: 'Manager', line: 'Runs the day when you are away', opens: 'Home' },
  cashier: { name: 'Cashier', line: 'Takes orders and money', opens: 'New order' },
};

/** "Kitchen screen" for food, "Packing screen" for retail: its name in the menu, on the plan page and in Team. */
export const boardNames: Readonly<Record<ShopKind, { short: string; screen: string }>> = {
  food: { short: 'Kitchen', screen: 'Kitchen screen' },
  retail: { short: 'Packing', screen: 'Packing screen' },
};

// The same job with the words of each kind of shop (T228).
const KITCHEN_JOB: Readonly<Record<ShopKind, JobText>> = {
  food: { name: 'Kitchen', line: 'Sees only what to cook', opens: boardNames.food.screen },
  retail: { name: 'Packer', line: 'Sees only what to pack', opens: boardNames.retail.screen },
};

/** What a job is called in this kind of shop. */
export function jobText(role: StaffRole, kind: ShopKind): JobText {
  return role === 'kitchen' ? KITCHEN_JOB[kind] : JOBS[role];
}

export const teamWords = {
  title: 'Team',
  tabs: { people: 'People', activity: 'Activity', jobs: 'Jobs' },
  // The list.
  everyone: 'Everyone',
  onNow: 'On now',
  devices: 'Devices',
  ofMax: (n: number, max: number) => `${n} of ${max}`,
  you: 'You',
  owner: 'Owner',
  neverIn: 'Has not logged in yet',
  lastHere: (when: string) => `Last here ${when}`,
  offSince: (when: string) => `Login off since ${when}`,
  justNowSmall: 'just now',
  minutesAgo: (n: number) => `${n} min ago`,
  offline: 'You are offline. Changes need a connection.',
  onDevice: (device: string) => `On now · ${device}`,
  off: 'Off',
  offTitle: 'Login off',
  add: 'Add a person',
  left: (n: number) => `${n} ${n === 1 ? 'login' : 'logins'} left in Pro`,
  full: 'Pro has 5 people. Turn one off to add another.',
  justNow: 'Just now',
  allActivity: 'All activity',
  errorTitle: 'Can’t open your team',
  picked: 'The picked person',
  showAria: 'Show',
  nobodyOn: { title: 'Nobody is on now', body: 'Someone shows here after their PIN.' },
  pinsOff: {
    title: 'PIN logins are not ready yet',
    body: 'Smart App PH still has to finish one setting. Message us in Plan.',
  },
  start: {
    title: 'Give each person their own login',
    body: 'A face and 4 numbers. No email needed.',
    steps: [
      { title: 'Add a person', body: 'Name, face and job.' },
      { title: 'Hand over the first PIN', body: 'They pick their own right after.' },
      { title: 'See who did what', body: 'Every order and peso has a name.' },
    ],
    jobs: 'See the jobs',
  },
  // Add and edit.
  addTitle: 'Add a person',
  addLine: 'They get their own PIN, so every order and peso has a name on it.',
  editTitle: (name: string) => `Edit ${name}`,
  name: 'Name',
  namePlaceholder: 'Example: Jen Flores',
  face: 'Face',
  faceN: (n: number) => `Face ${n}`,
  moreFaces: 'More faces',
  job: 'Job',
  jobLine: (job: StaffJob, kind: ShopKind) => {
    const { line, opens } = jobText(job, kind);
    return `${line}. Opens on ${opens}.`;
  },
  addNamed: (name: string) => `Add ${name}`,
  addEmpty: 'Add this person',
  save: 'Save',
  added: (name: string) => `${name} is on the team`,
  saved: 'Saved',
  // The first PIN.
  firstPin: {
    title: (name: string) => `${name} can log in now`,
    pin: 'First PIN',
    tapFace: (name: string) => `Tap ${name}’s face`,
    phone: (name: string) => `On ${name}’s own phone`,
    phoneLine: 'Send them the link, or let them scan it.',
    noTablet: 'No shop tablet yet. Open Devices to set one up.',
    done: 'Done',
  },
  // One person.
  can: (name: string) => `What ${name} can do`,
  login: 'Login',
  // Beside a name in the list, when the owner has something to do.
  pinTag: {
    starter: 'First PIN waiting',
    ended: 'First PIN ended',
    waiting: 'Must wait',
    blocked: 'PIN is off',
  },
  pin: {
    none: { title: 'No PIN yet', line: 'Pick one to open your side on the shop’s tablet.' },
    starter: { title: 'First PIN is waiting', line: (when: string) => `Ends ${when}` },
    ended: { title: 'The first PIN ended', line: 'Make a new one and hand it over.' },
    own: { title: 'Their own PIN', line: 'Only they know it' },
    mine: { title: 'Your own PIN', line: 'Opens your side on the shop’s tablet' },
    waiting: { title: 'Too many wrong tries', line: (when: string) => `Can try again at ${when}` },
    blocked: { title: 'PIN is off', line: '10 wrong tries in one day. Make a new one.' },
  },
  newPin: 'New PIN',
  setPin: 'Set PIN',
  changePin: 'Change PIN',
  myPinTitle: 'Your PIN',
  myPinLine: 'For the shop’s tablet. There it opens what a manager sees.',
  myPinSaved: 'Your PIN is saved',
  newPinConfirm: {
    title: (name: string) => `Make a new PIN for ${name}?`,
    line: 'The old PIN stops, and they are logged out everywhere.',
    button: 'Make a new PIN',
  },
  edit: 'Edit',
  turnOff: 'Turn off login',
  turnOffConfirm: {
    title: (name: string) => `Turn off ${name}’s login?`,
    line: 'They are logged out right away. Their old orders keep their name.',
    button: 'Turn off',
  },
  notNow: 'Not now',
  turnedOff: (name: string) => `${name} can no longer log in`,
  turnOn: 'Turn login on',
  turnedOn: (name: string) => `${name} can log in again`,
  theirPhone: 'Own phone',
  linkPhone: 'Link phone',
  linkPhoneLine: 'A QR that lets in only this person',
  phoneOf: (name: string) => `${name}’s phone`,
  lastThings: 'Last things they did',
  lastThingsYou: 'Last things you did',
  nothingYet: 'Nothing yet',
  close: 'Close',
  back: 'Back',
  // Devices.
  device: {
    title: 'Shop devices',
    line: 'A tablet or laptop your team shares, and phones of your people.',
    setUp: 'Set up a device',
    shared: 'Shared in the shop',
    own: 'Phones of your people',
    none: 'No device yet',
    noneLine: 'Set up the tablet at your counter. Everyone taps their own face on it.',
    useThis: 'Use this device',
    useThisLine: 'The one you hold now',
    useOther: 'Another device',
    useOtherLine: 'It scans a QR or types a code',
    seen: (when: string) => `Last used ${when}`,
    neverSeen: 'Not opened yet',
    usedBy: (name: string) => `${name} is on it`,
    locked: 'Locked',
    waiting: (when: string) => `Link not opened yet. Ends ${when}`,
    logOut: 'Log out',
    logOutOf: (name: string) => `Log out ${name}`,
    logOutConfirm: {
      title: (name: string) => `Log out ${name}?`,
      line: 'It opens nothing after this, not even names. Use it when a device is lost.',
      button: 'Log out',
    },
    loggedOut: (name: string) => `${name} is logged out`,
    hereTitle: 'Use this device for the team',
    hereLine:
      'You will be logged out here, and the faces of your team show instead. Log in with your email any time.',
    otherTitle: 'Set up another device',
    otherLine: 'Scan the QR with the tablet you want to use.',
    name: 'Name of this device',
    namePlaceholder: 'Example: Counter tablet',
    names: ['Counter tablet', 'Laptop'],
    hereButton: 'Use this device',
    otherButton: 'Show the QR',
    qrLine: (until: string) => `Works until ${until}, or until someone logs in with it.`,
    copy: 'Copy link',
    copied: 'Link copied',
    needPerson: 'Add a person or set your own PIN first, so someone can log in.',
    unsent: 'Some offline sales are still on this device. Send them first.',
  },
  // The cashier's limit.
  limit: {
    title: 'How much can a cashier give alone?',
    line: 'Money back, pesos off and cash out. Bigger amounts need a yes from you or a manager.',
    good: 'Good start',
    saved: (name: string) => `Saved: ${name.toLowerCase()}`,
    options: {
      ask: { name: 'Nothing alone', line: 'Every peso needs a manager or you' },
      small: { name: 'Up to ₱200', line: '₱500 in one day' },
      big: { name: 'Up to ₱500', line: '₱1,000 in one day' },
      open: { name: 'Just write it down', line: 'You see each one in Activity' },
    } satisfies Record<CashierLimit, { name: string; line: string }>,
  },
  menuTitle: 'Their menu',
  onlyBoard: 'Only the board',
  sideBySide: 'Everything, side by side',
  access: {
    yes: 'Does it alone',
    ask: 'Needs a manager or you',
    see: 'Only looks',
    no: 'Never sees it',
  },
} as const;

/** What a job can do, one word per row, in the order the Jobs page lists them. */
export const abilityWords = {
  orders: 'Take orders and payments',
  ready: 'Mark orders ready',
  soldOut: 'Mark an item sold out',
  steps: 'Hand over and finish orders',
  stamps: 'Give stamps and prizes',
  addMember: 'Add a member',
  photos: 'Say yes to payment photos',
  giveBackSmall: (peso: string) => `Money back, pesos off or cash out, up to ${peso}`,
  giveBack: 'Money back, pesos off and cash out',
  giveBackMore: 'A bigger amount than that',
  drawer: 'Count the cash drawer',
  stock: 'Add and count stock',
  cards: 'Senior and PWD discounts',
  cancel: 'Cancel a paid order',
  sales: 'Home, sales and activity',
  prices: 'Items and prices',
  pause: 'Busy and pausing the shop',
  rules: 'Order times and booking rules',
  people: 'Team and PINs',
  settings: 'My App, Settings and plan',
} as const;

/** The lock screen and the first login, on the device itself. */
export const doorWords = {
  who: 'Who’s here?',
  faces: 'People',
  hi: (name: string) => `Hi ${name}`,
  typePin: 'Type your PIN',
  firstPin: 'Type the first PIN from the owner',
  pin: 'PIN',
  erase: 'Erase',
  not: (name: string) => `Not ${name}`,
  checking: 'Checking',
  pinOff: 'PIN is off',
  cantOpen: 'Can’t open the lock screen',
  waitUntil: (time: string) =>
    `Too many tries. Try again at ${time}, or ask the owner for a new PIN.`,
  blocked: 'This PIN is off. Ask the owner for a new one.',
  triesHint: 'After 5 wrong tries, wait 15 minutes.',
  newOrders: (n: number) => `${n} new ${n === 1 ? 'order' : 'orders'}`,
  newOrdersLine: 'Log in to open',
  owner: 'Log in with email',
  nobody: {
    title: 'Nobody can log in here yet',
    body: 'The owner adds people in Team, then their faces show here.',
  },
  pick: {
    title: 'Pick your own PIN',
    line: '4 numbers only you know. The owner can’t see them.',
    again: 'Type it one more time',
    different: 'Those did not match. Pick your PIN again.',
    easy: 'Too easy to guess. Pick another one.',
    saved: 'Your PIN is saved',
  },
  link: {
    opening: 'Opening the shop',
    endedTitle: 'This link is over',
    endedBody:
      'Someone already logged in with it, or its time ran out. Ask the owner for a new one.',
    // The link opened inside Messenger or Facebook, whose browser forgets the login.
    inApp:
      'Your login can get lost inside another app. Copy the link and open it in Safari or Chrome.',
    inAppCopy: 'Copy link',
    inAppStay: 'Open it here anyway',
    login: 'Go to log in',
    home: 'Go to your shop',
    failed: 'Can’t open this link',
    // An owner opened it where they are logged in.
    ownerTitle: 'Use this device for the team?',
    ownerBody:
      'You are logged in here. If you go on, you are logged out and the team’s faces show.',
    ownerUse: 'Use it for the team',
    ownerStay: 'Stay logged in',
    // On an iPhone (T255): the app on the Home Screen keeps its own login, so the code goes there.
    appTitle: 'Get the app first',
    appBody:
      'On iPhone, the app on your Home Screen has its own login. Add it, then type your code there.',
    appThen: 'Then open Smart App, tap Team and type this code:',
    appCopy: 'Copy code',
    appHere: 'Use this browser instead',
  },
  paused: {
    title: (shop: string) => `${shop} is on Starter now`,
    body: 'Staff logins come with Pro. The owner can still log in with their email.',
  },
  unlinked: {
    title: 'This device was logged out',
    body: 'Ask the owner to set it up again in Team.',
  },
  switchPerson: 'Switch person',
  soldOut: 'What ran out?',
  lock: 'Lock now',
  notShown: 'Settings, prices and My App open with the owner’s email login.',
  locked: 'Locked',
  back: (name: string) => `${name}, type your PIN to go on`,
  keep: 'Your work is still here.',
} as const;
