// What customers read in a shop that gives points (T240). Its own file, so only the pages of such a shop carry it.
const points = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;

export const pointsShopWords = {
  unit: (n: number) => (n === 1 ? 'point' : 'points'),
  points,
  // The card, on Home, Rewards and Join.
  guestTitle: (prize: string, need: number) => `${prize} from ${points(need)}`,
  guestBody: (every: string, welcome: number) =>
    `Every ${every} you order is 1 point.${welcome > 0 ? ` Join free, turn on notifications and get ${points(welcome)}.` : ' Join free.'}`,
  rule: (every: string) => `Every ${every} you order is 1 point`,
  ready: (prize: string) => `${prize} is ready`,
  saveUp: (n: number, prize: string) => `Or save up: ${n} more for ${prize}`,
  more: (n: number, prize: string) => `${n} more for ${prize}`,
  all: 'Every prize is ready to use',
  pending: (n: number) => `+${n} on the way`,
  join: 'Join and start earning',
  seePrizes: 'See prizes',
  pausedTitle: 'Points are paused',
  paused: 'New points are paused. Your points are safe, and prizes still work.',
  waitingTitle: 'Your welcome points are waiting',
  waitingBody: 'Turn on notifications and shop news to get them.',
  getPoints: 'Get my points',
  // The list of prizes.
  prizes: 'Prizes',
  of: (have: number, need: number) => `${have} of ${points(need)}`,
  short: (n: number) => `${n} more ${n === 1 ? 'point' : 'points'}`,
  use: 'Use',
  pickAria: (prize: string) => `Use ${prize}`,
  soldOut: 'Sold out today. Your points are safe.',
  // The basket, checkout and the receipt.
  basket: (n: number) => `This order gives you ${points(n)}`,
  basketMore: (amount: string) => `Add ${amount} more for your first point`,
  earn: (n: number) => `You earn ${points(n)} when this order is done`,
  pick: {
    title: 'Your prizes',
    count: (n: number) =>
      n === 1 ? '1 you can use on this order' : `${n} you can use on this order`,
    ask: 'Pick one for this order',
    uses: (need: number, have: number) => `Uses ${need} of your ${points(have)}`,
    change: 'Change',
    none: 'Use nothing',
  },
  receipt: {
    earned: (n: number) => `This order gave you ${points(n)}`,
    pending: (n: number) => `${points(n)} on the way. You get them when the order is done.`,
    joinTitle: 'Join to earn points',
    joinText: 'Join with your email and your next orders earn points for prizes.',
  },
  joinPerk: (every: string) => `Every ${every} is 1 point`,
  welcome: (n: number, prize: string) =>
    n > 0 ? `Start with ${points(n)} when you turn on notifications` : `Collect them for ${prize}`,
  doneBody: (n: number) => `You have ${points(n)}.`,
  doneWaiting: 'One more step and your welcome points are yours.',
  seeCard: 'See my points',
  getApp: {
    stampTitle: 'Get your welcome points',
    stampHelp: 'Your points come as soon as notifications and shop news are on.',
    stampHint: 'One tap turns on order updates and shop news, and your welcome points come in.',
    stampLine:
      'Includes shop news, at most 1 a day. Turn news off any time in Account, your points stay.',
    turnOnStamp: 'Turn on and get my points',
    getStamp: 'Get my points',
    stampIn: 'Your welcome points are in.',
  },
  history: {
    title: 'Points history',
    welcome: 'Welcome points',
    toPoints: 'Your stamps became points',
    toStamps: 'Your points became stamps',
  },
  // On the Sample shops page.
  sample: (prize: string) => `Points for ${prize} and more`,
};
