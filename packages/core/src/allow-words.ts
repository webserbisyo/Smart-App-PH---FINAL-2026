// Asking for notifications and getting back after Don't Allow (T149). Its own file, so pages that never
// ask carry none of these words in their first JS.
export const allowWords = {
  // Before the phone's own question: phones never ask a second time after Don't Allow.
  allowTitle: 'Next, your phone asks',
  allowBody: (shop: string) =>
    `Tap Allow so ${shop} can tell you when your order is ready and when a stamp lands. If you tap Don't Allow, you can only turn them on later in your phone's Settings.`,
  allowGo: 'Continue',
  // News on, but the phone said no: the Settings steps show above the switch.
  blocked: 'Notifications are blocked on this phone. The steps above turn them on.',
  allowLater: 'Not now',
  // After Don't Allow: the steps for this phone. The switch comes back by itself when they return.
  deniedTitle: 'Notifications are blocked here. To turn them on:',
  steps: {
    iphone: (shop: string) => [
      'Open the Settings app',
      'Tap Notifications',
      `Find ${shop} and tap it`,
      'Turn on Allow Notifications',
      'Come back here',
    ],
    android: [
      'Tap the icon left of the web address. Added the shop to your home screen? Hold its icon, then tap App info.',
      'Tap Permissions or Notifications',
      'Choose Allow',
      'Come back here',
    ],
    computer: [
      'Click the icon left of the web address',
      'Find Notifications and choose Allow',
      'Come back to this page',
    ],
  },
  iphoneElse: (shop: string) =>
    `Not in the list? Remove ${shop} from your Home Screen, add it again from Safari, then log in with your email.`,
} as const;
