// Order alerts on the owner's phone (decision T153): adding Smart App to the Home Screen, turning alerts on,
// a test alert, the phone QR on a computer, and help after Don't Allow. Its own file, like `allowWords`.

type StepList = readonly { readonly title: string; readonly hint: string }[];

const ICON_HINT = 'The Smart App icon shows on your home screen';

const iosSafari: StepList = [
  {
    title: 'Tap ⋯',
    hint: 'Next to the address bar at the bottom. If you see the Share icon instead, tap that.',
  },
  { title: 'Tap Share', hint: 'At the top of the menu' },
  { title: 'Tap Add to Home Screen', hint: 'Can’t see it? Scroll down the list or tap More.' },
  { title: 'Tap Add', hint: 'Keep Open as Web App on.' },
];

const iosOld: StepList = [
  { title: 'Tap Share', hint: 'The square with an arrow, at the bottom of Safari' },
  { title: 'Tap Add to Home Screen', hint: 'Scroll down the list if you don’t see it' },
  { title: 'Tap Add', hint: ICON_HINT },
];

const iosChrome: StepList = [
  { title: 'Tap Share', hint: 'The square with an arrow, in the address bar at the top' },
  { title: 'Tap Add to Home Screen', hint: 'Can’t see it? Tap More.' },
  { title: 'Tap Add', hint: ICON_HINT },
];

const android: StepList = [
  { title: 'Tap ⋮', hint: 'The three dots at the top right of Chrome' },
  { title: 'Tap Add to Home screen', hint: 'Some phones say Install app' },
  { title: 'Tap Install', hint: ICON_HINT },
];

const samsung: StepList = [
  { title: 'Tap ≡', hint: 'The three lines at the bottom right' },
  { title: 'Tap Add page to', hint: 'Some phones say Add to Home screen' },
  { title: 'Tap Home screen', hint: 'Then Add' },
];

export const ownerAppWords = {
  titlePhone: 'Order alerts on this phone',
  titleComputer: 'Order alerts on this computer',
  intro: 'A notice for each new order and payment photo, even with the screen off.',
  stepsLabel: 'Steps to get order alerts',
  progress: (done: number, total: number) => `${done} of ${total} done`,
  optional: 'Optional',
  doneAria: 'Done',
  todoAria: 'Not done yet',

  // Step 1: Home Screen.
  add: {
    title: 'Add Smart App to your Home Screen',
    iphoneHint: 'iPhone only sends alerts to the app on your Home Screen.',
    hint: 'Opens in one tap, full screen, like an app.',
    done: 'Smart App is on your Home Screen',
    show: 'Show me how',
    hide: 'Hide the steps',
    openApp:
      'Then open Smart App from your Home Screen (log in if it asks) and come back to this page there.',
    install: 'Install',
    installing: 'Opening…',
    noPopup: 'No pop-up? Do it from the menu:',
    stepsLabel: 'Steps to add Smart App',
    copy: 'Copy link',
    otherBrowserTitle: 'Open this page in Safari',
    otherBrowserBody:
      'On iPhone, Safari and Chrome can add Smart App to your Home Screen. Copy the link, then paste it there.',
    inAppTitle: 'Open this page in your browser',
    inAppBody: (app: string) =>
      `${app} can’t add apps or show alerts. Open the page in Safari (iPhone) or Chrome (Android).`,
    someApp: 'This app',
    steps: { iosSafari, iosOld, iosChrome, android, samsung },
  },

  // Step 2: alerts on.
  turnOn: {
    title: 'Turn on alerts',
    label: 'New orders and payment photos',
    help: 'You’ll be asked to allow alerts. Choose Allow.',
    needsAdd: 'Do step 1 first. On iPhone, alerts only work in the Home Screen app.',
    unsupported: 'This browser can’t show alerts. Open this page in Chrome or Safari.',
    done: 'Alerts are on for this device',
  },

  // After Don't Allow: the steps for this device. The page checks again when the owner comes back.
  denied: {
    title: 'Alerts are blocked here. To turn them on:',
    iphone: [
      'Open the Settings app',
      'Tap Notifications',
      'Find Smart App and tap it',
      'Turn on Allow Notifications',
      'Come back here',
    ],
    android: [
      'Tap the icon left of the web address. Added Smart App to your home screen? Hold its icon, then tap App info.',
      'Tap Permissions or Notifications',
      'Choose Allow',
      'Come back here',
    ],
    computer: [
      'Click the icon left of the web address',
      'Find Notifications and choose Allow',
      'Come back to this page',
    ],
    iphoneElse:
      'Not in the list? Remove Smart App from your Home Screen, add it again from Safari, then log in.',
  },

  // Step 3: the test.
  test: {
    title: 'Send a test alert',
    hint: 'Check that a notice shows on this device.',
    action: 'Send test',
    busy: 'Sending…',
    sent: 'Test sent. It shows in a few seconds.',
    sentHelp: 'No notice? Turn off Do Not Disturb or Focus, then send again.',
    // Sample data has no push key: the page shows the notice itself.
    sampleTitle: 'Test alert from Smart App',
    sampleBody: 'Alerts work on this device. New orders and payment photos will show like this.',
  },

  // On a computer: open the same page on the phone.
  phone: {
    title: 'Get alerts on your phone too',
    body: 'Scan with your phone’s camera, log in, then follow the steps there. Alerts reach you even when this computer is off.',
    qr: 'Code to open this page on your phone',
    tabs: 'Phone type',
    iphone: 'iPhone',
    android: 'Android',
  },

  // Settings › Get the app (T201): the computer first, then the phone, then where alerts ring.
  getApp: {
    computerTitle: 'Install on this computer',
    computerBody:
      'Opens from your desktop in its own window. Order alerts come in while you do other work.',
    computerDone: 'Smart App is installed on this computer',
    computerDoneBody: 'Open it from your desktop, Dock or Start menu.',
    install: 'Install',
    installing: 'Opening…',
    // Only when the browser gives no Install button of its own.
    how: {
      chrome: {
        lead: 'No Install button?',
        body: 'Click the install icon at the right end of the address bar. If it isn’t there, Smart App may be installed already.',
      },
      safari: {
        lead: 'Using Safari on a Mac?',
        body: 'Open the File menu, then pick Add to Dock.',
      },
      other: {
        lead: 'This browser can’t install apps.',
        body: 'Open this page in Chrome or Edge, then press Install.',
      },
    },
    phoneTitle: 'On your phone',
    phoneBody: 'New orders ring even when the app is closed.',
    herePhone: 'On this phone',
    hereBody: 'Opens in one tap. New orders ring even when the app is closed.',
    hereDone: 'Smart App is on your Home Screen',
    laptopTitle: 'On your laptop',
    laptopBody: 'Open the same page there and press Install.',
    copyPage: 'Copy page link',
    alertsTitle: 'Order alerts',
    alertsBody: 'Where new orders ring.',
    thisComputer: 'This computer',
    thisPhone: 'This phone',
    alertsOn: 'On',
    alertsOff: 'Off. New orders don’t ring here.',
    alertsOnLine: 'New orders and payment photos show here.',
    turnOn: 'Turn on',
    change: 'Change',
  },

  // Account menu and Home.
  menu: 'Get the app',
  homeHere: 'Order alerts are off on this phone',
} as const;
