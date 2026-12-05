// Get the app (decision T141): the welcome stamp steps (join, add to home screen, notifications) and the
// install steps for each phone and browser. Its own export, so only the pages that show them carry the text.

export const getAppWords = {
  metaTitle: (shop: string) => `Get the app · ${shop}`,
  metaDescription: (shop: string) =>
    `Add ${shop} to your home screen and turn on notifications for your orders and stamps.`,
  title: 'Get the app',
  intro: (shop: string) =>
    `Add ${shop} to your home screen and turn on notifications, so your orders and stamps reach you.`,
  back: 'Back',

  // The steps card (Join done, Get the app).
  stampTitle: 'Get your welcome stamp',
  plainTitle: 'Set up the app',
  stampHelp: 'Your stamp lands as soon as notifications and shop news are on.',
  plainHelp: 'Order updates, stamps and rewards reach you even when the page is closed.',
  stepsLabel: 'Steps',
  progress: (done: number, total: number) => `${done} of ${total} done`,
  optional: 'Optional',
  join: {
    title: 'Join free',
    hint: 'Your name, mobile and email',
    done: 'You joined',
    action: 'Join free',
  },
  add: {
    title: 'Add to your home screen',
    iphoneHint: 'iPhone only sends notifications to the app on your Home Screen.',
    hint: 'Open the shop in one tap, even with a weak signal.',
    done: 'On your home screen',
  },
  notify: {
    title: 'Turn on notifications',
    hint: 'For your orders, stamps and rewards. Shop news stays off unless you tick it.',
    stampHint: 'For your orders, stamps and rewards, plus shop news for the welcome stamp.',
    // The Shop news tick (T145): unticked until the customer ticks it; the welcome stamp needs it.
    newsStamp: 'Send me shop news',
    newsStampHelp:
      'Needed for the welcome stamp. At most 1 a day. Turn it off any time, your stamp stays.',
    newsPlain: 'Also send me shop news',
    newsPlainHelp: 'New items and deals, at most 1 a day. Order updates come either way.',
    turnOn: 'Turn on notifications',
    getStamp: 'Get my stamp',
    busy: 'Turning on…',
    done: 'Notifications are on',
    openApp: (shop: string) =>
      `Open ${shop} from your Home Screen, join with the same email, then tap Turn on there.`,
  },
  stampIn: 'Your welcome stamp is in.',
  allSet: 'You’re all set',
  allSetBody: 'Updates about your orders and stamps come to this phone.',

  // The install steps.
  guide: {
    title: 'How to add it',
    install: 'Install',
    installing: 'Opening…',
    noPopup: 'No pop-up? Do it from the menu:',
    stepsLabel: 'Steps to add it',
    installed: (shop: string) => `${shop} is on your home screen`,
    installedBody: 'You’re using the app now.',
    iosSafari: [
      {
        title: 'Tap ⋯',
        hint: 'Next to the address bar at the bottom. If you see the Share icon instead, tap that.',
      },
      { title: 'Tap Share', hint: 'At the top of the menu' },
      { title: 'Tap Add to Home Screen', hint: 'Can’t see it? Scroll down the list or tap More.' },
      { title: 'Tap Add', hint: 'Keep Open as Web App on.' },
    ],
    iosOld: [
      { title: 'Tap Share', hint: 'The square with an arrow, at the bottom of Safari' },
      { title: 'Tap Add to Home Screen', hint: 'Scroll down the list if you don’t see it' },
      { title: 'Tap Add', hint: 'The shop’s icon shows on your home screen' },
    ],
    iosChrome: [
      { title: 'Tap Share', hint: 'The square with an arrow, in the address bar at the top' },
      { title: 'Tap Add to Home Screen', hint: 'Can’t see it? Tap More.' },
      { title: 'Tap Add', hint: 'The shop’s icon shows on your home screen' },
    ],
    android: [
      { title: 'Tap ⋮', hint: 'The three dots at the top right of Chrome' },
      { title: 'Tap Add to Home screen', hint: 'Some phones say Install app' },
      { title: 'Tap Install', hint: 'The shop’s icon shows on your home screen' },
    ],
    samsung: [
      { title: 'Tap ≡', hint: 'The three lines at the bottom right' },
      { title: 'Tap Add page to', hint: 'Some phones say Add to Home screen' },
      { title: 'Tap Home screen', hint: 'Then Add' },
    ],
    otherBrowser: {
      title: 'Open this page in Safari',
      body: 'On iPhone, Safari and Chrome can add the shop to your Home Screen. Copy the link, then paste it there.',
    },
    inApp: {
      title: 'Open this page in your browser',
      body: (app: string) =>
        `${app} can’t add apps or show notifications. Open the page in Safari (iPhone) or Chrome (Android).`,
      steps: [
        { title: 'Tap ⋯ or ⋮', hint: 'At the top or bottom corner of the page' },
        {
          title: 'Tap Open in browser',
          hint: 'Or copy the link below and paste it in Safari or Chrome',
        },
      ],
      someApp: 'This app',
    },
    copy: 'Copy link',
    desktop: {
      title: 'Open this page on your phone',
      body: 'Scan the code with your phone’s camera, then follow the steps for your phone.',
      qr: 'Code to open this page on your phone',
      tabs: 'Phone type',
      iphone: 'iPhone',
      android: 'Android',
    },
  },
} as const;
