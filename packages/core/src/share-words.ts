// Share my shop's QR (T147) and the App poster (T161). Its own file, so storefront pages never carry these
// dashboard-only words.
export const shareWords = {
  description: 'Customers scan the QR or open the link on their phone.',
  // Shop link or App link (T161): the same QR, Save, Print and Copy for each.
  tabs: 'Which link to share',
  shopTab: 'Shop link',
  appTab: 'App link',
  // The Join link (T194): straight to the stamp card's Join form.
  joinTab: 'Join link',
  joinHelp: 'Opens the Join page, so customers get your stamp card at the counter.',
  joinQrLabel: 'QR code for your join link',
  shopHelp: 'Opens your shop so customers can order.',
  appHelp: 'Opens the steps to add your shop to their home screen and turn on notifications.',
  appQrLabel: 'QR code for your app link',
  // The plain QR above the link: the code alone, to save or print.
  qrLabel: 'QR code for your shop link',
  saveQr: 'Save QR',
  saveQrFailed: 'Couldn’t save the QR. Try again.',
  printQr: 'Print QR',

  // The app poster (T161): its QR opens Get the app, the steps to add the shop to a phone.
  appPosterTitle: 'App poster',
  appPosterHelp: 'Its QR opens the steps to add your shop to a phone and turn on notifications.',
  appPosterStampHelp:
    'Its QR opens the steps to add your shop to a phone. It promises your welcome stamp while that is on.',
  appPosterA4: 'Print A4 app poster',
  appPosterA6: 'Print A6 app card',
  appPosterScan: 'Scan to get our app',
  appPosterStamp: 'Get 1 free stamp when you turn on notifications',
  appPosterPlain: 'Order in one tap and get your order updates',
} as const;
