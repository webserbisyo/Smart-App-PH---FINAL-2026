import type { BoardOrder } from '@smartapp/core';
import { create } from 'zustand';
import { orderNoLabel } from '../orders/order-ticket-label.js';
import type { LimitId } from './limit.js';
import { PRO_FRESH } from './fresh.js';
import { STAFF_ROLES, type StaffPerson, type StaffRole } from './people.js';

// PROTOTYPE state for the Pro plan: who is using this screen, asks waiting for a yes, the activity list and
// the drawers. It lives in memory only and starts fresh on every load.

export const WHYS = ['wrong', 'bad', 'mind', 'long'] as const;
export type Why = (typeof WHYS)[number];
export const HOWS = ['cash', 'gcash', 'next'] as const;
export type How = (typeof HOWS)[number];

/** The order something is about, with what its face needs. */
export type AboutOrder = Pick<BoardOrder, 'customerName' | 'customerAvatar' | 'type' | 'orderNo'>;

export interface Ask {
  id: string;
  kind: 'give_back' | 'discount' | 'cash_out';
  // Staff id of who asks.
  by: string;
  amount: number;
  what: string;
  photo: string | null;
  order: AboutOrder | null;
  why: string;
  how: string;
  at: number;
  // stopped: the person who asked took it back, or promised it for later.
  state: 'waiting' | 'yes' | 'no' | 'stopped';
  // Said with a no: what to do instead.
  reply: string | null;
  // Who answered, and from where.
  answeredBy: string | null;
  via: 'pin' | 'phone' | null;
}

export const LOG_KINDS = [
  'give_back',
  'discount',
  'cash_out',
  'drawer_open',
  'drawer_close',
  'sold_out',
  'cancel',
  'photo',
  'stock',
  'login',
  'price',
  'stamp',
  'prize',
  'voucher',
  'later',
  'limit',
] as const;
export type LogKind = (typeof LOG_KINDS)[number];

export interface LogLine {
  id: string;
  at: number;
  who: string;
  kind: LogKind;
  text: string;
  detail: string | null;
  amount: number | null;
  photo: string | null;
  // Waits for the owner to look at it.
  look: boolean;
}

export interface DrawerRecord {
  id: string;
  who: string;
  // 0 today, 1 yesterday...
  day: number;
  hours: string;
  start: number;
  expected: number;
  counted: number;
  looked: boolean;
}

export interface OpenDrawer {
  who: string;
  start: number;
  cash: number;
  since: number;
}

/** Money that went back on one order: shown on the order from then on. */
export interface Back {
  orderNo: string;
  amount: number;
  what: string;
  why: string;
  // Staff ids: who gave it, and who said yes (null: gave it alone).
  by: string;
  yes: string | null;
  at: number;
}

/** Nobody could say yes in time: no cash leaves, and the owner settles it later. */
export interface Later {
  id: string;
  order: AboutOrder;
  amount: number;
  what: string;
  why: string;
  photo: string | null;
  // Where the money goes.
  phone: string;
  // Staff id of who promised it.
  by: string;
  at: number;
  state: 'waiting' | 'sent' | 'no';
}

interface Shared {
  laters: readonly Later[];
  // How much a cashier may let out alone, and what each one let out this shift (centavos by staff id).
  limit: LimitId;
  // The owner has looked at the money limit once (the first-day card).
  limitSeen: boolean;
  // Which menu items are counted. Null = the sample shop counts everything.
  counting: readonly string[] | null;
  // The first count the owner wrote down, by item id. An item without one has the sample shop's number.
  counts: Readonly<Record<string, number>>;
  alone: Readonly<Record<string, number>>;
  backs: readonly Back[];
  asks: readonly Ask[];
  log: readonly LogLine[];
  drawers: readonly DrawerRecord[];
  open: readonly OpenDrawer[];
  // Stock added in this visit, by item id.
  added: Readonly<Record<string, number>>;
  // People added in this visit.
  hired: readonly StaffPerson[];
  // This week's sales goal in centavos; null: the one we suggest.
  weekGoal: number | null;
}

export interface ProState extends Shared {
  // Moving between plans: a payment for Pro is being checked, or the plan goes back to Starter when it ends.
  moving: 'no' | 'up' | 'down';
  setMoving: (moving: ProState['moving']) => void;
  role: StaffRole;
  personId: string;
  locked: boolean;
  enter: (role: StaffRole, personId: string) => void;
  lock: () => void;
  ask: (ask: Omit<Ask, 'id' | 'at' | 'state' | 'reply' | 'answeredBy' | 'via'>) => string;
  answer: (
    id: string,
    yes: boolean,
    by: string,
    via: 'pin' | 'phone',
    reply?: string | null,
  ) => void;
  stopAsk: (id: string) => void;
  giveLater: (later: Omit<Later, 'id' | 'at' | 'state'>) => void;
  settleLater: (id: string, sent: boolean, by: string) => void;
  setLimit: (limit: LimitId, by: string) => void;
  seeLimit: () => void;
  setCounting: (ids: readonly string[], counts?: Readonly<Record<string, number>>) => void;
  // Money a cashier let out without asking.
  gaveAlone: (personId: string, centavos: number) => void;
  addLog: (line: Omit<LogLine, 'id' | 'at'>) => void;
  looked: (id: string) => void;
  openDrawer: (who: string, start: number) => void;
  closeDrawer: (who: string, counted: number) => number;
  // Cash put in or taken out of the drawer that is open now.
  moveCash: (centavos: number) => void;
  addBack: (back: Omit<Back, 'at'>) => void;
  addStock: (itemId: string, qty: number) => void;
  hire: (person: StaffPerson) => void;
  setGoal: (centavos: number) => void;
}

const MIN = 60_000;
const ago = (minutes: number) => Date.now() - minutes * MIN;

const SEED: Shared = {
  laters: [],
  limit: 'small',
  limitSeen: true,
  counting: null,
  counts: {},
  alone: {},
  backs: [],
  asks: [],
  open: [{ who: 'cashier', start: 100_000, cash: 486_000, since: ago(4 * 60 + 40) }],
  drawers: [
    {
      id: 'd1',
      who: 'second',
      day: 1,
      hours: '5 PM to 10 PM',
      start: 100_000,
      expected: 524_500,
      counted: 519_500,
      looked: false,
    },
    {
      id: 'd2',
      who: 'cashier',
      day: 1,
      hours: '10 AM to 5 PM',
      start: 100_000,
      expected: 431_000,
      counted: 431_000,
      looked: true,
    },
    {
      id: 'd3',
      who: 'second',
      day: 2,
      hours: '5 PM to 10 PM',
      start: 100_000,
      expected: 468_200,
      counted: 468_200,
      looked: true,
    },
    {
      id: 'd4',
      who: 'cashier',
      day: 2,
      hours: '10 AM to 5 PM',
      start: 100_000,
      expected: 389_000,
      counted: 389_500,
      looked: true,
    },
    {
      id: 'd5',
      who: 'second',
      day: 3,
      hours: '5 PM to 10 PM',
      start: 100_000,
      expected: 402_000,
      counted: 402_000,
      looked: true,
    },
    {
      id: 'd6',
      who: 'cashier',
      day: 3,
      hours: '10 AM to 5 PM',
      start: 100_000,
      expected: 377_500,
      counted: 377_500,
      looked: true,
    },
  ],
  log: [
    {
      id: 'l1',
      at: ago(6),
      who: 'cashier',
      kind: 'photo',
      text: 'saw a GCash photo',
      detail: 'Approved from the owner’s phone',
      amount: 34_500,
      photo: null,
      look: false,
    },
    {
      id: 'l2',
      at: ago(22),
      who: 'kitchen',
      kind: 'sold_out',
      text: 'marked 1 item sold out',
      detail: null,
      amount: null,
      photo: null,
      look: false,
    },
    {
      id: 'l3',
      at: ago(48),
      who: 'manager',
      kind: 'give_back',
      text: 'gave money back alone',
      detail: `Order ${orderNoLabel(18)} · Wrong order`,
      amount: 18_900,
      photo: null,
      look: true,
    },
    {
      id: 's1',
      at: ago(64),
      who: 'cashier',
      kind: 'stamp',
      text: 'gave 1 stamp by hand',
      detail: 'Lea Santos · Forgot her phone · 3rd one today',
      amount: null,
      photo: null,
      look: true,
    },
    {
      id: 's2',
      at: ago(82),
      who: 'manager',
      kind: 'prize',
      text: 'gave a prize',
      detail: 'Marco Dizon · Full card used',
      amount: null,
      photo: null,
      look: false,
    },
    {
      id: 'l4',
      at: ago(95),
      who: 'cashier',
      kind: 'discount',
      text: 'gave a discount',
      detail: `Order ${orderNoLabel(14)} · Senior`,
      amount: 5_800,
      photo: null,
      look: false,
    },
    {
      id: 's3',
      at: ago(112),
      who: 'cashier',
      kind: 'stamp',
      text: 'gave 1 stamp by hand',
      detail: 'Lea Santos · Order before joining',
      amount: null,
      photo: null,
      look: false,
    },
    {
      id: 'l5',
      at: ago(130),
      who: 'manager',
      kind: 'stock',
      text: 'added stock',
      detail: '4 items, 120 pieces',
      amount: null,
      photo: null,
      look: false,
    },
    {
      id: 's4',
      at: ago(171),
      who: 'cashier',
      kind: 'stamp',
      text: 'gave 1 stamp by hand',
      detail: 'Lea Santos · Forgot her phone',
      amount: null,
      photo: null,
      look: false,
    },
    {
      id: 'l6',
      at: ago(205),
      who: 'cashier',
      kind: 'cancel',
      text: 'cancelled an order',
      detail: `Order ${orderNoLabel(7)} · Customer asked`,
      amount: 24_500,
      photo: null,
      look: false,
    },
    {
      id: 'l7',
      at: ago(278),
      who: 'cashier',
      kind: 'drawer_open',
      text: 'opened the drawer',
      detail: 'Counted the starting cash',
      amount: 100_000,
      photo: null,
      look: false,
    },
    {
      id: 'l8',
      at: ago(280),
      who: 'manager',
      kind: 'login',
      text: 'started the day',
      detail: 'Own phone',
      amount: null,
      photo: null,
      look: false,
    },
  ],
  added: {},
  hired: [],
  weekGoal: null,
};

const EMPTY: Shared = {
  backs: [],
  asks: [],
  log: [],
  drawers: [],
  open: [],
  laters: [],
  limit: 'small',
  limitSeen: false,
  counting: [],
  counts: {},
  alone: {},
  added: {},
  hired: [],
  weekGoal: null,
};

const ROLE_KEY = 'smartapp:pro-role';

function firstRole(): StaffRole {
  try {
    const asked = new URLSearchParams(window.location.search).get('as');
    const saved = asked ?? window.sessionStorage.getItem(ROLE_KEY);
    return STAFF_ROLES.find((r) => r === saved) ?? 'owner';
  } catch {
    return 'owner';
  }
}

let n = 0;
const nextId = (letter: string) => `${letter}${Date.now().toString(36)}${(n += 1)}`;

export const usePro = create<ProState>((set, get) => ({
  ...(PRO_FRESH ? EMPTY : SEED),
  moving: 'no',
  role: firstRole(),
  // The first person of the role until someone picks a face.
  personId: '',
  locked: false,
  enter: (role, personId) => {
    try {
      window.sessionStorage.setItem(ROLE_KEY, role);
    } catch {
      // Storage blocked: the role is kept until the page reloads.
    }
    set({ role, personId, locked: false });
  },
  lock: () => set({ locked: true }),
  ask: (ask) => {
    const id = nextId('a');
    set((s) => ({
      asks: [
        {
          ...ask,
          id,
          at: Date.now(),
          state: 'waiting',
          reply: null,
          answeredBy: null,
          via: null,
        },
        ...s.asks,
      ],
    }));
    return id;
  },
  answer: (id, yes, by, via, reply = null) => {
    const found = get().asks.find((a) => a.id === id);
    if (!found || found.state !== 'waiting') return;
    set((s) => ({
      asks: s.asks.map((a) =>
        a.id === id ? { ...a, state: yes ? 'yes' : 'no', reply, answeredBy: by, via } : a,
      ),
    }));
    if (yes)
      get().addLog({
        who: found.by,
        kind: found.kind,
        text:
          found.kind === 'give_back'
            ? 'gave money back'
            : found.kind === 'discount'
              ? 'gave a discount'
              : 'took cash from the drawer',
        detail: [found.order ? `Order ${orderNoLabel(found.order.orderNo)}` : null, found.why]
          .filter(Boolean)
          .join(' · '),
        amount: found.amount,
        photo: found.photo,
        look: false,
      });
  },
  stopAsk: (id) =>
    set((s) => ({
      asks: s.asks.map((a) =>
        a.id === id && a.state === 'waiting' ? { ...a, state: 'stopped' } : a,
      ),
    })),
  giveLater: (later) => {
    set((s) => ({
      laters: [...s.laters, { ...later, id: nextId('g'), at: Date.now(), state: 'waiting' }],
    }));
    get().addLog({
      who: later.by,
      kind: 'later',
      text: `promised ${later.order.customerName} money for later`,
      detail: `Nobody could say yes in time · ${later.why}`,
      amount: later.amount,
      photo: later.photo,
      look: false,
    });
  },
  settleLater: (id, sent, by) => {
    const found = get().laters.find((l) => l.id === id);
    if (!found || found.state !== 'waiting') return;
    set((s) => ({
      laters: s.laters.map((l) => (l.id === id ? { ...l, state: sent ? 'sent' : 'no' } : l)),
    }));
    get().addLog({
      who: by,
      kind: 'give_back',
      text: sent
        ? `sent ${found.order.customerName} the money`
        : `did not send ${found.order.customerName} the money`,
      detail: found.why,
      amount: found.amount,
      photo: found.photo,
      look: false,
    });
  },
  seeLimit: () => {
    if (!get().limitSeen) set({ limitSeen: true });
  },
  setCounting: (counting, counts) => set((s) => ({ counting, counts: { ...s.counts, ...counts } })),
  setLimit: (limit, by) => {
    if (get().limit === limit) return;
    set({ limit });
    get().addLog({
      who: by,
      kind: 'limit',
      text: 'changed the money limit',
      detail: null,
      amount: null,
      photo: null,
      look: false,
    });
  },
  gaveAlone: (personId, centavos) =>
    set((s) => ({ alone: { ...s.alone, [personId]: (s.alone[personId] ?? 0) + centavos } })),
  addLog: (line) => set((s) => ({ log: [{ ...line, id: nextId('l'), at: Date.now() }, ...s.log] })),
  looked: (id) =>
    set((s) => ({
      log: s.log.map((l) => (l.id === id ? { ...l, look: false } : l)),
      drawers: s.drawers.map((d) => (d.id === id ? { ...d, looked: true } : d)),
    })),
  openDrawer: (who, start) => {
    set((s) => ({
      open: [
        ...s.open.filter((d) => d.who !== who),
        { who, start, cash: start, since: Date.now() },
      ],
    }));
    get().addLog({
      who,
      kind: 'drawer_open',
      text: 'opened the drawer',
      detail: 'Counted the starting cash',
      amount: start,
      photo: null,
      look: false,
    });
  },
  closeDrawer: (who, counted) => {
    const mine = get().open.find((d) => d.who === who);
    const expected = mine?.cash ?? counted;
    set((s) => ({
      open: s.open.filter((d) => d.who !== who),
      drawers: [
        {
          id: nextId('d'),
          who,
          day: 0,
          hours: '10 AM to now',
          start: mine?.start ?? 0,
          expected,
          counted,
          looked: counted === expected,
        },
        ...s.drawers,
      ],
    }));
    get().addLog({
      who,
      kind: 'drawer_close',
      text: 'closed the drawer',
      detail: counted === expected ? 'Exact' : null,
      amount: counted,
      photo: null,
      look: counted !== expected,
    });
    return counted - expected;
  },
  moveCash: (centavos) =>
    set((s) => ({
      open: s.open.map((d, i) => (i === 0 ? { ...d, cash: d.cash + centavos } : d)),
    })),
  addBack: (back) => set((s) => ({ backs: [...s.backs, { ...back, at: Date.now() }] })),
  addStock: (itemId, qty) =>
    set((s) => ({ added: { ...s.added, [itemId]: (s.added[itemId] ?? 0) + qty } })),
  hire: (person) => set((s) => ({ hired: [...s.hired, person] })),
  setGoal: (weekGoal) => set({ weekGoal }),
  setMoving: (moving) => set({ moving }),
}));

// Two screens of the demo side by side (the counter tablet and the owner's phone) share what happens: the
// page around them passes each change on. Outside that page nothing listens.
const CHANNEL = 'smartapp-pro-demo';
let quiet = false;

function shared(s: ProState): Shared {
  return {
    backs: s.backs,
    asks: s.asks,
    log: s.log,
    drawers: s.drawers,
    open: s.open,
    added: s.added,
    hired: s.hired,
    weekGoal: s.weekGoal,
    laters: s.laters,
    limit: s.limit,
    limitSeen: s.limitSeen,
    counting: s.counting,
    counts: s.counts,
    alone: s.alone,
  };
}

function isMessage(data: unknown): data is { channel: string; shared: Shared } {
  return typeof data === 'object' && data !== null && 'channel' in data && data.channel === CHANNEL;
}

export function shareProDemo(): void {
  if (window.parent === window) return;
  usePro.subscribe((next, before) => {
    if (quiet) return;
    if (
      next.backs === before.backs &&
      next.asks === before.asks &&
      next.log === before.log &&
      next.drawers === before.drawers &&
      next.open === before.open &&
      next.added === before.added &&
      next.hired === before.hired &&
      next.weekGoal === before.weekGoal &&
      next.laters === before.laters &&
      next.limit === before.limit &&
      next.limitSeen === before.limitSeen &&
      next.counting === before.counting &&
      next.counts === before.counts &&
      next.alone === before.alone
    )
      return;
    window.parent.postMessage({ channel: CHANNEL, shared: shared(next) }, '*');
  });
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || !isMessage(event.data)) return;
    quiet = true;
    usePro.setState(event.data.shared);
    quiet = false;
  });
}
