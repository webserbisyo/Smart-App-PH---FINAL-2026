// Changing the shop's link (T263): the window, the lines that open it, and Super Admin's. Dashboard only, so the
// storefront never carries it.
export const shopLinkWords = {
  title: 'Change your shop link',
  line: 'The address customers open to order. Your QR codes use it too.',
  field: 'Your link',
  // The line that shows the link with its button, where it is not in Settings.
  yours: 'Your shop link',
  change: 'Change link',
  short: 'Change',
  // Beside the QR codes: the last look before anything is printed.
  beforePrint: 'Check your link before you print.',
  tooShort: 'Use at least 3 letters or numbers.',
  checking: 'Checking',
  free: 'This link is free.',
  yoursBefore: 'You had this link before. You can use it again.',
  same: 'This is the link now.',
  taken: 'This link is taken. Try adding your town or what you sell.',
  checkFailed: "We couldn't check this link. Save to try anyway.",
  keeps: 'Your old link and printed QR codes will still open your shop.',
  waitNote: 'Your shop is live, so you can change your link once every 30 days.',
  freeNote: 'You can change it again any time before your shop goes live.',
  save: 'Save link',
  saving: 'Saving',
  cancel: 'Cancel',
  tryAgain: 'Try again',
  // After saving.
  doneTitle: 'Your link is changed',
  doneLine: 'Share this one from now on. The old link still works.',
  copy: 'Copy link',
  newQr: 'Get the new QR',
  done: 'Done',
  // Not yet: inside the 30 days.
  waitTitle: (date: string) => `You can change your link again on ${date}`,
  waitLine: 'A live shop can change its link once every 30 days. Need it sooner? Message us.',
  message: 'Message us',
  sample: 'Sample shops keep their link.',
  oldLinks: 'Old links that still open your shop',
  // Settings › Shop info, under the link.
  help: 'If you change it, your old link and printed QR codes still work.',
  // Super Admin › a shop › More.
  admin: {
    title: 'Change shop link',
    line: (shop: string) => `${shop} gets a new link. There is no 30-day wait for you.`,
    field: 'New link',
    keeps: 'The old link and printed QR codes will still open the shop.',
    saved: (link: string) => `The link is now ${link}`,
    link: 'Shop link',
    oldLinks: 'Old links that still work',
  },
  activity: (change: string) => `Shop link changed: ${change}`,
} as const;
