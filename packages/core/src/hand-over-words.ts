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
  // Only the link goes by email; the PIN is told in person.
  email: {
    label: 'Or send it to their email',
    placeholder: 'name@gmail.com',
    send: 'Send email',
    again: 'Send again',
    againIn: (seconds: number) => `Send again in ${seconds} s`,
    invalid: 'Check the email. It looks like name@gmail.com.',
    sent: (email: string) => `Sent to ${email}. If they don’t see it, tell them to look in Spam.`,
    noMore: 'That was the last one for today.',
  },
  scanAria: (name: string) => `QR code for ${name}’s phone`,
  scanFirst: 'Open their phone’s camera and scan',
  thenPin: 'Then type the PIN',
  pinLine: (until: string) =>
    `It shows only now and works until ${until}. Then they pick their own.`,
  // The team's message; it goes with a link that lets them in once they type their PIN.
  // The short code too (T255): on an iPhone the app on the Home Screen can't open a link from a chat.
  teamMessage: (m: { name: string; shop: string; link: string; code: string }) =>
    `Hi ${m.name}! This is your login for ${m.shop}. Open it on your own phone:\n${m.link}\n\nOr in Smart App on your Home Screen, tap Team and type this code: ${m.code}\n\nThen type your PIN.`,
  // The code typed by hand (T255).
  code: 'Team code',
  codeTab: 'Code',
  codeAria: (name: string) => `Team code for ${name}`,
  codeSteps: (name: string) => [
    `On ${name}’s phone or computer, open Smart App`,
    'Tap Team and type this code',
    'Then tap their face and type the PIN',
  ],
  codeCopy: 'Copy code',
  making: 'Making the code',
  codeLine: (until: string) => `Works once, until ${until}.`,
} as const;
