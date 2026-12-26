// Words for Account › Edit details (T217). Their own file, so only that page (and the notice email) loads them.
import { MEMBER_ADDRESSES_MAX } from './schemas/loyalty.js';

export const myDetailsWords = {
  open: 'Edit details',
  openHint: 'Name, mobile, email, PIN and addresses',
  metaTitle: (shop: string) => `Edit details · ${shop}`,
  title: 'Edit details',
  intro: 'Checkout fills these in for you on any phone you log in to.',
  back: 'Back to Account',
  change: 'Change',
  add: 'Add',
  save: 'Save',
  saving: 'Saving…',
  saved: 'Saved',
  cancel: 'Cancel',
  none: 'Not set',

  detailsTitle: 'Name and mobile',
  name: 'Name',
  phone: 'Mobile number',

  email: 'Email',
  emailNone: 'Add one so you can get back in if you forget your PIN.',
  emailTitle: { add: 'Add your email', change: 'Change your email' },
  emailIntro: 'We send a 6-digit code to check it’s yours.',
  emailNew: 'New email',
  emailSame: 'This is already your email.',
  emailOld: 'We also tell your old email about the change.',
  emailOther: 'Use a different email',
  emailHere: 'This changes your card at this shop only.',

  pin: 'PIN',
  pinSet: 'You have a PIN',
  pinNone: 'Set one to log in without an email code.',
  pinSetUp: 'Set a PIN',
  pinTitle: { add: 'Set a PIN', change: 'Change your PIN' },
  pinIntro: 'Log in with your mobile number and this PIN. The shop never sees it.',
  pinSignsOut: 'Other phones logged in with your old PIN are signed out.',
  pinSaved: 'PIN saved',
  newPinHint: 'Not 1234 or 0000.',

  // Checking it is really them before a new mobile or PIN.
  proof: 'Check it’s you',
  currentPin: 'Your PIN now',
  useCode: 'Use an email code instead',
  usePin: 'Use my PIN instead',
  sendCode: (email: string) => `Send a code to ${email}`,
  codeLabel: 'Code from your email',
  codeRequired: 'Type the 6-digit code.',
  askShop: 'Ask the shop for a new starter PIN to change this. Your card has no PIN or email yet.',

  addresses: 'Delivery addresses',
  addressesNone: 'No saved addresses yet.',
  addressAdd: 'Add address',
  addressFull: `You have ${MEMBER_ADDRESSES_MAX} addresses. Remove one to add another.`,
  addressTitle: { add: 'Add an address', change: 'Edit address' },
  isDefault: 'Default',
  makeDefault: 'Use this at checkout by default',
  edit: (address: string) => `Edit ${address}`,
  remove: 'Remove',
  removing: 'Removing…',
  removeTitle: 'Remove this address?',
  removeBody: 'Orders already placed keep their address.',
  keep: 'Keep it',
  removed: 'Address removed',
  areaRequired: 'Pick your delivery area.',
  pinLater: 'You can add your map pin at checkout.',
} as const;

/** Checkout, when a member typed something else for this order. */
export const keepDetailsWords = {
  tick: 'Save this name to my account too',
  contact: 'A new mobile or email here is for this order only.',
  contactLink: 'Change it in my account',
} as const;

/** The notice to the email a card had before. */
export const memberEmailChangedWords = (shop: string) => ({
  subject: `Your ${shop} card has a new email`,
  lines: [
    `The email on your ${shop} member card was just changed. This address no longer opens it.`,
    `If this was not you, message ${shop} now so they can lock the card.`,
  ],
});
