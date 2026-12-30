// The mock back end for a yes for big money and for items that come back (T230): the same rules from core as NestJS,
// on the sample orders. On sample data nobody holds the other phone, so the manager answers by themselves after a few
// seconds; `?mock=pro-ask-no` and `?mock=pro-ask-quiet` show the other two endings.
import {
  askStatus,
  AskHelperSchema,
  AskInputSchema,
  AskSchema,
  balanceOf,
  canCancel,
  canReturnItems,
  customerMoneyWords,
  editBlock,
  formatPeso,
  GiveBackLimitSchema,
  isWholeOrder,
  manilaDate,
  mayGiveBack,
  normalisePhPhone,
  returnAmount,
  ReturnItemsInputSchema,
  returnWays,
  type Actor,
  type Ask,
  type AskHelper,
  type AskInput,
  type AskReply,
  type AskState,
  type BoardOrder,
  type CashierLimit,
  type ErrorCode,
  type MoneyPromise,
  type OwnerOrder,
  type OwnerOrderPayload,
  type PaymentMethod,
  type PlanTier,
  type ReturnedItem,
  type ReturnPick,
  type ReturnReason,
  type StaffFaceData,
} from '@smartapp/core';
import type { OwnerAsksAdapter } from '../adapters/types';
import { cashTakenAlone, cashTakenTimes, type DrawersMockDeps } from './drawers';
import { standing, takenAlone, type DiscountsMockDeps, type NewGiven } from './discounts';
import { addGiveBack, paymentsOf } from './order-payments';
import type { MockScenario } from './scenario-state';
import {
  addMinutes,
  sharedOn,
  lineIdOf,
  paidOf,
  prizeLineOf,
  prizeOff,
  type OrderRecord,
  type ShopState,
} from './state';
import { mockActor } from './team-browser';
import { hasSampleTeam, SAMPLE_PEOPLE } from './team-sample';

/** How long the sample manager takes to answer. */
const ANSWERS_AFTER_MS = 6_000;

export interface AskRecord {
  id: string;
  input: AskInput;
  by: StaffFaceData;
  askedAt: string;
  state: AskState;
  answer: { by: StaffFaceData; at: string; way: 'login' | 'pin'; reply: AskReply | null } | null;
  usedAt: string | null;
  promisedAt: string | null;
  sendTo: string | null;
  // Pesos off (T231): what the items cost, and for a sale that is not an order yet what is in it and whose it is.
  off?: { from: number; items: ReturnedItem[]; member: SaleMember | null } | undefined;
}

type SaleMember = NonNullable<NonNullable<Ask['off']>['member']>;

/** A sale on the screen, priced the way New order prices it. */
export interface SaleNow {
  left: number;
  items: ReturnedItem[];
  member: SaleMember | null;
}

/** Items that came back and were paid for, on the order they came from. */
export interface ReturnRecord {
  id: string;
  picks: ReturnPick[];
  why: ReturnReason;
}

type OrderInput = Exclude<AskInput, { cause: 'cash_out' }>;

/** The order a question is about; none for a sale that is not one yet (T231), or cash from the drawer (T232). */
export const askOrder = (a: Pick<AskRecord, 'input'>): string | null =>
  a.input.cause === 'cash_out' ? null : a.input.orderId;

const statusOf = (a: AskRecord, now: Date) =>
  askStatus({ ...a, answeredAt: a.answer?.at ?? null }, now);

/** The order's lines as the money rules need them. */
export function soldLines(s: ShopState, o: OrderRecord) {
  const prize = prizeLineOf(s, o);
  return o.receipt.lines.map((l, i) => ({ ...l, id: lineIdOf(o, i), isReward: l === prize }));
}

/** How many of each line came back already, or are promised. */
export function backOf(s: ShopState, o: OrderRecord, except?: AskRecord): Map<string, number> {
  const promised = (s.asks ?? []).flatMap((a) =>
    a !== except &&
    a.input.cause === 'returned' &&
    a.input.orderId === o.id &&
    a.promisedAt !== null &&
    a.state === 'waiting'
      ? [a.input]
      : [],
  );
  const out = new Map<string, number>();
  for (const { picks } of [...(o.returns ?? []), ...promised])
    for (const p of picks) out.set(p.lineId, (out.get(p.lineId) ?? 0) + p.qty);
  return out;
}

export function itemsOf(
  s: ShopState,
  o: OrderRecord,
  picks: readonly ReturnPick[],
): ReturnedItem[] {
  return soldLines(s, o).flatMap((l) => {
    const qty = picks.find((p) => p.lineId === l.id)?.qty ?? 0;
    if (qty === 0) return [];
    const photo = s.shop.catalog.items.find((i) => i.id === l.itemId)?.photos[0] ?? null;
    return [{ name: l.name, variantLabel: l.variantLabel, qty, photo }];
  });
}

export function promisesOf(s: ShopState, o: OrderRecord): MoneyPromise[] {
  return (s.asks ?? []).flatMap((a) =>
    a.input.cause !== 'cash_out' &&
    a.input.cause !== 'discount' &&
    a.input.orderId === o.id &&
    a.promisedAt !== null &&
    a.state === 'waiting'
      ? [
          {
            askId: a.id,
            cause: a.input.cause,
            amount: a.input.amount,
            at: a.promisedAt,
            by: a.by,
            why: a.input.cause === 'returned' ? a.input.why : null,
            items: a.input.cause === 'returned' ? itemsOf(s, o, a.input.picks) : [],
          },
        ]
      : [],
  );
}

/** The question at the counter about this order right now. */
export const openAskOf = (s: ShopState, o: OrderRecord, now: Date): AskRecord | undefined =>
  s.asks?.find((a) => askOrder(a) === o.id && ['waiting', 'yes'].includes(statusOf(a, now)));

export interface AsksMockDeps {
  run: <T>(area: 'orders', fn: () => T) => Promise<T>;
  ownerShop: () => Promise<string>;
  requireShop: (slug: string) => ShopState;
  tier: (slug: string) => Promise<PlanTier>;
  // The owner and the managers, with the state of their PIN.
  helpers: (slug: string) => Promise<Omit<AskHelper, 'rings'>[]>;
  rings: (slug: string) => Promise<{ owner: boolean; phones: readonly string[] }>;
  limit: (slug: string) => CashierLimit;
  // Counts the try and refuses a wrong one, like the staff login.
  checkPin: (slug: string, staffId: string, pin: string) => void;
  boardOrder: (s: ShopState, o: OrderRecord) => BoardOrder;
  ownerOrder: (s: ShopState, o: OrderRecord) => OwnerOrder;
  cancel: (s: ShopState, o: OrderRecord, reason: string, money: GoesBack | 'later') => void;
  // Change of an order that got smaller.
  giveChange: (o: OrderRecord, yes: Actor | null) => void;
  takeStampBack: (s: ShopState, o: OrderRecord, whole: boolean, at: string) => void;
  // The items of a sale that is not an order yet (T231).
  saleNow: (s: ShopState, sale: OwnerOrderPayload) => SaleNow;
  changeDiscount: (o: OrderRecord, next: NewGiven) => void;
  persist: () => void;
  now: () => Date;
  scenario: () => MockScenario;
  fail: (code: ErrorCode, status: number) => never;
}

/** How a payment row says it went back: with whose yes, and sent which way when it was promised first. */
export interface GoesBack {
  yes: Actor | null;
}

export interface AsksMock {
  adapter: OwnerAsksAdapter;
  /** Refuses what a cashier may not give back alone, as the API does. */
  mayGo: (s: ShopState, slug: string, amount: number) => void;
  takeYes: DiscountsMockDeps['takeYes'];
  takeCashYes: DrawersMockDeps['takeYes'];
  peekFrom: DiscountsMockDeps['peekFrom'];
  /** The sale the yes was for is an order now. */
  becameOrder: (s: ShopState, askId: string, orderId: string) => void;
}

let nextId = 0;

/** The change itself: its request key only stops a double tap, and the strict schemas refuse it. */
export const withoutKey = (input: object): unknown =>
  Object.fromEntries(Object.entries(input).filter(([key]) => key !== 'requestKey'));

export const actorFace = (person: StaffFaceData): Actor =>
  person.role === 'owner' ? { kind: 'owner' } : { kind: 'staff', person };

export function createAsksMock(deps: AsksMockDeps): AsksMock {
  const iso = () => deps.now().toISOString();

  /** What this person gave back today without anybody's yes. */
  function givenAlone(s: ShopState, staffId: string): number {
    const today = manilaDate(deps.now());
    return s.orders
      .flatMap((o) => o.payments ?? [])
      .filter(
        (p) =>
          p.kind === 'give_back' &&
          p.yes === null &&
          p.by?.kind === 'staff' &&
          p.by.person.id === staffId &&
          manilaDate(p.at) === today,
      )
      .reduce(
        (n, p) => n + p.amount,
        takenAlone(s, staffId, deps.now()) + cashTakenAlone(s, staffId, deps.now()),
      );
  }

  const cashier = (): StaffFaceData | null => {
    const me = mockActor();
    return me.kind === 'staff' && me.person.role === 'cashier' ? me.person : null;
  };

  function mayGo(s: ShopState, slug: string, amount: number): void {
    const me = cashier();
    if (me && !mayGiveBack('cashier', deps.limit(slug), amount, givenAlone(s, me.id)))
      deps.fail('over_limit', 403);
  }

  const orderOf = (s: ShopState, id: string): OrderRecord =>
    s.orders.find((o) => o.id === id) ?? deps.fail('not_found', 404);

  /** Whether the act is possible on this order right now, for exactly this money. */
  function check(s: ShopState, o: OrderRecord, input: OrderInput, except?: AskRecord): void {
    const { receipt: r } = o;
    if (input.cause === 'discount') {
      const block = editBlock(r);
      if (block) deps.fail(block, 409);
      if (input.amount > leftOf(o)) deps.fail('invalid_input', 422);
      return;
    }
    if (input.cause === 'returned') {
      const lines = soldLines(s, o);
      const lastStepAt = r.events.at(-1)?.at ?? r.placedAt;
      const back = backOf(s, o, except);
      const left = lines.map((l) => ({ qty: l.qty, back: 0 }));
      if (!canReturnItems({ ...r, lastStepAt, lines: left }, deps.now()))
        deps.fail('invalid_transition', 409);
      const given = sharedOn(o);
      if (returnAmount(lines, r.totals.discount, back, input.picks, given) !== input.amount)
        deps.fail('order_changed', 409);
      return;
    }
    if (input.cause === 'cancelled' && !canCancel(r.status)) deps.fail('invalid_transition', 409);
    const paidAmount = paidOf(o);
    const back =
      input.cause === 'cancelled'
        ? paidAmount
        : balanceOf({ total: r.totals.total, paidAmount }).back;
    if (back !== input.amount) deps.fail('order_changed', 409);
  }

  function tell(o: OrderRecord, id: string, text: string): void {
    o.receipt.messages.push({
      id: `${o.id}-${id}`,
      kind: 'status',
      at: iso(),
      status: null,
      proof: null,
      text,
      from: 'shop',
      via: 'app',
      seenAt: null,
    });
  }

  function giveForItems(
    s: ShopState,
    o: OrderRecord,
    input: Extract<AskInput, { cause: 'returned' }>,
    method: PaymentMethod,
    yes: Actor | null,
    except?: AskRecord,
  ): void {
    const whole = isWholeOrder(soldLines(s, o), backOf(s, o, except), input.picks);
    const id = `return-${o.id}-${(o.returns?.length ?? 0) + 1}`;
    addGiveBack(o, {
      cause: 'returned',
      amount: input.amount,
      at: iso(),
      method,
      yes,
      back: { why: input.why, items: itemsOf(s, o, input.picks) },
    });
    o.returns = [...(o.returns ?? []), { id, picks: input.picks, why: input.why }];
    o.receipt.returnedAmount += input.amount;
    deps.takeStampBack(s, o, whole, iso());
    tell(o, id, customerMoneyWords.givenBack(formatPeso(input.amount), method));
  }

  const isBy = (by: Actor | null | undefined, id: string) =>
    by?.kind === 'staff' && by.person.id === id;

  /** How often this person gave money back that day already. */
  const gaveBefore = (s: ShopState, a: AskRecord, day: string): number =>
    s.orders
      .flatMap((r) => r.payments ?? [])
      .filter((p) => p.kind === 'give_back' && isBy(p.by, a.by.id) && manilaDate(p.at) === day)
      .length;

  /** The same for pesos off (T231). */
  const offBefore = (s: ShopState, a: AskRecord, day: string): number =>
    s.orders
      .flatMap(standing)
      .filter(
        (d) =>
          d.input.kind === 'pesos' &&
          d.input.askId !== a.id &&
          isBy(d.by, a.by.id) &&
          manilaDate(d.at) === day,
      ).length;

  function shown(s: ShopState, a: AskRecord): Ask {
    const orderId = askOrder(a);
    const o = orderId === null ? null : orderOf(s, orderId);
    const start = manilaDate(deps.now());
    const { input } = a;
    const phone = a.sendTo ? normalisePhPhone(a.sendTo) : null;
    const theirs = o?.customerPhone ? normalisePhPhone(o.customerPhone) : null;
    return AskSchema.parse({
      id: a.id,
      order: o && deps.boardOrder(s, o),
      cause: input.cause,
      amount: input.amount,
      off:
        input.cause === 'discount' && a.off
          ? { from: a.off.from, why: input.why, member: a.off.member }
          : null,
      take: input.cause === 'cash_out' ? { why: input.why, note: input.note } : null,
      items: o && input.cause === 'returned' ? itemsOf(s, o, input.picks) : (a.off?.items ?? []),
      why: input.cause === 'returned' ? input.why : null,
      method: input.cause === 'returned' ? input.method : null,
      reason: input.cause === 'cancelled' ? input.reason : null,
      by: a.by,
      askedAt: a.askedAt,
      status: statusOf(a, deps.now()),
      answer: a.answer,
      earlier: {
        gave:
          input.cause === 'discount'
            ? offBefore(s, a, start)
            : input.cause === 'cash_out'
              ? cashTakenTimes(s, a.by.id, start)
              : gaveBefore(s, a, start),
        asked: (s.asks ?? []).filter(
          (b) => b.by.id === a.by.id && b.askedAt < a.askedAt && manilaDate(b.askedAt) === start,
        ).length,
      },
      promisedAt: a.promisedAt,
      sendTo: a.sendTo,
      sendToIs: !phone?.ok
        ? null
        : !theirs?.ok
          ? 'none'
          : theirs.e164 === phone.e164
            ? 'same'
            : 'other',
    });
  }

  /** The sample manager (or the owner) looks at their phone by themselves. */
  async function maybeAnswer(slug: string): Promise<StaffFaceData | null> {
    const how = deps.scenario().ask;
    if (how === 'quiet' || cashier() === null) return null;
    const [owner, manager] = await deps.helpers(slug);
    return manager ?? owner ?? null;
  }
  function answerOf(a: AskRecord, boss: StaffFaceData | null): void {
    const waited = deps.now().getTime() - Date.parse(a.askedAt);
    if (!boss || statusOf(a, deps.now()) !== 'waiting' || waited < ANSWERS_AFTER_MS) return;
    const no = deps.scenario().ask === 'no';
    a.state = no ? 'no' : 'yes';
    a.answer = {
      by: boss,
      at: iso(),
      way: 'login',
      reply: no
        ? askOrder(a) === null || a.input.cause === 'discount'
          ? 'call_me'
          : 'was_used'
        : null,
    };
  }

  interface Turn {
    s: ShopState;
    slug: string;
    find: (id: string) => AskRecord;
  }
  async function at<T>(fn: (turn: Turn) => T, pro = false): Promise<T> {
    const slug = await deps.ownerShop();
    const tier = await deps.tier(slug);
    const boss = tier === 'pro' ? await maybeAnswer(slug) : null;
    return deps.run('orders', () => {
      if (pro && tier !== 'pro') deps.fail('plan_needed', 403);
      const s = deps.requireShop(slug);
      for (const a of s.asks ?? []) answerOf(a, boss);
      const me = cashier();
      const find = (id: string) => {
        const a = s.asks?.find((x) => x.id === id);
        return a && (!me || a.by.id === me.id) ? a : deps.fail('not_found', 404);
      };
      const answer = fn({ s, slug, find });
      deps.persist();
      return answer;
    });
  }

  const boss = async (): Promise<StaffFaceData> => {
    const me = mockActor();
    if (me.kind === 'staff') return me.person;
    const [owner] = await deps.helpers(await deps.ownerShop());
    return owner ?? deps.fail('not_allowed', 403);
  };

  async function answered(
    id: string,
    yes: boolean,
    reply: AskReply | null,
    by: StaffFaceData,
    way: 'login' | 'pin',
  ): Promise<Ask> {
    return at(({ s, find }) => {
      const a = find(id);
      const status = statusOf(a, deps.now());
      if (status !== 'waiting' && status !== 'promised') return shown(s, a);
      if (status === 'promised' && yes) deps.fail('invalid_transition', 409);
      a.state = yes ? 'yes' : 'no';
      a.answer = { by, at: iso(), way, reply: yes ? null : reply };
      const orderId = askOrder(a);
      if (status === 'promised' && orderId !== null)
        tell(
          orderOf(s, orderId),
          `${a.id}-refused`,
          customerMoneyWords.refused(formatPeso(a.input.amount)),
        );
      return shown(s, a);
    });
  }

  /**
   * Checks what is asked and ends an older question about the same thing: one at a time for each order, and for each
   * person's sale. Answers what the items of a discount cost now.
   */
  function room(s: ShopState, input: AskInput, me: StaffFaceData): AskRecord['off'] {
    // My older question of the same kind that no order holds.
    const endLoose = () => {
      for (const a of s.asks ?? [])
        if (
          askOrder(a) === null &&
          a.input.cause === input.cause &&
          a.by.id === me.id &&
          a.state === 'waiting'
        )
          a.state = 'stopped';
    };
    if (input.cause === 'cash_out') {
      endLoose();
      return undefined;
    }
    if (input.orderId === null) {
      if (input.cause !== 'discount' || !input.sale) return deps.fail('invalid_input', 422);
      const sale = deps.saleNow(s, input.sale);
      if (sale.items.length === 0 || input.amount > sale.left) deps.fail('invalid_input', 422);
      endLoose();
      return { from: sale.left, items: sale.items, member: sale.member };
    }
    const o = orderOf(s, input.orderId);
    check(s, o, input);
    const before = openAskOf(s, o, deps.now());
    if (before && before.by.id !== me.id) deps.fail('ask_waiting', 409);
    if (before?.state === 'waiting') before.state = 'stopped';
    return input.cause === 'discount' ? { from: leftOf(o), items: [], member: null } : undefined;
  }

  const adapter: OwnerAsksAdapter = {
    listAsks: () =>
      at(({ s }) =>
        (s.asks ?? [])
          .filter((a) => ['waiting', 'promised'].includes(statusOf(a, deps.now())))
          .sort(
            (a, b) =>
              Number(a.promisedAt !== null) - Number(b.promisedAt !== null) ||
              a.askedAt.localeCompare(b.askedAt),
          )
          .map((a) => shown(s, a)),
      ),
    getLimit: () =>
      at(({ s, slug }) => {
        const me = cashier();
        return GiveBackLimitSchema.parse(
          me
            ? { limit: deps.limit(slug), givenAlone: givenAlone(s, me.id) }
            : { limit: 'open', givenAlone: 0 },
        );
      }),
    listHelpers: async () => {
      const slug = await deps.ownerShop();
      const rings = await deps.rings(slug);
      return (await deps.helpers(slug)).map((h) =>
        AskHelperSchema.parse({
          ...h,
          rings: h.role === 'owner' ? rings.owner : rings.phones.includes(h.id),
        }),
      );
    },
    getAsk: ({ id }) => at(({ s, find }) => shown(s, find(id))),
    ask: (body) =>
      at(({ s }) => {
        const me = cashier() ?? deps.fail('not_allowed', 403);
        const parsed = AskInputSchema.safeParse(withoutKey(body));
        if (!parsed.success) return deps.fail('invalid_input', 422);
        const input = parsed.data;
        const off = room(s, input, me);
        const a: AskRecord = {
          id: `ask-${Date.now().toString(36)}-${++nextId}`,
          input,
          by: me,
          askedAt: iso(),
          state: 'waiting',
          answer: null,
          usedAt: null,
          promisedAt: null,
          sendTo: null,
          off,
        };
        s.asks = [...(s.asks ?? []), a];
        return shown(s, a);
      }, true),
    answer: async ({ id, yes, reply }) => answered(id, yes, reply, await boss(), 'login'),
    pinYes: async ({ id, staffId, pin }) => {
      const slug = await deps.ownerShop();
      const helper = (await deps.helpers(slug)).find((h) => h.id === staffId);
      await at(({ find }) => {
        if (statusOf(find(id), deps.now()) !== 'waiting') deps.fail('ask_ended', 409);
        if (!helper) deps.fail('staff_pin_wrong', 401);
        deps.checkPin(slug, staffId, pin);
      });
      return answered(id, true, null, helper ?? deps.fail('staff_pin_wrong', 401), 'pin');
    },
    stop: ({ id }) =>
      at(({ s, find }) => {
        const a = find(id);
        if (statusOf(a, deps.now()) === 'waiting') a.state = 'stopped';
        return shown(s, a);
      }),
    later: ({ id, sendTo }) =>
      at(({ s, find }) => {
        const a = find(id);
        const phone = normalisePhPhone(sendTo);
        if (!phone.ok) return deps.fail('invalid_input', 422);
        if (a.state !== 'waiting' || a.promisedAt !== null) return shown(s, a);
        // Change of a smaller order just stays owed on the order, and a discount is no money to send.
        if (
          a.input.cause === 'smaller_order' ||
          a.input.cause === 'discount' ||
          a.input.cause === 'cash_out'
        )
          return deps.fail('invalid_transition', 409);
        const o = orderOf(s, a.input.orderId);
        check(s, o, a.input);
        a.promisedAt = iso();
        a.sendTo = phone.e164;
        if (a.input.cause === 'cancelled') deps.cancel(s, o, a.input.reason, 'later');
        const amount = formatPeso(a.input.amount);
        tell(o, `${a.id}-later`, customerMoneyWords.promised(amount, phone.e164.slice(-4)));
        return shown(s, a);
      }),
    use: ({ id }) =>
      at(({ s, find }) => {
        const a = find(id);
        // A sale's yes is used by the order it becomes (New order), and one for cash by taking it.
        if (a.input.cause === 'cash_out' || a.input.orderId === null)
          return deps.fail('invalid_transition', 409);
        if (statusOf(a, deps.now()) !== 'yes') deps.fail('ask_ended', 409);
        const o = orderOf(s, a.input.orderId);
        check(s, o, a.input);
        a.usedAt = iso();
        const yes = a.answer ? actorFace(a.answer.by) : null;
        if (a.input.cause === 'returned') giveForItems(s, o, a.input, a.input.method, yes);
        else if (a.input.cause === 'smaller_order') deps.giveChange(o, yes);
        else if (a.input.cause === 'discount') {
          const { amount, why } = a.input;
          deps.changeDiscount(o, {
            input: { kind: 'pesos', amount, why, askId: a.id },
            yes: yes && { by: yes, from: a.off?.from ?? leftOf(o) },
          });
        } else deps.cancel(s, o, a.input.reason, { yes });
        return deps.ownerOrder(s, o);
      }, true),
    sent: async ({ id, method }) => {
      const by = await boss();
      return at(({ s, find }) => {
        const a = find(id);
        if (by.role === 'cashier') deps.fail('not_allowed', 403);
        if (
          statusOf(a, deps.now()) !== 'promised' ||
          a.input.cause === 'cash_out' ||
          a.input.orderId === null
        )
          return shown(s, a);
        const o = orderOf(s, a.input.orderId);
        const yes = actorFace(by);
        if (a.input.cause === 'returned') {
          check(s, o, a.input, a);
          giveForItems(s, o, a.input, method, yes, a);
        } else {
          const amount = paidOf(o);
          addGiveBack(o, { cause: 'cancelled', amount, at: iso(), method, yes });
          o.receipt.paymentStatus = 'refunded';
          o.receipt.refund = { amount, reason: o.receipt.cancelReason ?? '', at: iso() };
          tell(o, `${a.id}-sent`, customerMoneyWords.givenBack(formatPeso(amount), method));
        }
        a.state = 'yes';
        a.answer = { by, at: iso(), way: 'login', reply: null };
        a.usedAt = iso();
        return shown(s, a);
      });
    },
    returnItems: ({ orderId, ...body }) =>
      at(({ s, slug }) => {
        const parsed = ReturnItemsInputSchema.safeParse(withoutKey(body));
        if (!parsed.success) return deps.fail('invalid_input', 422);
        const o = orderOf(s, orderId);
        const input = { cause: 'returned' as const, orderId, ...parsed.data };
        if (!returnWays(paymentsOf(o), o.receipt).includes(input.method))
          deps.fail('invalid_input', 422);
        check(s, o, input);
        mayGo(s, slug, input.amount);
        giveForItems(s, o, input, input.method, null);
        return deps.ownerOrder(s, o);
      }, true),
  };

  return {
    adapter,
    mayGo,
    peekFrom: (s, askId) => s.asks?.find((a) => a.id === askId)?.off?.from ?? null,
    becameOrder: (s, askId, orderId) => {
      const a = s.asks?.find((x) => x.id === askId);
      if (a?.input.cause === 'discount') a.input = { ...a.input, orderId, sale: null };
    },
    takeYes: (s, { askId, amount, why }, orderId) => {
      const a = s.asks?.find((x) => x.id === askId);
      const me = mockActor();
      if (
        a?.input.cause !== 'discount' ||
        !a.answer ||
        !a.off ||
        me.kind !== 'staff' ||
        a.by.id !== me.person.id ||
        a.input.amount !== amount ||
        a.input.why !== why ||
        a.input.orderId !== orderId ||
        statusOf(a, deps.now()) !== 'yes'
      )
        return deps.fail('ask_ended', 409);
      a.usedAt = iso();
      return { by: actorFace(a.answer.by), from: a.off.from };
    },
    takeCashYes: (s, { askId, amount, why, note }) => {
      const a = s.asks?.find((x) => x.id === askId);
      const me = mockActor();
      if (
        a?.input.cause !== 'cash_out' ||
        !a.answer ||
        me.kind !== 'staff' ||
        a.by.id !== me.person.id ||
        a.input.amount !== amount ||
        a.input.why !== why ||
        a.input.note !== note ||
        statusOf(a, deps.now()) !== 'yes'
      )
        return deps.fail('ask_ended', 409);
      a.usedAt = iso();
      return actorFace(a.answer.by);
    },
  };
}

/** What an open order's items cost, the prize taken off and without the discount it has now. */
const leftOf = (o: OrderRecord): number => o.receipt.totals.subtotal - prizeOff(o);

// The question in the samples is about more than ₱200, the limit a new shop starts with.
const ASKED_OVER = 20_000;
// Pesos off the sample sale: more than a cashier may take off alone.
const SALE_OVER = 25_000;

/**
 * A few days of a shop where money already went back with a yes (T230): one order with an item that came back, one
 * customer who still waits for their money, and, with `?mock=pro-ask`, a question that waits right now.
 */
export function sampleAsks(s: ShopState, now: Date, scenario: MockScenario): void {
  if (!hasSampleTeam()) return;
  const people = SAMPLE_PEOPLE[s.shop.storefront.info.kind];
  const helper = people.find((p) => p.role === 'manager');
  const asker = people.find((p) => p.role === 'cashier');
  if (!helper || !asker) return;
  const [, second, third, ...others] = s.orders
    .filter((o) => o.receipt.status === 'completed' && o.receipt.paymentStatus === 'paid')
    .sort((a, b) => b.receipt.placedAt.localeCompare(a.receipt.placedAt));
  const about = (o: OrderRecord, why: ReturnReason, method: PaymentMethod, over = 0) => {
    const sold = soldLines(s, o);
    const picks: { lineId: string; qty: number }[] = [];
    let amount: number | null = null;
    // One item, or as many lines as it takes to be more than a cashier may give back alone.
    for (const line of sold.filter((l) => !l.isReward && l.lineTotal > 0)) {
      picks.push({ lineId: line.id, qty: over > 0 ? line.qty : 1 });
      const given = sharedOn(o);
      amount = returnAmount(sold, o.receipt.totals.discount, new Map(), picks, given);
      if (amount !== null && amount > over) break;
    }
    if (amount === null || amount <= over) return null;
    return { cause: 'returned' as const, orderId: o.id, picks, amount, why, method };
  };
  const doneAt = (o: OrderRecord) => o.receipt.events.at(-1)?.at ?? o.receipt.placedAt;
  const record = (input: AskInput, askedAt: string): AskRecord => ({
    id: `ask-sample-${askOrder({ input }) ?? input.cause}`,
    input,
    by: asker,
    askedAt,
    state: 'waiting',
    answer: null,
    usedAt: null,
    promisedAt: null,
    sendTo: null,
  });
  s.asks = [];
  const came = second && about(second, 'wrong', 'cash');
  if (second && came) {
    const at = addMinutes(doneAt(second), 3);
    const yes = actorFace(helper);
    second.payments = [
      ...paymentsOf(second),
      {
        id: `${second.id}-back-sample`,
        kind: 'give_back',
        cause: 'returned',
        method: came.method,
        amount: came.amount,
        at,
        by: actorFace(asker),
        photo: false,
        yes,
        back: { why: came.why, items: itemsOf(s, second, came.picks) },
      },
    ];
    second.returns = [{ id: `return-${second.id}-1`, picks: came.picks, why: came.why }];
    second.receipt.returnedAmount = came.amount;
    s.asks.push({
      ...record(came, addMinutes(at, -1)),
      state: 'yes',
      answer: { by: helper, at, way: 'login', reply: null },
      usedAt: at,
    });
  }
  const owed = third && about(third, 'bad', 'cash');
  if (third && owed)
    s.asks.push({
      ...record(owed, addMinutes(doneAt(third), 4)),
      promisedAt: addMinutes(doneAt(third), 7),
      sendTo: '+639175550142',
    });
  if (scenario.ask !== 'waiting') return;
  const first = others[0];
  const live =
    others.map((o) => about(o, 'wrong', 'cash', ASKED_OVER)).find((ask) => ask !== null) ??
    (first && about(first, 'wrong', 'cash'));
  if (live) s.asks.push(record(live, addMinutes(now, -0.2)));
  // And pesos off a sale at the counter that is not an order yet (T231).
  const big = others.find(
    (o) => o.receipt.lines.length > 1 && o.receipt.totals.subtotal >= 2 * SALE_OVER,
  );
  if (!big) return;
  const { lines, totals } = big.receipt;
  s.asks.push({
    ...record(
      {
        cause: 'discount',
        amount: SALE_OVER,
        why: 'many',
        orderId: null,
        sale: {
          type: 'walk_in',
          scheduledAt: null,
          lines: lines.map(({ itemId, variantId, optionIds, note, qty }) => ({
            itemId,
            variantId,
            optionIds,
            note,
            qty,
          })),
          customer: { kind: 'guest', name: '', phone: null },
          delivery: null,
          deliveryFee: null,
          paymentMethod: 'cash',
          paymentAccountId: null,
          note: null,
          useReward: false,
          override: false,
        },
      },
      addMinutes(now, -0.1),
    ),
    id: 'ask-sample-sale',
    off: {
      from: totals.subtotal,
      items: lines.map((l) => ({
        name: l.name,
        variantLabel: l.variantLabel,
        qty: l.qty,
        photo: s.shop.catalog.items.find((i) => i.id === l.itemId)?.photos[0] ?? null,
      })),
      member: null,
    },
  });
}
