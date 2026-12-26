// Words for adding a whole customer list (T218).
import { MEMBER_LIST_MAX } from './schemas/member-list.js';
import { ADD_MEMBER_MAX_STAMPS } from './schemas/member-pin.js';

const people = (n: number): string =>
  n === 1 ? '1 person' : `${n.toLocaleString('en-PH')} people`;
const members = (n: number): string => (n === 1 ? '1 member' : `${n} members`);

export const memberListWords = {
  open: 'Add a whole list',
  openHint: 'From Excel, Google Sheets or a CSV file',
  title: 'Add a list',
  intro: `Up to ${MEMBER_LIST_MAX} people at a time. Nothing is saved until you check it.`,
  paste: 'Your customer list',
  pasteHint:
    'In Excel or Google Sheets, select the rows with name, mobile, email and stamps, then copy and paste them here. Email and stamps can be empty.',
  pastePlaceholder:
    'Name\tMobile\tEmail\tStamps\nJuan dela Cruz\t0917 123 4567\tjuan@example.com\t3',
  upload: 'Upload CSV',
  uploadBad: 'This file can’t be read. In Excel, save it as CSV, or copy the rows and paste them.',
  empty: 'Paste your list first.',
  noPeople: 'No names or mobile numbers found. Copy the columns with name and mobile.',
  check: 'Check list',
  checking: 'Checking…',
  checked: 'Checked',
  checkTitle: 'Check your list',
  found: (n: number) => `${people(n)} on your list`,
  over: (n: number) =>
    `Your list is longer than ${MEMBER_LIST_MAX}. The last ${people(n)} are not here. Add them as a second list.`,
  groups: { ready: 'Ready', fix: 'To fix', member: 'Has a card' },
  groupHint: {
    ready: 'These get a card and a starter PIN.',
    fix: 'Fix them here, or leave them out.',
    member: 'They keep the card they have. Stamps on your list are not added.',
  },
  groupsLabel: 'Parts of your list',
  none: { ready: 'Nobody is ready yet.', fix: 'Nothing to fix.', member: 'Nobody has a card yet.' },
  row: (line: number) => `Row ${line}`,
  noName: 'No name',
  stamps: (n: number) => (n === 1 ? '1 stamp' : `${n} stamps`),
  cardOf: (name: string) => `Card: ${name}`,
  fix: 'Fix',
  fixSave: 'Save row',
  fixCancel: 'Cancel',
  remove: 'Leave out',
  stampsLabel: 'Stamps',
  problem: {
    name: 'No name',
    name_long: 'The name is longer than 80 letters',
    phone_missing: 'No mobile number',
    phone_digits: (digits: number) =>
      `The number has ${digits} digits. It needs 11, like 0917 123 4567.`,
    phone: 'Not a mobile number like 0917 123 4567',
    email: 'Not an email like juan@example.com',
    stamps: `Stamps must be 0 to ${ADD_MEMBER_MAX_STAMPS}`,
    phone_twice: 'Same number as another row. For a family, add the second card with Add member.',
    email_twice: 'Same email as another row',
  },
  agreed: 'These customers said yes to being added',
  agreedRequired: 'You need your customers’ yes first, then tick this.',
  leftOut: (n: number) => `${people(n)} to fix will be left out.`,
  save: (n: number) => `Add ${members(n)}`,
  saving: (done: number, all: number) => `Adding ${done} of ${all}`,
  savingHint: 'Keep this open until it is done.',
  stopped: (done: number, left: number) =>
    `${members(done)} added. ${people(left)} still waiting. Check your internet, then continue.`,
  carryOn: 'Continue',
  doneTitle: (n: number) => `${members(n)} added`,
  skipped: (n: number) => `${people(n)} got a card in the meantime, so no second card was made.`,
  pinsOnce: (until: string) =>
    `Starter PINs show only here, once, and work until ${until}. Download the list, or copy each message now.`,
  shared: (pin: string) => `Everyone’s starter PIN is ${pin}.`,
  download: 'Download list',
  downloadHint: 'Has every PIN. Keep the file private.',
  file: (day: string) => `new-members-${day}.csv`,
  columns: ['Name', 'Mobile', 'Member code', 'Starter PIN', 'Message'],
  pinCell: (pin: string) => `PIN ${pin}`,
  copyOne: (name: string) => `Copy message for ${name}`,
  seeWaiting: 'See not logged in',
  more: (n: number) => `Show ${n} more`,
  leaveTitle: 'Close without the PINs?',
  leaveBody:
    'The starter PINs will not show again. You can still give anyone a new one from their card.',
  leave: 'Close anyway',
  stay: 'Go back',
} as const;
