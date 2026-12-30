// What the dashboard says in a shop that gives points (T240). Where a sentence names stamps, `pointsMembersWords` has the
// same words for points, so a screen picks one of the two and never writes both.
import { membersWords } from './words.js';

const points = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;

export const pointsWords = {
  points,
  // On a small chip: the order card, Messages, the ticket.
  short: (n: number) => `${n} ${n === 1 ? 'pt' : 'pts'}`,
  ticket: (n: number) => `Member ${points(n)}`,
  memberAria: (n: number) => `Member, ${points(n)}`,
  given: (n: number) => (n === 1 ? 'point given' : 'points given'),
  byHand: 'Points by hand today',
  unit: (n: number) => (n === 1 ? 'point' : 'points'),
  // The two big choices above the editor.
  pick: {
    label: 'Stamps or points',
    stamps: 'Stamps',
    stampsHint: 'One order, one stamp. Easiest to explain',
    points: 'Points',
    pointsHint: 'Spend more, earn more. They choose the prize',
  },
  status: {
    on: 'Customers earn points and use prizes.',
    paused: 'New points stop. Prizes they have enough for still work.',
    off: 'Points are hidden from your shop. Everyone keeps their points.',
  },
  statusSaved: { on: 'Points on', paused: 'Points paused', off: 'Points off' },
  // The card as customers see it, with a slider to try it.
  see: {
    title: 'What they see',
    more: (n: number, prize: string) => `${n} more for ${prize}`,
    all: 'Every prize is ready to use',
    ready: (prize: string) => `${prize} is ready`,
    saveUp: (n: number, prize: string) => `Or save up: ${n} more for ${prize}`,
    aria: (have: number) => `${points(have)} on the card`,
    try: 'Slide to try it',
    tryLabel: 'Try the points',
    about: (n: number, amount: string) => `${points(n)} is about ${amount} of orders`,
  },
  earn: {
    title: 'How do they earn?',
    help: 'Points come by themselves when an order is Done',
    one: '1 point',
    other: 'Other',
    otherLabel: 'Pesos for 1 point',
    picks: 'How many pesos for 1 point',
    fine: 'Counted on what they pay for the items. The delivery fee and discounts earn nothing.',
  },
  prizes: {
    title: 'What can they get?',
    help: 'A small prize soon keeps them coming back',
    after: (amount: string, share: string) => `After ${amount} · costs you ${share}% of that`,
    soldOut: 'Not on the menu now',
    fewer: (name: string) => `Fewer points for ${name}`,
    more: (name: string) => `More points for ${name}`,
    pointsFor: (name: string) => `Points for ${name}`,
    remove: (name: string) => `Remove ${name}`,
    add: 'Add a prize',
    full: 'That is 6 prizes, the most a card can show.',
    same: (n: number) => `Two prizes need ${points(n)}. Change one of them.`,
    none: 'Add at least one prize.',
    generous: (share: string) => `${share}% is a lot to give back. Most shops give 3% to 10%.`,
  },
  addPrize: {
    title: 'Add a prize',
    body: 'Something from your menu, or money off their order.',
    item: 'Free item',
    itemHint: 'They pick a photo they already like',
    off: 'Money off',
    offLabel: 'How much off?',
    itemTitle: (name: string, size: string | null) => `Free ${size ? `${name} (${size})` : name}`,
    pickItem: 'Pick a free item',
    pickHint: 'Tap an item, then its size.',
    offTitle: (amount: string) => `${amount} off`,
    use: 'Add this prize',
  },
  // Changing over from stamps.
  change: {
    title: 'What is a stamp worth?',
    help: 'Members keep what they have',
    label: 'Points for each stamp',
    line: (stamps: number, after: number) =>
      `A full card of ${stamps} stamps becomes ${points(after)}.`,
    short: (prize: string) => `Give more, or a full card is not enough for ${prize}.`,
    bar: 'Ready to give points',
    start: 'Give points',
    ask: 'Give points instead of stamps?',
    askBody: (n: number, worth: number) =>
      `${n === 0 ? 'No one has stamps yet.' : `Each stamp of your ${n} ${n === 1 ? 'member' : 'members'} becomes ${points(worth)}.`} Customers see the new card right away. You can go back later.`,
    done: 'You give points now',
  },
  back: {
    title: 'Your stamp card is still here',
    body: (goal: number, prize: string) => `${goal} stamps for ${prize}, as you left it.`,
    rate: (worth: number) =>
      worth === 1
        ? 'Each point becomes 1 stamp.'
        : `${points(worth)} become 1 stamp. What is left over is rounded up, so nobody loses.`,
    button: 'Go back to stamps',
    ask: 'Go back to stamps?',
    askBody: 'Your points prizes are taken off. Customers see the stamp card right away.',
    confirm: 'Go back',
    cancel: 'Cancel',
    done: 'You give stamps again',
  },
  add: (n: number) => `Add ${points(n)}`,
  takeOff: (n: number) => `Take off ${points(n)}`,
  starter: 'Points are part of Pro. Yours keep working, and you can go back to stamps any time.',
  saved: 'Points saved',
  // Which prize, at the counter.
  choose: {
    title: 'Which prize?',
    body: (name: string, have: number) => `${name} has ${points(have)}.`,
    adds: 'A free item is added to the order. Money off comes off the total.',
    use: 'Use',
    short: (n: number) => `${n} more`,
    left: (n: number) => `${points(n)} left after`,
  },
  receipt: {
    show: 'Their points',
    off: 'Shows once your points are on',
    line: (n: number) => `You have ${points(n)}`,
    ready: 'You can get a prize. Ask for it next time.',
    more: (n: number) => `${n} more for your next prize`,
  },
  welcome: (n: number) => `New members start with ${points(n)}.`,
  newOrder: {
    note: 'Their points are added when this order is done.',
    findHint: 'Members get points when this order is done.',
    nudge: 'A member gets points on orders you make here too.',
    use: 'Use a prize on this order',
    none: 'No prize',
    back: 'Their points go back if you cancel.',
  },
  // News that starts itself.
  news: {
    added: 'Points added',
    addedWhen: 'When an order is done',
    ready: 'Enough for a prize',
    readyWhen: 'When they reach their first prize',
    starters: { ready: 'Prize waiting', almost: 'Close to a prize' },
    starterHelp: { ready: 'For Suki with enough points' },
    audience: { ready: 'Can get a prize', almost: 'Close to a prize' },
    audienceHelp: { ready: 'They have enough points for a prize', almost: 'A few points to go' },
    fill: {
      readyTitle: (prize: string) => {
        const full = `Your ${prize} is waiting`;
        return full.length <= 40 ? full : 'Your prize is waiting';
      },
      readyBody: 'You have enough points. Pick your prize on your next order.',
      almostTitle: 'You are close to a prize',
      almostBody: (prize: string) => {
        const full = `A few more points gets you ${prize}. Order today and earn them.`;
        return full.length <= 120 ? full : 'A few more points gets you a prize. Order today.';
      },
    },
  },
  itemPrize: 'This is one of your points prizes',
  editor: {
    title: 'You give points',
    body: 'Change how they earn and the prizes in Members.',
    open: 'Open points',
  },
  // Home's Members card.
  home: {
    near: (n: number) => `${n} ${n === 1 ? 'is' : 'are'} close to a prize`,
    today: (given: number, joined: number, used: number) =>
      `Today: ${points(given)} given · ${joined} joined · ${used} ${used === 1 ? 'prize' : 'prizes'} used`,
    plain: 'Points and prizes today',
    ready: (n: number) =>
      `${n} ${n === 1 ? 'member has' : 'members have'} enough points for a prize`,
    off: 'Points are off. Members come back for them.',
    turnOn: 'Turn on points',
  },
  history: {
    toPoints: 'Stamps became points',
    toStamps: 'Points became stamps',
  },
};

// The same shape as T with every sentence free to say something else.
type Widen<T> = T extends (...args: infer A) => infer R
  ? (...args: A) => Widen<R>
  : T extends string
    ? string
    : T extends object
      ? { readonly [K in keyof T]: Widen<T[K]> }
      : T;

export type MembersWords = Widen<typeof membersWords>;

const M = membersWords;

/** `membersWords` in a shop that gives points. */
export const pointsMembersWords: MembersWords = {
  ...M,
  summary: { ...M.summary, given: (n) => `${n} ${n === 1 ? 'prize' : 'prizes'} given` },
  pickHint: 'Their points, notes and orders show here.',
  milestone: {
    ...M.milestone,
    body: (n) => `${n} people collect points at your shop. Keep them coming.`,
  },
  start: {
    ...M.start,
    stepCard: 'Turn on points',
    stepCardDone: 'Points are on',
    stepFirstBody: (welcome) =>
      welcome ? 'They get welcome points right away.' : M.start.stepFirstBody(welcome),
    qrLabel: 'Scan to order and get points',
  },
  filters: { ...M.filters, ready: 'Can get a prize', almost: 'Close to a prize' },
  cols: { ...M.cols, card: 'Points' },
  prizes: {
    ...M.prizes,
    cancelBody: (name) =>
      `${name} gets back what the prize took, and the piece goes back to the pile.`,
    cancelledToast: 'Claim cancelled. Their points are back.',
    notCustomTitle: 'Nothing to hand over',
    notCustomBody: 'Points prizes are used at checkout or at the counter.',
    openCard: 'Open points',
  },
  tabs: { ...M.tabs, stampCard: 'Points' },
  cardState: { on: 'Points are on', paused: 'Points are paused', off: 'Points are off' },
  hello: {
    ...M.hello,
    near: (n) =>
      n === 0
        ? 'Nobody is close to a prize right now.'
        : `${n} ${n === 1 ? 'suki is' : 'suki are'} close to a prize.`,
    ready: (n) =>
      n === 0 ? '' : `${n} ${n === 1 ? 'member has' : 'members have'} enough points for a prize.`,
  },
  stats: { ...M.stats, ready: 'Can get a prize', almostNote: () => 'Close to their first prize' },
  groups: {
    ...M.groups,
    ready: { label: () => 'Ready', note: () => 'Enough for a prize' },
    almost: { label: () => 'Close', note: () => 'A few points to go' },
  },
  week: {
    ...M.week,
    title: 'Points this week',
    aria: (n, before) => `${points(n)} in the last 7 days, ${before} the 7 days before`,
  },
  activity: {
    ...M.activity,
    stamp: (name, n) => `${name} got ${points(n)}`,
    reward: (name) => `${name} used a prize`,
    empty: 'Points and prizes show here as they happen.',
  },
  rules: {
    ...M.rules,
    all: 'Everyone who joined.',
    ready: 'Has enough points for a prize.',
    almost: () => 'A few points left for the first prize.',
  },
  sort: { ...M.sort, stamps: 'Most points' },
  sorted: { ...M.sorted, stamps: 'Most points first' },
  near: {
    ...M.near,
    title: () => 'Close to a prize',
    stamp: 'Points',
    stampFor: (name) => `Give ${name} points`,
  },
  stamps: (have) => points(have),
  stampsLabel: (have) => points(have),
  status: { ...M.status, more: (n) => `${n} more` },
  states: {
    ...M.states,
    emptyBody: (welcome) =>
      welcome
        ? 'Share your shop link. Customers get points when they join.'
        : 'Share your shop link. Customers get points from their first order.',
    offTitle: 'Turn on points to reward your suki',
    offBody: 'Members collect points with each order and pick a prize.',
    offTitleTeam: 'Points are off',
    offline: 'You’re offline. Points and prizes wait until you’re back.',
    paused: 'Paused. New points stop; prizes still work.',
    off: 'Points are off. Everyone keeps their points.',
  },
  panel: {
    ...M.panel,
    guestBody: 'Guests have no points. Send them your join link so their next order counts.',
    card: 'Points',
    cardTitle: (have) => points(have),
    readyLine: 'Prize ready',
    addStamp: 'Give points',
    useReward: 'Use a prize',
    moreFor: (n, title) => `${n} more for ${title}`,
    pending: (n) => `${points(n)} on the way`,
    adjust: 'Fix points',
    stopped: 'New points are stopped. Turn them on in Points.',
    paused: 'Paused: no new points. Prizes still work.',
    removeBody:
      'Their name, phone and email are wiped and their points end. Past orders stay in your sales. You cannot undo this.',
    history: 'Points history',
    historyEmpty: 'No points yet.',
  },
  history: {
    ...M.history,
    welcome: 'Welcome points',
    used: (no) => (no ? `Prize used · Order ${no}` : 'Prize used at the counter'),
    given: 'Points given',
    removed: 'Points removed',
  },
  toast: {
    ...M.toast,
    stamped: (have) => `Points given · ${have} now`,
    stampUndone: 'Points undone',
    rewardUsed: 'Prize used',
    rewardUndone: 'Prize undone',
    added: 'Points added',
    removed: 'Points removed',
    prizeGiven: 'Prize given',
  },
  recent: {
    ...M.recent,
    title: (ago) => `Points given ${ago} ago. Give more?`,
    body: 'Give more only if they bought again. Orders made here add their points by themselves.',
    confirm: 'Give points anyway',
  },
  adjust: { ...M.adjust, title: 'Fix points', add: 'Add', remove: 'Take off' },
  chart: {
    ...M.chart,
    title: 'On the way to a prize',
    hint: 'Members by how close they are to the first prize. Tap a bar to see them.',
    ready: 'Prize',
    bar: (step) => (step >= 10 ? 'Enough for a prize' : `${step * 10}% there`),
    summary: (most, count, ready) =>
      `${count > 0 ? `Most members (${count}) are ${most * 10}% there. ` : ''}${ready} ${ready === 1 ? 'has' : 'have'} enough for a prize.`,
  },
};
