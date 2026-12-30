// Words for handing a new login to someone: a member's card (T216) or a person on the team (T227). One window for both (T243).
export const handOverWords = {
  ways: 'How to give it',
  send: 'Send it',
  scan: 'Scan QR',
  tablet: 'Shop tablet',
  draft: 'Your message',
  draftTo: (to: string) => `Your message to ${to}`,
  // The message has no PIN when it opens the shop's side.
  pinApart: 'The PIN is not in the message. Tell them yourself.',
  text: 'Send by text',
  share: 'Messenger or other app',
  shareShort: 'Other app',
  copy: 'Copy message',
  scanAria: (name: string) => `QR code for ${name}’s phone`,
  scanFirst: 'Open their phone’s camera and scan',
  thenPin: 'Then type the PIN',
  pinLine: (until: string) =>
    `It shows only now and works until ${until}. Then they pick their own.`,
  // The team's message; it goes with a link that lets them in once they type their PIN.
  teamMessage: (m: { name: string; shop: string; link: string }) =>
    `Hi ${m.name}! This is your login for ${m.shop}.\n\nOpen this on your own phone: ${m.link}\n\nThen type the PIN I give you.`,
} as const;
