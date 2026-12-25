// The landing page's clips and screens (T214): file names in public/landing, their sizes, and when each clip's
// line changes. The words are in landingWords. Clips marked STAND-IN were made from real screens; replace them
// with a real recording (docs/launch.md).

export interface Cue {
  /** From this second on. */
  at: number;
  /** Where the finger taps, in percent of the screen; left out when nothing is tapped. */
  tap?: { x: number; y: number };
}

export interface ClipFile {
  file: string;
  width: number;
  height: number;
  cues?: readonly Cue[];
}

const laptop = { width: 1280, height: 800 } as const;
const tablet = { width: 820, height: 1174 } as const;
const phone = { width: 540, height: 1174 } as const;

export const CLIPS = {
  heroBoard: { file: 'vL_hero', ...laptop },
  // STAND-IN
  heroPhone: { file: 'v_order', ...phone },
  // STAND-IN
  shop: { file: 'v_shop', ...phone },
  pay: {
    file: 'vL_pay',
    ...laptop,
    cues: [
      { at: 0 },
      { at: 1.8, tap: { x: 50, y: 50 } },
      { at: 4.4, tap: { x: 56, y: 88 } },
      { at: 6.6, tap: { x: 82, y: 12 } },
    ],
  },
  send: { file: 'vI_send', ...phone },
  orders: {
    file: 'vL_orders',
    ...laptop,
    cues: [{ at: 0 }, { at: 2.4, tap: { x: 24, y: 30 } }, { at: 8 }],
  },
  ordersPhone: { file: 'neworders', ...phone },
  stamps: { file: 'stampqr', ...phone },
  news: {
    file: 'vP_news',
    ...tablet,
    cues: [
      { at: 0, tap: { x: 60, y: 18 } },
      { at: 6, tap: { x: 50, y: 28 } },
      { at: 8.8, tap: { x: 50, y: 24 } },
      { at: 12, tap: { x: 24, y: 26 } },
    ],
  },
  open: {
    file: 'vP_open',
    ...tablet,
    cues: [
      { at: 0 },
      { at: 1.6, tap: { x: 74, y: 37 } },
      { at: 4, tap: { x: 72, y: 97 } },
      { at: 9, tap: { x: 72, y: 97 } },
      { at: 12.4 },
    ],
  },
  giveStamp: {
    file: 'vL_stamp',
    ...laptop,
    cues: [
      { at: 0, tap: { x: 32, y: 18 } },
      { at: 3.6, tap: { x: 82, y: 36 } },
      { at: 6.4, tap: { x: 82, y: 36 } },
    ],
  },
  soldOut: { file: 'vP_soldout', ...tablet, cues: [{ at: 0 }, { at: 2.6, tap: { x: 92, y: 20 } }] },
  // STAND-IN
  dashboard: {
    file: 'vL_home',
    ...laptop,
    cues: [
      { at: 0, tap: { x: 85, y: 40 } },
      { at: 3.9, tap: { x: 58, y: 52 } },
      { at: 5.6, tap: { x: 86, y: 60 } },
    ],
  },
  // STAND-IN: the counter in 3 steps (Items, Cart, Charge, then Sale complete).
  counter: { file: 'vP_steps', ...tablet },
  icon: { file: 'vI_icon', ...phone },
  add: { file: 'vP_add', ...tablet },
  sizes: { file: 'vP_size', ...tablet },
  soldToday: { file: 'vP_sold', ...tablet },
  insights: { file: 'vL_insights', ...laptop },
  bakery: { file: 'vL_bakery', ...laptop },
  water: { file: 'vL_water', ...laptop },
  apparel: { file: 'vP_apparel', ...tablet },
} as const satisfies Record<string, ClipFile>;

export const mediaUrl = (file: string) => `/landing/${file}`;

/** Which cue a moment belongs to. */
export function cueAt(cues: readonly Cue[], seconds: number): number {
  let index = 0;
  cues.forEach((cue, i) => {
    if (seconds >= cue.at) index = i;
  });
  return index;
}
