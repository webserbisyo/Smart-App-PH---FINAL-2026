// Words of the kitchen screen (food) and the packing screen (retail), T228. Their own file, so only the tablet that
// shows it loads them. The shop's kind picks the words; code never compares it (AGENTS.md rule 7).
import type { ShopKind } from './schemas/demo-shop.js';

const kindWords: Readonly<
  Record<
    ShopKind,
    { now: string; todo: string; made: string; clear: string; stop: string; noItems: string }
  >
> = {
  food: {
    now: 'Cook now',
    todo: 'To cook',
    made: 'cooked today',
    clear: 'Nothing to cook',
    stop: 'Stop cooking this',
    noItems: 'Your menu is empty',
  },
  retail: {
    now: 'Pack now',
    todo: 'To pack',
    made: 'packed today',
    clear: 'Nothing to pack',
    stop: 'Stop packing this',
    noItems: 'You have no products yet',
  },
};

export const boardWords = {
  kind: kindWords,
  close: 'Close',
  switch: 'Switch',
  show: 'Show',
  ready: 'Ready',
  later: 'Later',
  minutesEach: (n: number) => `${n} min each`,
  nothingHere: 'Nothing here',
  clearLine: 'New orders show here by themselves, with a sound.',
  readyLine: 'What you finish waits here until the counter hands it over.',
  laterLine: 'Orders for later today or another day wait here.',
  late: (n: number) => `${n} late`,
  // The solid block of minutes on a ticket.
  time: {
    left: 'min left',
    late: 'min late',
    waiting: 'min waiting',
    due: 'due',
    tomorrow: 'tomorrow',
  },
  changed: 'Changed',
  added: 'Added after Ready',
  cancelled: 'Cancelled',
  ok: 'OK',
  allMade: 'Done',
  allMadeBusy: 'Saving...',
  sizeCount: (qty: number, label: string) => `${qty} ${label}`,
  undo: 'Undo',
  isReady: (no: string) => `${no} is ready`,
  started: (no: string) => `${no} started`,
  // Offline or a server that does not answer.
  offline: 'No connection',
  offlineLine: (time: string) =>
    `Last checked ${time}. New orders do not show until it is back. Ask the counter.`,
  errorTitle: 'Can’t open the orders',
  tryAgain: 'Try again',
  gone: 'The order changed. Look at the ticket again.',
  // Sound.
  quiet: 'Tap anywhere for sound',
  // What ran out.
  soldOut: 'Sold out',
  outTitle: 'What ran out?',
  outError: 'Can’t open the items',
  outLine: 'Customers see it right away. It comes back by itself when the shop opens again.',
  find: 'Find an item',
  clearFind: 'Clear',
  noneFound: 'Nothing found',
  noneFoundLine: 'Try a shorter word.',
  sizesOut: (n: number) => `${n} out`,
  sizesTitle: (name: string) => `Which ${name} ran out?`,
  allSizes: 'All of it',
  stillHave: 'Still have it',
  backToItems: 'Back to all items',
  noItemsLine: 'The owner adds them first.',
} as const;
