// The mock back end. Same names, inputs, outputs, error codes and rules as the API will have (docs/api.md), so
// switching an area to the API later changes no screen. Customer-created data persists on the phone (N29).
import { z } from 'zod';
import {
  canAdvance,
  canCancel,
  parseFindInput,
  canRecall,
  canReschedule,
  CustomerAddressSchema,
  CustomerSessionSchema,
  dayLoads,
  dueTimes,
  deliveryInfoChange,
  editedDueTimes,
  earnsStamp,
  errorWords,
  formatClock,
  formatManila,
  formatPeso,
  intervalsForDate,
  isFinal,
  isTransfer,
  LatLngSchema,
  LedgerEntrySchema,
  ClaimCancelReasonEnum,
  AdjustStampsInputSchema,
  canUndo,
  changesLeftToday,
  CounterChangeSchema,
  FoundMemberSchema,
  ListCustomersInputSchema,
  memberCodeMatches,
  normaliseMemberCode,
  recentCounterStamp,
  StampCardImpactSchema,
  StampCardSettingsSchema,
  StampCardStatusEnum,
  stampImpact,
  UNDO_SECONDS,
  manilaDate,
  MemberAccountSchema,
  MemberChangeByEnum,
  MemberChangeEnum,
  soldOutTodayUntil,
  normalisePhPhone,
  phoneSearchText,
  openState,
  pauseLog,
  OrderPayloadSchema,
  OrderRatingSchema,
  OrderReceiptSchema,
  OrderRowSchema,
  OwnerOrderSchema,
  BoardOrderSchema,
  BookingRulesSchema,
  OpenStateSchema,
  ownerScheduleDays,
  scheduleDays,
  bookingProblem,
  parseMapsLink,
  PaymentSchema,
  periodStart,
  ProofSchema,
  PublicShopSchema,
  customerCounts,
  withoutCounts,
  discountOff,
  OwnerQuoteSchema,
  QuoteSchema,
  type OwnerQuote,
  RewardClaimSchema,
  SendCodeResultSchema,
  SHOP_PACKS,
  TEST_SHOP_PACKS,
  words,
  membersWords,
  memberQrUrl,
  applyTemplateToItem,
  buildVersions,
  defaultVariantTemplates,
  isInSync,
  unlinkChoice,
  VARIANT_LIMITS,
  CategoryDraftSchema,
  CategorySchema,
  ItemDraftSchema,
  OptionGroupDraftSchema,
  OwnerItemSchema,
  OwnerOptionGroupSchema,
  OwnerVariantTemplateSchema,
  RemoveVariantTemplateResultSchema,
  SaveVariantTemplateInputSchema,
  SaveVariantTemplateResultSchema,
  SortOrderInputSchema,
  BulkItemsInputSchema,
  UploadKindEnum,
  UploadResultSchema,
  ConfirmUploadResultSchema,
  type ErrorCode,
  type MemberAccount,
  type OrderPayload,
  type OrderStatus,
  type OwnerVariantTemplate,
  type PublicShop,
  type QuoteProblem,
  type SaveVariantTemplateResult,
  type ShopPack,
  type VariantTemplate,
  PROOFS_PER_ORDER,
  hasReference,
  ChatSummarySchema,
  OwnerAvatarSchema,
  chatKey,
  chatLock,
  lastLine,
  orderProofs,
  unseenCount,
  waitingSince,
  STARTER_PRICE_MONTHLY,
  SETUP_MIN_ITEMS,
  DEMO_SHOP_SLUGS,
  ShowcaseSchema,
  type Showcase,
  type ShowcaseStory,
  balanceOf,
  CreateOwnerOrderInputSchema,
  editBlock,
  EditOrderInputSchema,
  lineIdentity,
  orderChangeWords,
  OrderSourceEnum,
  OwnerOrderPayloadSchema,
  paidStatusFor,
  afterPayment,
  amountDueNow,
  awaitsTransfer,
  keptDownpayment,
  keptTicks,
  type OwnerOrderPayload,
  type Quote,
  methodsFor,
  quote,
  type Actor,
  goalOf,
  unitOf,
  PointsDraftSchema,
  pointsBack,
  prizeFor,
  freePrice,
  NO_PHONE_YET,
  ownerVoucher,
  AiReadingSchema,
  sampleReading,
} from '@smartapp/core';
import { ApiRequestError } from '../api-client';
import { currentMockOwner, mockOwnerAuth } from './owner-auth';
import type { DataAdapters } from '../adapters/types';
import {
  DEMO_CUSTOMER,
  demoAddresses,
  generateOrders,
  isDemoReceiptToken,
  orderableLines,
} from './activity';
import { createMemberPinsMock } from './member-pins';
import { generateCommunity } from './members';
import { backToStamps, earnsOn, prizeSizes, samplePoints, savePoints, worth } from './points';
import {
  claimIdOf,
  counterEntries,
  customerRow,
  entryIdOf,
  listPage,
  memberDetail,
  ownerClaim,
  overview,
  peopleOf,
  type Person,
  stampOrders,
} from './members-view';
import { mulberry32, token as makeToken, type Rng } from './rng';
import { getDeviceStorage } from '../device-storage';
import { createEditorMock } from './editor';
import { createHomeMock } from './home';
import { addGiveBack, addPayment, paymentsOf } from './order-payments';
import {
  backOf,
  createAsksMock,
  openAskOf,
  promisesOf,
  sampleAsks,
  soldLines,
  type GoesBack,
  type SaleNow,
} from './asks';
import {
  askVoucher,
  createVouchersMock,
  putVoucher,
  readyVouchers,
  hasVoucher,
  sampleVouchers,
  showVoucher,
  voucherGifts,
} from './vouchers';
import { createDrawersMock, sampleDrawers } from './drawers';
import { createStockMock, sampleStock, syncStock } from './stock';
import { keepDeleted, listDeleted, putBackDeleted } from './deleted-sets';
import { createSalesMock } from './sales';
import {
  createTeamMock,
  linesOf,
  logOrderChange,
  logPause,
  logTeam,
  sampleLog,
  watchMenu,
} from './team';
import { createBoardMock } from './board';
import {
  createDiscountsMock,
  labelDiscount,
  putOn,
  resizeGiven,
  sampleDiscounts,
  shownGiven,
  sumOf,
  yesOfDiscount,
} from './discounts';
import { createTeamPeopleMock, OWNER_STAFF_ID } from './team-people';
import { mockActorAt, mockTeamBrowser } from './team-browser';
import { readSampleTeamFrom } from './team-sample';
import type { StaffDoorClient } from '../staff-door';
import { createNewsMock } from './news';
import { createMockOwnerOffline } from './owner-offline';
import { createSettingsMock } from './settings';
import type { PlatformMock } from './platform';
import { defaultPlatformSetup } from './platform-setup';
import { mockOwnerSlug, mockSupportSession, setMockSupportSession } from './session';
import { registerTrickleHandler } from './scenario';
import { getMockScenario, type DemoCustomerState, type MockScenario } from './scenario-state';
import {
  addMinutes,
  buildOrder,
  givenOn,
  paidOf,
  prizeOff,
  savePaid,
  memberBalance,
  memberEmail,
  memberFace,
  memberId,
  nextOrderNo,
  receiptLines,
  type MemberRecord,
  type MockState,
  type OrderRecord,
  type ShopState,
  type StoredClaim,
  type StoredLedgerEntry,
} from './state';

// Bundlers replace process.env.NODE_ENV at build time (Next and Vite), so dev-only code drops out of production.
declare const process: {
  env: { NODE_ENV?: string | undefined; SMARTAPP_PREVIEW?: string | undefined };
};

export const MOCK_CODE = '123456';
const RESEND_SECONDS = 60;
const SENDS_PER_HOUR = 5;
const CODE_MINUTES = 10;
const PAY_MINUTES = 30;
const MAX_PROOFS = PROOFS_PER_ORDER;
// How long the demo shop takes to open a new payment photo (T87).
const DEMO_SEEN_MS = 10_000;
const UNPAID_LIMIT = 3;
// Rows an any-day order search returns, newest first (T126; the API's limit too).
const ANY_DAY_ROWS = 200;

export interface MockPersistence {
  load(): unknown;
  save(data: unknown): void;
}

export interface MockStoreOptions {
  seed?: number;
  // Fixed time for tests; otherwise the clock (or the ?now= scenario).
  now?: string | Date | (() => Date);
  // Overrides the scenario's latency (tests use 'none').
  latency?: MockScenario['latency'];
  persistence?: MockPersistence | null;
  // Reads the dev scenario switch; tests pass their own.
  scenario?: () => MockScenario;
  production?: boolean;
}

function fail(code: ErrorCode, status = 400, fieldErrors?: Record<string, string[]>): never {
  throw new ApiRequestError({
    status,
    code,
    message: errorWords(code),
    ...(fieldErrors ? { fieldErrors } : {}),
  });
}

const clone = <T>(value: T): T => structuredClone(value);

// Phones saved before decision T57 used "redeemed" for a used reward and "reversed" for stamps given back.
const StoredLedgerSchema = z.preprocess(
  (raw) => {
    if (typeof raw !== 'object' || raw === null || !('kind' in raw)) return raw;
    const delta = 'delta' in raw && typeof raw.delta === 'number' ? raw.delta : 0;
    if (raw.kind === 'redeemed') return { ...raw, kind: 'used' };
    if (raw.kind === 'reversed' && delta > 0) return { ...raw, kind: 'returned' };
    return raw;
  },
  LedgerEntrySchema.extend({
    id: z.string().optional(),
    note: z.string().nullable().optional(),
    byOwner: z.boolean().optional(),
    undone: z.boolean().optional(),
    clientKey: z.string().optional(),
  }),
);

const StoredClaimSchema = RewardClaimSchema.extend({
  id: z.string().optional(),
  givenAt: z.string().nullable().optional(),
  cancelledAt: z.string().nullable().optional(),
  cancelReason: ClaimCancelReasonEnum.nullable().optional(),
});

const PersistedSchema = z.object({
  session: CustomerSessionSchema.nullable(),
  codes: z.record(z.string(), z.object({ issuedAt: z.string(), sends: z.array(z.string()) })),
  orders: z.array(
    z.object({
      id: z.string(),
      slug: z.string(),
      clientKey: z.string().nullable(),
      businessDate: z.string(),
      receipt: OrderReceiptSchema,
      customerPhone: z.string(),
      customerEmail: z.string().nullable(),
      proofs: z.array(ProofSchema),
      isFirstOrder: z.boolean(),
      memberEmail: z.string().nullable(),
      redeemed: z.number(),
      stamp: z.enum(['none', 'pending', 'earned', 'reversed']),
      byCustomer: z.boolean(),
      // Older saved orders have no seen time or owner note.
      seenAt: z.string().nullable().default(null),
      ownerNote: z.string().nullable().default(null),
      // T111: kept when the owner changed a customer's order on this device.
      source: OrderSourceEnum.optional(),
      paidAmount: z.number().optional(),
      version: z.number().optional(),
      editedAt: z.string().nullable().optional(),
    }),
  ),
  members: z.array(
    z.object({
      slug: z.string(),
      email: z.string(),
      name: z.string(),
      phone: z.string(),
      memberCode: z.string(),
      joinedAt: z.string(),
      ledger: z.array(StoredLedgerSchema),
      addresses: z.array(CustomerAddressSchema),
      claims: z.array(StoredClaimSchema),
      byCustomer: z.boolean(),
      note: z.string().nullable().default(null),
      avatar: OwnerAvatarSchema.nullable().default(null),
      addedByShop: z.boolean().optional(),
      contactEmail: z.string().nullable().optional(),
      pin: z
        .object({
          kind: z.enum(['starter', 'own']),
          value: z.string(),
          until: z.string().nullable(),
          tries: z.object({
            fails: z.number(),
            lockedUntil: z.string().nullable(),
            dayFails: z.number(),
            failsOn: z.string().nullable(),
            offAt: z.string().nullable(),
          }),
        })
        .optional(),
      changes: z
        .array(z.object({ what: MemberChangeEnum, by: MemberChangeByEnum, at: z.string() }))
        .optional(),
    }),
  ),
  rewardsLeft: z.record(z.string(), z.number()),
});
type Persisted = z.infer<typeof PersistedSchema>;

function packFor(slug: string, production: boolean): ShopPack | null {
  const demo = Object.entries(SHOP_PACKS).find(([s]) => s === slug)?.[1];
  if (demo) return demo;
  // The NODE_ENV check is replaced at build time, so production bundles drop the test packs (N28).
  if (production || process.env.NODE_ENV === 'production') return null;
  return Object.entries(TEST_SHOP_PACKS).find(([s]) => s === slug)?.[1] ?? null;
}

function normaliseReference(ref: string): string {
  return ref.replace(/[\s-]/g, '').toUpperCase();
}

export type MockStore = DataAdapters & {
  staffDoor: StaffDoorClient;
  reset(): void;
  now(): Date;
  /** For tests and the dev panel: the raw state of one shop. */
  inspect(slug: string): ShopState | null;
};

async function resolveOwnerShopSlug(): Promise<string> {
  const picked = mockOwnerSlug();
  if (picked) return picked;
  return currentMockOwner()?.demoShop ?? mockTeamBrowser()?.slug ?? 'kanto-smash';
}

export function createMockStore(options: MockStoreOptions = {}): MockStore {
  const seed = options.seed ?? 20261025;
  // A live build: no demo codes on screen, no ?as= customer states. Preview builds keep them (T100).
  const production =
    options.production ??
    (process.env.NODE_ENV === 'production' && process.env.SMARTAPP_PREVIEW !== '1');
  const scenario = options.scenario ?? getMockScenario;
  const persistence = options.persistence ?? null;
  let rng: Rng = mulberry32(seed);

  const now = (): Date => {
    const fixed = scenario().now;
    if (fixed) return new Date(fixed);
    if (typeof options.now === 'function') return options.now();
    if (options.now) return new Date(options.now);
    return new Date();
  };

  let state: MockState = { shops: new Map(), session: null, codes: {} };
  // Which ?as= state each shop was last put in.
  let appliedAs = new Map<string, DemoCustomerState>();

  function freshShop(slug: string): ShopState | null {
    const pack = packFor(slug, production);
    if (!pack) return null;
    const { variantTemplates, ...catalog } = pack.catalog;
    const shop: PublicShop = clone({ storefront: pack.storefront, catalog });
    // "Sold out today" comes back on by itself at the first opening after today (audit F-35).
    const reopen = soldOutTodayUntil(shop.storefront, now());
    for (const item of shop.catalog.items) {
      for (const v of item.variants) {
        if (v.availability === 'sold_out_today' && v.soldOutUntil === null) v.soldOutUntil = reopen;
      }
    }
    const shopRng = mulberry32(seed + slug.length * 7919 + slug.charCodeAt(0));
    const orders = generateOrders(shop, now(), shopRng);
    const community = generateCommunity(
      shop,
      orders,
      now(),
      mulberry32(seed + slug.length * 104729 + slug.charCodeAt(1)),
    );
    // A claimed prize holds its piece (D8).
    const reward = shop.storefront.stampCard.reward;
    if (reward.quantityTotal !== null && reward.quantityLeft !== null)
      reward.quantityLeft = Math.min(
        reward.quantityLeft,
        Math.max(0, reward.quantityTotal - community.piecesHeld),
      );
    return {
      shop,
      orders,
      members: community.members,
      archive: community.archive,
      variantTemplates: clone(variantTemplates),
    };
  }

  registerTrickleHandler(() => {
    const slug = mockOwnerSlug() ?? 'kanto-smash';
    const s = state.shops.get(slug);
    if (!s || s.shop.catalog.items.length === 0) return;
    const t = now();
    const iso = t.toISOString();
    const bDate = manilaDate(iso);
    const orderNo = nextOrderNo(s, bDate);
    const customer = {
      name: 'Trickle Customer',
      phone: `+63917000${String(3000 + s.orders.length).padStart(4, '0')}`,
      email: 'trickle@example.com',
    };
    const lines = orderableLines(s.shop, t, rng, 2);
    if (lines.length === 0) return;
    const order = buildOrder(s.shop, {
      id: `${slug}-o-trickle-${Date.now()}`,
      slug,
      token: makeToken(rng),
      orderNo,
      placedAt: iso,
      type: s.shop.storefront.orderTypes[0] ?? 'pickup',
      status: 'placed',
      paymentStatus: 'paid',
      paymentMethod: s.shop.storefront.payments[0]?.method ?? 'cash',
      lines,
      customer,
      isFirstOrder: false,
    });
    s.orders.push(order);
  });

  function loadPersisted(): Persisted | null {
    if (!persistence) return null;
    const parsed = PersistedSchema.safeParse(persistence.load());
    return parsed.success ? parsed.data : null;
  }

  function persist(): void {
    if (!persistence) return;
    const data: Persisted = {
      session: state.session,
      codes: state.codes,
      orders: [...state.shops.values()].flatMap((s) => s.orders.filter((o) => o.byCustomer)),
      members: [...state.shops.values()].flatMap((s) =>
        s.members
          .filter((m) => m.byCustomer)
          .map((m) => ({ ...m, note: m.note ?? null, avatar: m.avatar ?? null })),
      ),
      rewardsLeft: Object.fromEntries(
        [...state.shops.entries()].flatMap(([slug, s]) =>
          s.shop.storefront.stampCard.reward.quantityLeft === null
            ? []
            : [[slug, s.shop.storefront.stampCard.reward.quantityLeft]],
        ),
      ),
    };
    persistence.save(data);
  }

  let saved = loadPersisted();
  if (saved) {
    state.session = saved.session;
    state.codes = saved.codes;
  }

  function shopState(slug: string): ShopState | null {
    const existing = state.shops.get(slug);
    if (existing) {
      syncStock(existing);
      return existing;
    }
    const fresh = freshShop(slug);
    if (!fresh) return null;
    // The look this owner published in the Editor on this device (mock only, T72).
    if (persistence) editorMock.applyPublished(slug, fresh.shop);
    if (saved) {
      fresh.orders.push(...saved.orders.filter((o) => o.slug === slug));
      for (const m of saved.members.filter((x) => x.slug === slug)) {
        fresh.members = fresh.members.filter((x) => x.email !== m.email);
        fresh.members.push(m);
      }
      const left = saved.rewardsLeft[slug];
      if (left !== undefined) fresh.shop.storefront.stampCard.reward.quantityLeft = left;
    }
    sampleLog(fresh, now());
    sampleAsks(fresh, now(), scenario());
    sampleDiscounts(fresh);
    sampleVouchers(fresh, now());
    sampleDrawers(fresh, now());
    sampleStock(fresh, now());
    syncStock(fresh);
    state.shops.set(slug, fresh);
    return fresh;
  }

  // What was added in this visit: with the Empty switch on, a new shop still shows what its owner just made.
  const made = new Set<string>();
  const shownIn = (id: string) => !scenario().empty || made.has(id);

  function requireShop(slug: string): ShopState {
    const s = shopState(slug);
    if (!s) fail('shop_not_found', 404);
    expireUnpaid(s);
    applyDemoCustomer(slug, s);
    return s;
  }

  // Unpaid transfer orders past their deadline expire (the server runs this every minute).
  function expireUnpaid(s: ShopState): void {
    const t = now().getTime();
    for (const order of s.orders) {
      const r = order.receipt;
      if (r.status !== 'placed' || r.paymentStatus !== 'unpaid' || !isTransfer(r.paymentMethod))
        continue;
      if (!r.expiresAt || new Date(r.expiresAt).getTime() > t) continue;
      r.status = 'expired';
      r.events.push({ status: 'expired', at: r.expiresAt });
      r.messages.push({
        id: `${order.id}-expired`,
        kind: 'status',
        at: r.expiresAt,
        status: 'expired',
        proof: null,
        text: words.shop.thread.expired,
        from: 'system',
        via: 'app',
        seenAt: null,
      });
      giveBackRedeemed(s, order, r.expiresAt);
    }
  }

  function memberOf(s: ShopState, email: string | null | undefined): MemberRecord | null {
    if (!email) return null;
    return s.members.find((m) => m.email === email || memberEmail(m) === email) ?? null;
  }

  function giveBackRedeemed(s: ShopState, order: OrderRecord, at: string): void {
    const member = memberOf(s, order.memberEmail);
    if (member && order.redeemed > 0) {
      member.ledger.push({
        kind: 'returned',
        delta: order.redeemed,
        reasonCategory: null,
        orderNo: order.receipt.orderNo,
        at,
      });
      order.redeemed = 0;
    }
    if (order.stamp === 'pending') order.stamp = 'none';
  }

  // ?as= puts the demo customer (Juan dela Cruz) in a known state for this shop.
  function applyDemoCustomer(slug: string, s: ShopState): void {
    const as = scenario().as;
    if (!as || production) return;
    if (appliedAs.get(slug) === as) return;
    appliedAs.set(slug, as);
    s.members = s.members.filter((m) => m.email !== DEMO_CUSTOMER.email);
    for (const order of s.orders)
      if (order.memberEmail === DEMO_CUSTOMER.email) order.memberEmail = null;
    if (as === 'guest') {
      state.session = null;
      return;
    }
    const t = now().toISOString();
    state.session = { email: DEMO_CUSTOMER.email, verifiedAt: t };
    if (as === 'member-points') savePoints(s, samplePoints(s), t, fail);
    const card = s.shop.storefront.stampCard;
    const needed = card.rule.stampsNeeded;
    const balance = {
      member: 3,
      'member-ready': needed,
      'member-pending': needed - 1,
      'member-capped': 4,
      'member-points': 4,
    }[as];
    const ledger: MemberAccount['history'] = [
      {
        kind: 'welcome',
        ...worth(card, 1),
        reasonCategory: null,
        orderNo: null,
        at: addMinutes(t, -30 * 1440),
      },
    ];
    for (let i = 1; i < balance; i += 1) {
      const at =
        as === 'member-capped' && i === balance - 1
          ? addMinutes(t, -60)
          : addMinutes(t, -(30 - i * 2) * 1440);
      ledger.push({
        kind: 'earned',
        ...worth(card, 1),
        reasonCategory: null,
        orderNo: 100 + i,
        at,
      });
    }
    s.members.push({
      slug,
      email: DEMO_CUSTOMER.email,
      name: DEMO_CUSTOMER.name,
      phone: DEMO_CUSTOMER.phone,
      memberCode: `${slug.slice(0, 2).toUpperCase()}-1234`,
      joinedAt: addMinutes(t, -30 * 1440),
      ledger,
      addresses: demoAddresses(s.shop),
      claims: [],
      byCustomer: false,
    });
    // Every demo receipt is Juan's, so My orders reaches each receipt and chat state (decision R34).
    for (const order of s.orders)
      if (isDemoReceiptToken(order.receipt.token)) order.memberEmail = DEMO_CUSTOMER.email;
    if (as === 'member-pending') {
      const open = s.orders.find((o) => o.receipt.token === 'demo-preparing');
      if (open) {
        open.memberEmail = DEMO_CUSTOMER.email;
        open.stamp = 'pending';
      }
    }
  }

  function accountFor(s: ShopState, member: MemberRecord): MemberAccount {
    const card = s.shop.storefront.stampCard;
    const pendingOrders = stampOrders(s, member, now());
    const balance = memberBalance(member);
    // An undone counter change and its undo line cancel out, so the member sees neither (T58).
    const history = [
      ...member.ledger
        .filter((e) => !(e.undone ?? false) && e.kind !== 'undone')
        .map((e) => LedgerEntrySchema.parse(e)),
      ...pendingOrders.map((o) => ({
        kind: 'pending' as const,
        delta: earnsOn(card, o),
        unit: unitOf(card),
        reasonCategory: null,
        orderNo: o.receipt.orderNo,
        at: o.receipt.placedAt,
      })),
    ].sort((a, b) => b.at.localeCompare(a.at));
    return MemberAccountSchema.parse({
      name: member.name,
      phone: member.phone,
      email: memberEmail(member),
      balance,
      pendingStamps: pendingOrders.reduce((sum, o) => sum + earnsOn(card, o), 0),
      rewardReady: card.status !== 'off' && balance >= goalOf(card),
      memberCode: member.memberCode,
      joinedAt: member.joinedAt,
      history,
      claims: [...member.claims]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((c) => RewardClaimSchema.parse(c)),
      addresses: member.addresses,
      avatar: member.avatar ?? null,
      welcomeWaiting: welcomeWaiting(s, member),
    });
  }

  // T141: an On card with a welcome stamp, and this member has never had one.
  function welcomeWaiting(s: ShopState, member: MemberRecord): boolean {
    const card = s.shop.storefront.stampCard;
    return (
      card.status === 'on' &&
      card.rule.welcomeStamps > 0 &&
      !member.ledger.some((e) => e.kind === 'welcome')
    );
  }

  function currentMember(s: ShopState): MemberRecord | null {
    return memberOf(s, state.session?.email);
  }

  // The founder's Setup (T92): price, trial days, the 6-month bonus and where owners pay.
  let platformSetup = defaultPlatformSetup(STARTER_PRICE_MONTHLY);
  const liveSupport = () => {
    const session = mockSupportSession();
    return session !== null && new Date(session.endsAt).getTime() > now().getTime()
      ? session
      : null;
  };
  const helping = () => liveSupport() !== null;

  // Owner Settings, storage and plan (T64 to T68); shop facts stay in the shop's storefront.
  const settingsMock = createSettingsMock({
    setup: () => platformSetup,
    helping,
    run: (area, fn) => run(area, fn),
    requireShop: (slug) => requireShop(slug),
    ownerShop: () => resolveOwnerShopSlug(),
    ownerClaims: async () => {
      const claims = currentMockOwner();
      // The founder's own account is never a shop owner's profile (T88).
      return claims?.isAdmin ? null : claims;
    },
    now: () => now(),
    scenario: () => scenario(),
    fail,
    seed,
    production,
  });

  // Owner Home (T69 to T71): worked out on each read from orders, members' past orders and the menu.
  const homeMock = createHomeMock({
    run: (area, fn) => run(area, fn),
    ownerShop: () => resolveOwnerShopSlug(),
    homeShop: (slug) => membersShop(slug),
    publicShop: (s) => publicShop(s),
    membersOverview: (s) => overview(s, peopleOf(s), now()),
    now: () => now(),
    scenario: () => scenario(),
    seed,
    boardOrder: (s, o) => toBoardOrder(s, o),
    alertDevices: (slug) => settingsMock.alertDevices(slug),
  });

  // Team (T226): Activity, from the same orders, members and menu.
  const teamMock = createTeamMock({
    run: (area, fn) => run(area, fn),
    ownerShop: () => resolveOwnerShopSlug(),
    requireShop: (slug) => requireShop(slug),
    tier: (slug) => settingsMock.tierNow(slug),
    people: (slug) => peopleMock.people(slug),
    now: () => now(),
    empty: () => scenario().empty,
    fail,
  });

  // People, devices and the staff login (T227).
  readSampleTeamFrom(scenario);
  const peopleMock = createTeamPeopleMock({
    run: (area, fn) => run(area, fn),
    ownerShop: () => resolveOwnerShopSlug(),
    tier: (slug) => settingsMock.tierNow(slug),
    shopOf: (slug, plan) => {
      const { storefront } = requireShop(slug).shop;
      return {
        id: `mock-${slug}`,
        slug,
        name: storefront.info.name,
        kind: storefront.info.kind,
        stage: 'live',
        isDemo: true,
        plan,
      };
    },
    owner: (slug) => settingsMock.ownerNow(slug),
    newOrders: (slug) =>
      requireShop(slug).orders.filter(
        (o) => o.receipt.status === 'placed' && o.seenAt === null && o.source !== 'owner',
      ).length,
    logOutOwner: () => void mockOwnerAuth.signOut(),
    log: (slug, entry) => logTeam(requireShop(slug), entry, now().toISOString()),
    now: () => now(),
    fail,
  });

  // A yes for big money, and items that come back (T230).
  const asksMock = createAsksMock({
    run: (area, fn) => run(area, fn),
    ownerShop: () => resolveOwnerShopSlug(),
    requireShop: (slug) => requireShop(slug),
    tier: (slug) => settingsMock.tierNow(slug),
    helpers: (slug) => peopleMock.helpers(slug),
    rings: async (slug) => ({
      owner: (await settingsMock.alertDevices(slug)) > 0,
      phones: await settingsMock.phoneAlerts(slug),
    }),
    limit: (slug) => peopleMock.limit(slug),
    checkPin: (slug, staffId, pin) => peopleMock.checkPin(slug, staffId, pin),
    boardOrder: (s, o) => toBoardOrder(s, o),
    ownerOrder: (s, o) => ownerOrder(s, o),
    cancel: cancelNow,
    giveChange,
    takeStampBack,
    saleNow,
    changeDiscount: (o, next) => discountsMock.change(o, next),
    persist: () => persist(),
    now: () => now(),
    scenario: () => scenario(),
    fail,
  });

  // Discounts from the counter (T231).
  const discountsMock = createDiscountsMock({
    takeYes: asksMock.takeYes,
    peekFrom: asksMock.peekFrom,
    mayGo: asksMock.mayGo,
    helping,
    now: () => now(),
    fail,
    ownerOrder: (s, o) => ownerOrder(s, o),
  });

  // The cash drawer (T232).
  const visitFrom = now().toISOString();
  const drawersMock = createDrawersMock({
    run: (area, fn) => run(area, fn),
    ownerShop: () => resolveOwnerShopSlug(),
    requireShop: (slug) => requireShop(slug),
    tier: (slug) => settingsMock.tierNow(slug),
    lines: (s) => linesOf(s, visitFrom, now().toISOString()),
    mayGo: asksMock.mayGo,
    takeYes: asksMock.takeCashYes,
    empty: () => scenario().empty,
    now: () => now(),
    fail,
  });

  // Vouchers (T241).
  const vouchersMock = createVouchersMock({
    run: (area, fn) => run(area, fn),
    ownerShop: () => resolveOwnerShopSlug(),
    requireShop: (slug) => requireShop(slug),
    tier: (slug) => settingsMock.tierNow(slug),
    now: () => now(),
    fail,
  });

  // Stock counts (T235).
  const stockMock = createStockMock({
    run: (area, fn) => run(area, fn),
    ownerShop: () => resolveOwnerShopSlug(),
    requireShop: (slug) => requireShop(slug),
    tier: (slug) => settingsMock.tierNow(slug),
    now: () => now(),
    fail,
  });

  // The Sales page (T233).
  const salesMock = createSalesMock({
    run: (area, fn) => run(area, fn),
    ownerShop: () => resolveOwnerShopSlug(),
    shop: (slug) => membersShop(slug),
    publicShop: (s) => publicShop(s),
    tier: (slug) => settingsMock.tierNow(slug),
    owner: (slug) => settingsMock.ownerNow(slug),
    ownerId: OWNER_STAFF_ID,
    people: (slug) => peopleMock.people(slug),
    lines: (s) => linesOf(s, visitFrom, now().toISOString()),
    opened: visitFrom,
    noOrders: () => scenario().empty || scenario().ordersMode === 'empty',
    empty: () => scenario().empty,
    now: () => now(),
    seed,
    fail,
  });

  // The kitchen and packing screen (T228).
  const boardMock = createBoardMock({
    run: (area, fn) => run(area, fn),
    runMenu,
    ownerShop: () => resolveOwnerShopSlug(),
    requireShop: (slug) => requireShop(slug),
    tier: (slug) => settingsMock.tierNow(slug),
    boardOrder: (s, o) => toBoardOrder(s, o),
    advance: stepTo,
    recall: stepBack,
    persist: () => persist(),
    empty: () => scenario().empty || scenario().ordersMode === 'empty',
    now: () => now(),
    fail,
  });

  // Push News (T106): sample news per shop, a send that goes out over a few seconds, the phone's news choice.
  const newsMock = createNewsMock({
    run: (area, fn) => run(area, fn),
    requireShop: (slug) => requireShop(slug),
    ownerShop: () => resolveOwnerShopSlug(),
    membersOverview: (s) => overview(s, peopleOf(s), now()),
    now: () => now(),
    empty: () => scenario().empty,
    helping,
    fail,
  });

  // Owner Editor (T72 to T75): the draft and the published look are kept on the device per shop.
  const editorMock = createEditorMock({
    run: (area, fn) => run(area, fn),
    requireShop: (slug) => requireShop(slug),
    ownerShop: () => resolveOwnerShopSlug(),
    now: () => now(),
    fail,
    storage: () => getDeviceStorage().editorDraft,
    rng: () => rng,
  });

  // Super Admin, sign-up and going live (T88 to T92): loaded on first use, never in the storefront's first JS.
  function shopFacts(slug: string) {
    const s = requireShop(slug);
    const sf = s.shop.storefront;
    const t = now().getTime();
    const placed = s.orders.map((o) => new Date(o.receipt.placedAt).getTime());
    const last = placed.length > 0 ? Math.max(...placed.filter((x) => x <= t), 0) : 0;
    return {
      steps: [
        {
          step: 'items' as const,
          done: s.shop.catalog.items.filter((i) => i.status === 'active').length >= SETUP_MIN_ITEMS,
        },
        { step: 'look' as const, done: sf.info.logo !== null && sf.look.brandColor.length > 0 },
        { step: 'hours' as const, done: sf.hours.length > 0 },
        { step: 'payments' as const, done: sf.payments.length > 0 },
      ],
      orders7d: placed.filter((x) => x <= t && x > t - 7 * 86_400_000).length,
      members: s.members.length,
      lastActiveAt: last > 0 ? new Date(last).toISOString() : null,
    };
  }

  let platformMock: Promise<PlatformMock> | null = null;
  const loadPlatform = () =>
    (platformMock ??= import('./platform').then((m) =>
      m.createPlatformMock({
        run: (area, fn) => run(area, fn),
        fail,
        now: () => now(),
        seed,
        scenario: () => scenario(),
        setup: platformSetup,
        ownerShop: () => resolveOwnerShopSlug(),
        ownerClaims: async () => currentMockOwner(),
        book: (slug) => settingsMock.book(slug),
        billingLine: settingsMock.billingLine,
        storageUsed: (slug) => settingsMock.storageUsed(slug),
        shopFacts,
        ownerFacts: (slug) => settingsMock.ownerFacts(slug),
        support: {
          get: liveSupport,
          set: setMockSupportSession,
        },
      }),
    ));

  const onboarding: DataAdapters['onboarding'] = {
    getPlanOffer: async () => (await loadPlatform()).onboarding.getPlanOffer(),
    saveSignupLead: async (input) => (await loadPlatform()).onboarding.saveSignupLead(input),
    registerShop: async (input) => (await loadPlatform()).onboarding.registerShop(input),
    getMyShop: async () => (await loadPlatform()).onboarding.getMyShop(),
    trackEvent: async (input) => (await loadPlatform()).onboarding.trackEvent(input),
    getOnboarding: async () => (await loadPlatform()).onboarding.getOnboarding(),
    askToGoLive: async () => (await loadPlatform()).onboarding.askToGoLive(),
    getShopLink: async () => (await loadPlatform()).onboarding.getShopLink(),
    isSlugFree: async (input) => (await loadPlatform()).onboarding.isSlugFree(input),
    changeShopLink: async (input) => (await loadPlatform()).onboarding.changeShopLink(input),
  };

  // Every Super Admin method waits for the module, then runs it.
  const platform: DataAdapters['platform'] = {
    getAdminToday: async () => (await loadPlatform()).platform.getAdminToday(),
    listAdminShops: async (input) => (await loadPlatform()).platform.listAdminShops(input),
    getAdminShop: async (input) => (await loadPlatform()).platform.getAdminShop(input),
    getAdminInbox: async () => (await loadPlatform()).platform.getAdminInbox(),
    markBillingSeen: async (input) => (await loadPlatform()).platform.markBillingSeen(input),
    listLeads: async () => (await loadPlatform()).platform.listLeads(),
    markLeadContacted: async (input) => (await loadPlatform()).platform.markLeadContacted(input),
    approveGoLive: async (input) => (await loadPlatform()).platform.approveGoLive(input),
    reviewPlanPayment: async (input) => (await loadPlatform()).platform.reviewPlanPayment(input),
    undoPlanApproval: async (input) => (await loadPlatform()).platform.undoPlanApproval(input),
    voidPlanPayment: async (input) => (await loadPlatform()).platform.voidPlanPayment(input),
    notYetGoLive: async (input) => (await loadPlatform()).platform.notYetGoLive(input),
    setTestShop: async (input) => (await loadPlatform()).platform.setTestShop(input),
    setOfflineSales: async (input) => (await loadPlatform()).platform.setOfflineSales(input),
    testPlan: async (input) => (await loadPlatform()).platform.testPlan(input),
    recordPlanPayment: async (input) => (await loadPlatform()).platform.recordPlanPayment(input),
    setShopPlan: async (input) => (await loadPlatform()).platform.setShopPlan(input),
    setShopLink: async (input) => (await loadPlatform()).platform.setShopLink(input),
    extendPlan: async (input) => (await loadPlatform()).platform.extendPlan(input),
    sendPlanReminder: async (input) => (await loadPlatform()).platform.sendPlanReminder(input),
    sendOwnerCode: async (input) => (await loadPlatform()).platform.sendOwnerCode(input),
    sendBillingNote: async (input) => (await loadPlatform()).platform.sendBillingNote(input),
    closeShop: async (input) => (await loadPlatform()).platform.closeShop(input),
    reopenShop: async (input) => (await loadPlatform()).platform.reopenShop(input),
    deleteShop: async (input) => (await loadPlatform()).platform.deleteShop(input),
    createClientShop: async (input) => (await loadPlatform()).platform.createClientShop(input),
    startSupport: async (input) => (await loadPlatform()).platform.startSupport(input),
    endSupport: async () => (await loadPlatform()).platform.endSupport(),
    listAdminPayments: async (input) => (await loadPlatform()).platform.listAdminPayments(input),
    listOfflineDevices: async () => (await loadPlatform()).platform.listOfflineDevices(),
    getTracking: async () => (await loadPlatform()).platform.getTracking(),
    setTracking: async (input) => (await loadPlatform()).platform.setTracking(input),
    retryTrackEvents: async () => (await loadPlatform()).platform.retryTrackEvents(),
    sendTestEvent: async () => (await loadPlatform()).platform.sendTestEvent(),
    getPlatformSetup: async () => (await loadPlatform()).platform.getPlatformSetup(),
    savePlatformSetup: async (input) => (await loadPlatform()).platform.savePlatformSetup(input),
    createSetupQrUpload: async (input) =>
      (await loadPlatform()).platform.createSetupQrUpload(input),
    confirmSetupQr: async (input) => (await loadPlatform()).platform.confirmSetupQr(input),
  };

  let idSeq = 0;
  function newId(prefix: string): string {
    idSeq += 1;
    return `${prefix}_${Math.random().toString(36).slice(2, 9)}${idSeq}`;
  }

  // A shop's variants; a shop made before T46 starts with the defaults for its kind.
  function templatesOf(s: ShopState): VariantTemplate[] {
    if (!s.variantTemplates) {
      s.variantTemplates = defaultVariantTemplates(s.shop.storefront.info.kind, (key) =>
        newId(`vt-${key}`),
      );
    }
    return s.variantTemplates;
  }

  // usedBy counts the items that link it; archived items do not count.
  function ownerTemplate(s: ShopState, t: VariantTemplate): OwnerVariantTemplate {
    const usedBy = s.shop.catalog.items.filter(
      (item) => item.status !== 'archived' && item.axes.some((a) => a.templateId === t.id),
    ).length;
    return OwnerVariantTemplateSchema.parse({ ...t, usedBy });
  }

  function publicShop(s: ShopState): PublicShop {
    const shop = clone(s.shop);
    const sc = scenario();
    if (!shop.storefront.info.isDemo)
      shop.catalog.items = shop.catalog.items.filter((i) => !i.sample);
    if (sc.empty) {
      shop.catalog = { categories: [], items: [], optionGroups: [] };
      shop.storefront.look.banners = [];
      shop.storefront.look.cover = null;
      shop.storefront.look.announcement = null;
    }
    if (sc.closed) shop.storefront.closures.push({ date: manilaDate(now()), reason: null });
    if (sc.noCard) shop.storefront.stampCard.status = 'off';
    // The unpaid plan paused the shop, as the API's readForCustomers does (T140).
    if (sc.plan === 'paused')
      shop.storefront.pause = { ...shop.storefront.pause, paused: true, plan: true };
    return PublicShopSchema.parse(shop);
  }

  /** What a customer's phone reads: a stock number only when there are few (T235). */
  function customerShop(s: ShopState): PublicShop {
    const shop = publicShop(s);
    return {
      ...shop,
      storefront: { ...shop.storefront, vouchers: hasVoucher(s, now()) },
      catalog: customerCounts(shop.catalog),
    };
  }

  async function run<T>(
    area:
      | 'storefront'
      | 'orders'
      | 'account'
      | 'auth'
      | 'catalog'
      | 'members'
      | 'settings'
      | 'home'
      | 'team'
      | 'editor'
      | 'platform',
    fn: () => T,
  ): Promise<T> {
    const sc = scenario();
    const latency = options.latency ?? sc.latency;
    const ms =
      latency === 'none'
        ? 0
        : latency === 'slow'
          ? 2000 + rng() * 600 - 300
          : 400 + rng() * 300 - 150;
    if (ms > 0) await new Promise((resolve) => setTimeout(resolve, ms));
    if (sc.offline) fail('offline', 0);
    if (sc.fail === 'all' || sc.fail === area) fail('unknown', 500);
    return clone(fn());
  }

  /** A menu save that writes down the prices and sold-out marks it changed (T226). */
  function runMenu<T>(slug: string, save: (s: ShopState) => T): Promise<T> {
    return run('catalog', () => {
      const s = requireShop(slug);
      return watchMenu(s, now(), () => save(s));
    });
  }

  function orderByToken(s: ShopState, token: string): OrderRecord {
    const order = s.orders.find((o) => o.receipt.token === token);
    if (!order) fail('not_found', 404);
    return order;
  }

  function orderById(s: ShopState, id: string): OrderRecord {
    const order = s.orders.find((o) => o.id === id);
    if (!order) fail('not_found', 404);
    return order;
  }

  function toBoardOrder(s: ShopState, o: OrderRecord) {
    const linesCount = o.receipt.lines.length;
    const ticketLines = o.receipt.lines.slice(0, 8).map((l) => ({
      qty: l.qty,
      name: l.name,
      variantLabel: l.variantLabel,
      optionLabels: l.optionLabels,
      note: l.note || null,
      photo: s.shop.catalog.items.find((i) => i.id === l.itemId)?.photos[0] ?? null,
    }));
    const lastStepAt = o.receipt.events[o.receipt.events.length - 1]?.at ?? o.receipt.placedAt;
    const member = memberOf(s, o.memberEmail ?? o.customerEmail);
    const card = s.shop.storefront.stampCard;
    return BoardOrderSchema.parse({
      id: o.id,
      token: o.receipt.token,
      orderNo: o.receipt.orderNo,
      type: o.receipt.type,
      status: o.receipt.status,
      paymentStatus: o.receipt.paymentStatus,
      paymentMethod: o.receipt.paymentMethod,
      paymentAccountId: o.receipt.payment?.accountId ?? null,
      scheduledAt: o.receipt.scheduledAt,
      placedAt: o.receipt.placedAt,
      customerName: o.receipt.customerName,
      isFirstOrder: o.isFirstOrder,
      isMember: member !== null,
      hasReward: o.receipt.rewardTitle !== null,
      itemsSummary: o.receipt.lines.map((l) => `${l.qty} × ${l.name}`).join(', '),
      total: o.receipt.totals.total,
      returnedAmount: o.receipt.returnedAmount,
      dueAt: o.receipt.dueAt,
      startBy: o.receipt.startBy,
      pickupCode: o.receipt.pickupCode,
      seenAt: o.seenAt ?? null,
      lines: ticketLines,
      moreLines: Math.max(0, linesCount - 8),
      note: o.receipt.note ?? null,
      ownerNote: o.ownerNote ?? null,
      deliveryArea:
        o.receipt.type === 'delivery'
          ? (o.receipt.deliveryAddress?.split(',')[0]?.trim() ?? null)
          : null,
      lastStepAt,
      expiresAt: o.receipt.expiresAt,
      memberStamps:
        member && card.status === 'on'
          ? {
              have: card.points
                ? memberBalance(member)
                : Math.min(memberBalance(member), goalOf(card)),
              goal: goalOf(card),
              unit: unitOf(card),
            }
          : null,
      customerAvatar: member ? memberFace(member) : null,
      source: o.source ?? 'storefront',
      paidAmount: paidOf(o),
      downpayment: o.receipt.downpayment,
      balanceMethod: o.receipt.balanceMethod,
    });
  }

  // Booked times and items. `exceptId` leaves one order out, so moving it never competes with itself (T85).
  function computeBookings(s: ShopState, exceptId?: string) {
    const slotCounts: Record<string, number> = {};
    const itemCounts: Record<string, Record<string, number>> = {};
    for (const o of s.orders) {
      if (o.receipt.status === 'cancelled' || o.id === exceptId) continue;
      if (o.receipt.scheduledAt) {
        slotCounts[o.receipt.scheduledAt] = (slotCounts[o.receipt.scheduledAt] ?? 0) + 1;
      }
      const date = manilaDate(o.receipt.dueAt);
      const dayItems = (itemCounts[date] ??= {});
      for (const l of o.receipt.lines) {
        dayItems[l.itemId] = (dayItems[l.itemId] ?? 0) + l.qty;
      }
    }
    return { slotCounts, itemCounts };
  }

  function ownerOrder(s: ShopState, o: OrderRecord) {
    const lastStepAt = o.receipt.events[o.receipt.events.length - 1]?.at ?? o.receipt.placedAt;
    const member = memberOf(s, o.memberEmail ?? o.customerEmail);
    const back = backOf(s, o);
    return OwnerOrderSchema.parse({
      ...o.receipt,
      id: o.id,
      lines: soldLines(s, o).map((l) => ({
        ...l,
        photo: s.shop.catalog.items.find((i) => i.id === l.itemId)?.photos[0] ?? null,
        back: back.get(l.id) ?? 0,
      })),
      promises: promisesOf(s, o),
      askId: openAskOf(s, o, now())?.id ?? null,
      // A walk-in made without a mobile number has none (T111).
      customerPhone: o.customerPhone || null,
      customerEmail: o.customerEmail,
      isFirstOrder: o.isFirstOrder,
      isMember: member !== null,
      proofs: o.proofs,
      seenAt: o.seenAt ?? null,
      ownerNote: o.ownerNote ?? null,
      lastStepAt,
      source: o.source ?? 'storefront',
      paidAmount: paidOf(o),
      version: o.version ?? 1,
      editedAt: o.editedAt ?? null,
      customerAvatar: member ? memberFace(member) : null,
      memberId: member ? memberId(member) : null,
      offline: o.offline ?? null,
      payments: paymentsOf(o),
      given: shownGiven(o),
      takenBy: o.source === 'owner' ? mockActorAt(o.receipt.placedAt) : null,
      memberStamps: toBoardOrder(s, o).memberStamps,
    });
  }

  // The customer's lines count as seen once the owner opens the chat or answers it (T87).
  function seeChat(o: OrderRecord, at: string): void {
    for (const m of o.receipt.messages) {
      if (m.from === 'customer' && m.seenAt === null) m.seenAt = at;
    }
  }

  // One row of the Chats list (T87).
  function chatSummary(s: ShopState, o: OrderRecord) {
    const board = toBoardOrder(s, o);
    const messages = o.receipt.messages;
    const last = lastLine(messages);
    return ChatSummarySchema.parse({
      key: chatKey({ id: o.id, isMember: board.isMember, customerPhone: o.customerPhone }),
      orderId: o.id,
      orderNo: o.receipt.orderNo,
      status: o.receipt.status,
      type: board.type,
      total: board.total,
      customerName: o.receipt.customerName,
      customerPhone: o.customerPhone || null,
      isMember: board.isMember,
      isFirstOrder: o.isFirstOrder,
      memberStamps: board.memberStamps,
      customerAvatar: board.customerAvatar,
      last,
      waitingSince: waitingSince(messages),
      unseen: unseenCount(messages),
      photosUsed: orderProofs(messages).length,
      lock: chatLock(o.receipt.status),
    });
  }

  function payment(o: OrderRecord) {
    return PaymentSchema.parse({
      orderId: o.id,
      method: o.receipt.paymentMethod,
      status: o.receipt.paymentStatus,
      amount: o.receipt.totals.total,
      paidAmount: paidOf(o),
      proofs: o.proofs,
    });
  }

  function addStatus(o: OrderRecord, status: OrderStatus, at: string): void {
    o.receipt.status = status;
    o.receipt.events.push({ status, at });
    o.receipt.messages.push({
      id: `${o.id}-${status}-${o.receipt.events.length}`,
      kind: 'status',
      at,
      status,
      proof: null,
      text: null,
      from: 'system',
      via: 'app',
      seenAt: null,
    });
  }

  /** Change of an order that got smaller, given back; `yes` names who allowed it (T230). */
  function giveChange(order: OrderRecord, yes: Actor | null): void {
    const { total } = order.receipt.totals;
    const { back } = balanceOf({ total, paidAmount: paidOf(order) });
    if (back <= 0) fail('invalid_input', 422);
    addGiveBack(order, { cause: 'smaller_order', amount: back, at: now().toISOString(), yes });
    savePaid(order, { ...order.receipt, paidAmount: total });
  }

  /**
   * Cancels an open order. Whatever was paid goes back, a part payment too (T111), or somebody sends it later (T230):
   * then the order is cancelled and its money still counts as paid.
   */
  function cancelNow(s: ShopState, order: OrderRecord, why: string, money: GoesBack | 'later') {
    const r = order.receipt;
    const at = now().toISOString();
    addStatus(order, 'cancelled', at);
    r.cancelReason = why;
    const amount = money === 'later' ? 0 : paidOf(order);
    if (money !== 'later' && amount > 0) {
      addGiveBack(order, { cause: 'cancelled', amount, at, yes: money.yes });
      r.paymentStatus = 'refunded';
      r.refund = { amount, reason: why, at };
    }
    r.messages.push({
      id: `${order.id}-${amount > 0 ? 'refund' : 'cancel'}`,
      kind: 'status',
      at,
      status: null,
      proof: null,
      text:
        amount > 0
          ? words.shop.thread.refunded(formatPeso(amount), why)
          : words.shop.thread.cancelled(why),
      from: 'shop',
      via: 'app',
      seenAt: null,
    });
    giveBackRedeemed(s, order, at);
  }

  /**
   * Items of a finished order came back. A stamp goes when all of it did, unless it was used for a prize already; points
   * go in the same share as the money, as many as are left.
   */
  function takeStampBack(s: ShopState, order: OrderRecord, whole: boolean, at: string): void {
    const member = memberOf(s, order.memberEmail);
    if (!member || order.stamp !== 'earned') return;
    const card = s.shop.storefront.stampCard;
    const balance = memberBalance(member);
    let goes = whole && balance >= 1 ? 1 : 0;
    if (card.points) {
      const { subtotal, discount } = order.receipt.totals;
      const earned = earnsOn(card, order);
      const due = whole
        ? earned
        : pointsBack(earned, subtotal - discount, order.receipt.returnedAmount);
      const taken = member.ledger
        .filter((e) => e.kind === 'reversed' && e.orderNo === order.receipt.orderNo)
        .reduce((sum, e) => sum - e.delta, 0);
      goes = Math.min(due - taken, balance);
    }
    if (goes <= 0) return;
    member.ledger.push({
      kind: 'reversed',
      delta: -goes,
      unit: unitOf(card),
      reasonCategory: null,
      orderNo: order.receipt.orderNo,
      at,
    });
    if (whole) order.stamp = 'reversed';
  }

  /** One step forward, with the shop's rules (the Orders board and the kitchen screen). */
  function stepTo(s: ShopState, order: OrderRecord, to: OrderStatus): void {
    const check = canAdvance(order.receipt, to);
    if (!check.ok) fail(check.code, 409);
    const at = now().toISOString();
    addStatus(order, to, at);
    if (to === 'completed') awardStamp(s, order, at);
  }

  /** Takes back the last step within 10 seconds. */
  function stepBack({ receipt: r, returns }: OrderRecord): void {
    const lastStepAt = r.events.at(-1)?.at ?? r.placedAt;
    if (!canRecall({ status: r.status, lastStepAt }, now()) || returns) fail('recall_expired', 409);
    const before = r.events.at(-2);
    if (!before) fail('invalid_transition', 409);
    r.events.pop();
    r.status = before.status;
    const said = r.messages.map((m) => m.kind).lastIndexOf('status');
    if (said >= 0) r.messages.splice(said, 1);
  }

  function quoteProblemCode(p: QuoteProblem): ErrorCode {
    switch (p.code) {
      case 'shop_paused':
        return 'shop_closed';
      case 'below_min_order':
      case 'empty_basket':
        return 'invalid_input';
      default:
        return p.code;
    }
  }

  /** Whether the booked time can still be taken (T129): the same check as the API's `checkSlot`. */
  function bookedTimeProblem(
    s: ShopState,
    payload: Pick<OrderPayload, 'scheduledAt' | 'lines'>,
  ): 'slot_full' | 'slot_unavailable' | null {
    const at = payload.scheduledAt;
    if (!at) return null;
    const sched = scheduleDays(
      s.shop.storefront,
      payload.lines,
      s.shop.catalog.items,
      computeBookings(s),
      now(),
    );
    return bookingProblem(sched, at);
  }

  const storefront: DataAdapters['storefront'] = {
    getStorefront: ({ slug }) =>
      run('storefront', () => {
        const s = shopState(slug);
        // The points preview changes the shop itself, so it goes first (T240).
        if (s) applyDemoCustomer(slug, s);
        return s ? customerShop(s) : null;
      }),

    getStorefrontPreview: ({ slug, previewToken }) =>
      run('storefront', () => {
        if (!previewToken) fail('preview_expired', 410);
        return customerShop(requireShop(slug));
      }),

    getSchedule: ({ slug, lines }) =>
      run('storefront', () => {
        const s = requireShop(slug);
        const bookings = computeBookings(s);
        return scheduleDays(s.shop.storefront, lines, s.shop.catalog.items, bookings, now());
      }),

    quoteOrder: ({ slug, payload }) =>
      run('storefront', () => {
        const s = requireShop(slug);
        const member = currentMember(s);
        const q = quote(
          {
            shop: publicShop(s),
            now: now(),
            member: member ? accountFor(s, member) : null,
            voucher: shopVoucherAsk(s, payload, member),
          },
          payload,
        );
        // A booked time that can't be taken is a problem on the quote, never a failed price check (T129).
        const booked = bookedTimeProblem(s, payload);
        if (booked && !q.problems.some((p) => p.code === booked))
          q.problems.unshift({ code: booked, amount: null, km: null });
        return QuoteSchema.parse(q);
      }),

    placeOrder: ({ slug, payload, clientKey }) =>
      run('storefront', () => {
        const s = requireShop(slug);
        const again = s.orders.find((o) => o.clientKey === clientKey);
        if (again)
          return { orderId: again.id, orderNo: again.receipt.orderNo, token: again.receipt.token };

        const parsed = OrderPayloadSchema.safeParse(payload);
        if (!parsed.success) fail('invalid_input', 422);
        const body: OrderPayload = parsed.data;
        const phone = normalisePhPhone(body.customer.phone);
        if (!phone.ok) fail('invalid_input', 422, { phone: [words.shop.phoneInvalid] });

        // Full is `slot_full`, any other time it can't take `slot_unavailable`, as the API (T129).
        const booked = bookedTimeProblem(s, body);
        if (booked) fail(booked, 409);

        const member = currentMember(s);
        const account = member ? accountFor(s, member) : null;
        const voucher = shopVoucherAsk(s, body, member);
        const q = quote({ shop: publicShop(s), now: now(), member: account, voucher }, body);
        const flagged = q.lines.find((l) => l.problems.length > 0);
        if (flagged) {
          const code = flagged.problems[0]?.code;
          fail(
            code === 'sold_out' || code === 'sold_out_today'
              ? 'out_of_stock'
              : code === 'item_missing' || code === 'variant_missing'
                ? 'item_unavailable'
                : 'invalid_options',
            409,
          );
        }
        const first = q.problems[0];
        if (first) fail(quoteProblemCode(first), 409);

        const t = now();
        const since = t.getTime() - PAY_MINUTES * 60_000;
        const unpaid = s.orders.filter(
          (o) =>
            o.customerPhone === phone.e164 &&
            o.receipt.status === 'placed' &&
            o.receipt.paymentStatus === 'unpaid' &&
            new Date(o.receipt.placedAt).getTime() >= since,
        );
        if (unpaid.length >= UNPAID_LIMIT) fail('rate_limited', 429);

        const iso = t.toISOString();
        const card = s.shop.storefront.stampCard;
        const redeemed = member ? (q.prize?.uses ?? 0) : 0;
        const orderNo = nextOrderNo(s, manilaDate(t));
        const record = buildOrder(s.shop, {
          id: `${slug}-c-${makeToken(rng).slice(0, 10)}`,
          slug,
          token: makeToken(rng),
          orderNo,
          placedAt: iso,
          type: body.type,
          status: 'placed',
          paymentStatus: q.total === 0 ? 'paid' : 'unpaid',
          paymentMethod: body.paymentMethod,
          paymentAccountId: body.paymentAccountId ?? null,
          lines: body.lines,
          customer: { name: body.customer.name, phone: phone.e164, email: body.customer.email },
          scheduledAt: body.scheduledAt,
          deliveryAddress: body.delivery
            ? [
                body.delivery.houseNo,
                body.delivery.floor,
                body.delivery.addressLine,
                body.delivery.landmark,
              ]
                .filter(Boolean)
                .join(', ')
            : null,
          deliveryFee: q.deliveryFee,
          discount: q.discount,
          rewardTitle: redeemed > 0 ? (q.prize?.title ?? null) : null,
          expiresAt:
            isTransfer(body.paymentMethod) && q.total > 0 ? addMinutes(iso, PAY_MINUTES) : null,
          downpayment: q.downpayment,
          note: body.note,
          clientKey,
          isFirstOrder: !s.orders.some((o) => o.customerPhone === phone.e164),
          memberEmail: member?.email ?? null,
          redeemed,
          stamp:
            member && card.status === 'on' && (card.points || q.subtotal >= card.rule.minOrderTotal)
              ? 'pending'
              : 'none',
          byCustomer: true,
        });
        if (member && redeemed > 0) {
          member.ledger.push({
            kind: 'used',
            delta: -redeemed,
            unit: unitOf(card),
            reasonCategory: null,
            orderNo,
            at: iso,
          });
        }
        putVoucher(s, record, q.voucher);
        s.orders.push(record);
        persist();
        return { orderId: record.id, orderNo, token: record.receipt.token };
      }),

    getMyVouchers: ({ slug }) =>
      run('storefront', () => {
        const s = requireShop(slug);
        const member = currentMember(s);
        return member ? readyVouchers(s, { email: member.email, phone: member.phone }, now()) : [];
      }),

    getOrder: ({ slug, token }) =>
      run('storefront', () => {
        const order = orderByToken(requireShop(slug), token);
        // Demo only (T87): stands in for the owner opening the chat, 10 s after a photo comes in, so
        // the customer sees "seen by the shop" without a second browser.
        const t = now().getTime();
        let seen = false;
        for (const m of order.receipt.messages) {
          const due = Date.parse(m.at) + DEMO_SEEN_MS;
          if (m.from === 'customer' && m.seenAt === null && t >= due) {
            m.seenAt = new Date(due).toISOString();
            seen = true;
          }
        }
        if (seen) persist();
        return OrderReceiptSchema.parse(order.receipt);
      }),

    listMyOrders: ({ slug, tokens }) =>
      run('storefront', () => {
        const s = requireShop(slug);
        const member = currentMember(s);
        return s.orders
          .filter(
            (o) =>
              tokens.includes(o.receipt.token) ||
              (member !== null && o.memberEmail === member.email),
          )
          .sort((a, b) => b.receipt.placedAt.localeCompare(a.receipt.placedAt))
          .map((o) =>
            OrderRowSchema.parse({
              slug,
              token: o.receipt.token,
              orderNo: o.receipt.orderNo,
              type: o.receipt.type,
              status: o.receipt.status,
              paymentStatus: o.receipt.paymentStatus,
              total: o.receipt.totals.total,
              placedAt: o.receipt.placedAt,
              scheduledAt: o.receipt.scheduledAt,
              itemCount: o.receipt.lines.reduce((n, l) => n + l.qty, 0),
              summary: o.receipt.lines.map((l) => `${l.qty} × ${l.name}`).join(', '),
              photos: o.receipt.lines
                .flatMap((l) => {
                  const photo = s.shop.catalog.items.find((i) => i.id === l.itemId)?.photos[0];
                  return photo ? [photo] : [];
                })
                .slice(0, 3),
              paymentMethod: o.receipt.paymentMethod,
              expiresAt: o.receipt.expiresAt,
              ratingStars: o.receipt.rating?.stars ?? null,
              paidAmount: paidOf(o),
            }),
          );
      }),

    createProofUploadUrl: ({ slug, token }) =>
      run('storefront', () => {
        const order = orderByToken(requireShop(slug), token);
        const n = order.proofs.length + 1;
        if (n > MAX_PROOFS) fail('too_many_proofs', 409);
        const path = `proofs/${slug}/${order.id}/${n}-${makeToken(rng).slice(0, 6)}.webp`;
        return { uploadUrl: `mock://upload/${path}`, path };
      }),

    submitProof: ({ slug, token, method, referenceNo, path }) =>
      run('storefront', () => {
        const s = requireShop(slug);
        const order = orderByToken(s, token);
        const r = order.receipt;
        // Once a downpayment is in, the rest is collected by hand (T195).
        if (r.status !== 'placed' || r.paymentStatus !== 'unpaid' || !awaitsTransfer(r))
          fail('order_not_payable', 409);
        if (order.proofs.length >= MAX_PROOFS) fail('too_many_proofs', 409);
        if (method !== r.paymentMethod && !isTransfer(method)) fail('payment_unavailable', 409);
        const ref = normaliseReference(referenceNo);
        if (!ref) fail('invalid_input', 422, { referenceNo: [errorWords('invalid_input')] });
        // A photo sent without a reference number can't clash with another order's.
        const used =
          hasReference(referenceNo) &&
          s.orders.some((o) =>
            o.proofs.some(
              (p) => p.status !== 'rejected' && normaliseReference(p.referenceNo) === ref,
            ),
          );
        if (used) fail('duplicate_reference', 409);
        const at = now().toISOString();
        const proof = {
          id: `${order.id}-p${order.proofs.length + 1}`,
          status: 'pending' as const,
          referenceNo: referenceNo.trim(),
          path,
          uploadedAt: at,
          rejectReason: null,
        };
        order.proofs.push(proof);
        // The screenshot counts toward the shop's storage, and always goes through (T66).
        void settingsMock.recordProof(slug, 150 * 1024);
        // A proof never marks an order paid: only the owner's check does.
        r.paymentStatus = 'pending';
        r.messages.push({
          id: `${proof.id}-m`,
          kind: 'proof',
          at,
          status: null,
          proof,
          text: null,
          from: 'customer',
          via: 'app',
          seenAt: null,
        });
        persist();
        return payment(order);
      }),

    rateOrder: ({ slug, token, stars, comment }) =>
      run('storefront', () => {
        const order = orderByToken(requireShop(slug), token);
        if (order.receipt.status !== 'completed') fail('invalid_transition', 409);
        const rating = OrderRatingSchema.parse({
          stars,
          comment: comment?.trim() ? comment.trim() : null,
          at: now().toISOString(),
        });
        order.receipt.rating = rating;
        persist();
        return rating;
      }),

    getNewsChoice: ({ slug }) =>
      run('storefront', () => {
        requireShop(slug);
        return { news: newsMock.choice(slug) };
      }),
    setNewsChoice: ({ slug, news }) =>
      run('storefront', () => {
        requireShop(slug);
        // Like the API: news on keeps this phone for the shop.
        if (news) newsMock.setPhoneOn(slug, true);
        return { news: newsMock.setChoice(slug, news) };
      }),
    listShopNews: ({ slug }) => run('storefront', () => newsMock.inbox(slug)),
    markNewsOpened: ({ slug }) =>
      run('storefront', () => {
        requireShop(slug);
        return { ok: true as const };
      }),

    subscribePush: ({ slug, token }) =>
      run('storefront', () => {
        orderByToken(requireShop(slug), token);
        newsMock.setOrderOn(slug, token, true);
        return { ok: true as const };
      }),

    unsubscribePush: ({ slug, token }) =>
      run('storefront', () => {
        orderByToken(requireShop(slug), token);
        newsMock.setOrderOn(slug, token, false);
        return { ok: true as const };
      }),

    checkOrderPush: ({ slug, token }) =>
      run('storefront', () => {
        orderByToken(requireShop(slug), token);
        return { on: newsMock.orderOn(slug, token) };
      }),

    linkPhoneToOrder: ({ slug, token }) =>
      run('storefront', () => {
        orderByToken(requireShop(slug), token);
        if (!newsMock.phoneOn(slug)) return { on: false };
        return { on: newsMock.setOrderOn(slug, token, true) };
      }),

    getPhonePush: ({ slug }) =>
      run('storefront', () => {
        requireShop(slug);
        return { on: newsMock.phoneOn(slug) };
      }),

    turnOnPhonePush: ({ slug }) =>
      run('storefront', () => {
        requireShop(slug);
        return { on: newsMock.setPhoneOn(slug, true) };
      }),

    turnOffPhonePush: ({ slug }) =>
      run('storefront', () => {
        requireShop(slug);
        return { on: newsMock.setPhoneOn(slug, false) };
      }),

    // Sample data sends no pushes: Notify me is kept on the phone only.
    getPushKey: () => run('storefront', () => ({ key: null })),

    resolveMapsLink: ({ url }) =>
      run('storefront', () => {
        const spot = parseMapsLink(url);
        if (!spot) fail('invalid_input', 422, { url: [words.shop.mapsShortLink] });
        return LatLngSchema.parse(spot);
      }),

    joinAsMember: ({ slug, name, phone, orderToken, avatar }) =>
      run('account', () => {
        const s = requireShop(slug);
        const session = state.session;
        if (!session) fail('not_signed_in', 401);
        const normal = normalisePhPhone(phone);
        if (!normal.ok) fail('invalid_input', 422, { phone: [words.shop.phoneInvalid] });
        const existing = memberOf(s, session.email);
        if (existing) return accountFor(s, existing);
        // A family may share one phone number (T120 Q2): only the email finds a card.
        const card = s.shop.storefront.stampCard;
        const at = now().toISOString();
        const member: MemberRecord = {
          slug,
          email: session.email,
          name: name.trim(),
          phone: normal.e164,
          memberCode: `${slug.slice(0, 2).toUpperCase()}-${String(Math.floor(rng() * 9000) + 1000)}`,
          joinedAt: at,
          // The welcome stamp waits until notifications are on (T141, claimWelcomeStamp).
          ledger: [],
          addresses: [],
          claims: [],
          byCustomer: true,
          // Join asks for no picture (T192): the shop shows their first letter.
          avatar: avatar ? OwnerAvatarSchema.parse(avatar) : null,
        };
        s.members.push(member);
        // A guest order links only by its token or the same email, never by phone alone (P8).
        for (const o of s.orders) {
          if (o.memberEmail) continue;
          if (o.receipt.token === orderToken || o.customerEmail === session.email) {
            o.memberEmail = session.email;
            if (
              !isFinal(o.receipt.status) &&
              card.status === 'on' &&
              o.receipt.totals.subtotal >= card.rule.minOrderTotal
            )
              o.stamp = 'pending';
          }
        }
        persist();
        return accountFor(s, member);
      }),

    // Sample data has no push service: the phone's yes stands in for the push the API sends (T141).
    async claimWelcomeStamp({ slug, news }) {
      if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
        if ((await Notification.requestPermission()) !== 'granted') fail('push_blocked', 409);
      }
      return run('account', () => {
        const s = requireShop(slug);
        const member = currentMember(s);
        if (!member) fail('not_signed_in', 401);
        // Shop news is part of the welcome stamp (T145); like the API, nothing is kept without it.
        if (welcomeWaiting(s, member) && !news) fail('welcome_needs_news', 409);
        newsMock.setPhoneOn(slug, true);
        if (news) newsMock.setChoice(slug, true);
        if (welcomeWaiting(s, member)) {
          member.ledger.push({
            kind: 'welcome',
            ...worth(s.shop.storefront.stampCard, 1),
            reasonCategory: null,
            orderNo: null,
            at: now().toISOString(),
          });
          persist();
        }
        return accountFor(s, member);
      });
    },

    getMyAccount: ({ slug }) =>
      run('account', () => {
        const s = requireShop(slug);
        const member = currentMember(s);
        return member ? accountFor(s, member) : null;
      }),

    // The member's picture (T95). The API takes a photo through the upload step; the mock keeps the small
    // crop itself as the ref.
    saveMyAvatar: ({ slug, avatar }) =>
      run('account', () => {
        const s = requireShop(slug);
        const member = currentMember(s);
        if (!member) fail('not_signed_in', 401);
        member.avatar = avatar === null ? null : OwnerAvatarSchema.parse(avatar);
        member.byCustomer = true;
        persist();
        return accountFor(s, member);
      }),

    saveAddress: ({ slug, address }) =>
      run('account', () => {
        const s = requireShop(slug);
        const member = currentMember(s);
        if (!member) fail('not_signed_in', 401);
        const parsed = CustomerAddressSchema.parse(address);
        const others = member.addresses.map((a) =>
          a.id === parsed.id ? parsed : parsed.isDefault ? { ...a, isDefault: false } : a,
        );
        member.addresses = others.includes(parsed) ? others : [...others, parsed];
        member.byCustomer = true;
        persist();
        return member.addresses;
      }),

    removeAddress: ({ slug, id }) =>
      run('account', () => {
        const s = requireShop(slug);
        const member = currentMember(s);
        if (!member) fail('not_signed_in', 401);
        member.addresses = member.addresses.filter((a) => a.id !== id);
        persist();
        return member.addresses;
      }),

    claimReward: ({ slug }) =>
      run('account', () => {
        const s = requireShop(slug);
        const member = currentMember(s);
        if (!member) fail('not_signed_in', 401);
        const card = s.shop.storefront.stampCard;
        // Paused stops new stamps only; a ready prize can still be claimed (M1).
        if (card.points || card.status === 'off' || card.reward.kind !== 'custom')
          fail('reward_unavailable', 409);
        if (memberBalance(member) < card.rule.stampsNeeded) fail('stamps_insufficient', 409);
        // One step, so two claims for the last piece can't both win.
        if (card.reward.quantityLeft !== null && card.reward.quantityLeft <= 0)
          fail('reward_all_claimed', 409);
        if (card.reward.onePerCustomer && member.claims.some((c) => c.status !== 'cancelled'))
          fail('reward_unavailable', 409);
        if (card.reward.quantityLeft !== null) card.reward.quantityLeft -= 1;
        const at = now().toISOString();
        const code = `${slug.slice(0, 2).toUpperCase()}-${makeToken(rng).slice(0, 6).toUpperCase()}`;
        const claim = RewardClaimSchema.parse({
          code,
          status: 'pending',
          // Member and prize QR both open /m/<code> (M13).
          qrUrl: memberQrUrl(code),
          title: card.reward.title,
          createdAt: at,
        });
        member.claims.push({ ...claim, id: newId('claim'), givenAt: null, cancelledAt: null });
        member.ledger.push({
          id: newId('l'),
          kind: 'claimed',
          delta: -card.rule.stampsNeeded,
          reasonCategory: null,
          orderNo: null,
          at,
        });
        member.byCustomer = true;
        persist();
        return claim;
      }),
  };

  const pins = createMemberPinsMock({
    now,
    rng,
    fail,
    persist,
    signIn: (member) => {
      state.session = { email: member.email, verifiedAt: now().toISOString() };
      persist();
    },
    checkCode: (email, code) => checkCode(email, code),
  });

  function meOf(slug: string): MemberRecord {
    const member = currentMember(requireShop(slug));
    if (!member) fail('not_signed_in', 401);
    return member;
  }

  function checkCode(email: string, code: string): void {
    const record = state.codes[email];
    if (!record) fail('invalid_code', 400);
    if (now().getTime() - new Date(record.issuedAt).getTime() > CODE_MINUTES * 60_000)
      fail('code_expired', 400);
    if (code.replace(/\s/g, '') !== MOCK_CODE) fail('invalid_code', 400);
  }

  const customerAuth: DataAdapters['customerAuth'] = {
    sendCustomerCode: ({ email }) =>
      run('auth', () => {
        const key = email.trim().toLowerCase();
        const t = now();
        const record = state.codes[key] ?? { issuedAt: t.toISOString(), sends: [] };
        const recent = record.sends.filter(
          (at) => t.getTime() - new Date(at).getTime() < 3_600_000,
        );
        const last = recent[recent.length - 1];
        if (last && t.getTime() - new Date(last).getTime() < RESEND_SECONDS * 1000)
          fail('rate_limited', 429);
        if (recent.length >= SENDS_PER_HOUR) fail('rate_limited', 429);
        const iso = t.toISOString();
        state.codes[key] = { issuedAt: iso, sends: [...recent, iso] };
        persist();
        return SendCodeResultSchema.parse({
          sentAt: iso,
          resendAt: addMinutes(iso, RESEND_SECONDS / 60),
          devCode: production ? null : MOCK_CODE,
        });
      }),

    verifyCustomerCode: ({ email, code }) =>
      run('auth', () => {
        const key = email.trim().toLowerCase();
        checkCode(key, code);
        state.session = { email: key, verifiedAt: now().toISOString() };
        persist();
        return { email: key };
      }),

    loginWithPin: ({ slug, who, pin }) =>
      run('auth', () => pins.login(requireShop(slug), { who, pin })),

    setUpPin: ({ slug, ...input }) =>
      run('auth', () => {
        const s = requireShop(slug);
        return accountFor(s, pins.setUp(s, input));
      }),

    getMyLogin: ({ slug }) => run('account', () => pins.myLogin(meOf(slug))),
    saveMyDetails: ({ slug, ...input }) =>
      run('account', () => accountFor(requireShop(slug), pins.saveMine(meOf(slug), input))),
    saveMyEmail: ({ slug, ...input }) =>
      run('account', () => {
        const s = requireShop(slug);
        return accountFor(s, pins.saveMyEmail(s, meOf(slug), input));
      }),
    saveMyPin: ({ slug, ...input }) =>
      run('account', () => {
        pins.saveMyPin(meOf(slug), input);
        return { ok: true } as const;
      }),

    signOutCustomer: () =>
      run('auth', () => {
        state.session = null;
        persist();
      }),
  };

  // One stamp when an order is done (S20): the member on the order, under the card's minimum and cap.
  function awardStamp(s: ShopState, order: OrderRecord, at: string): void {
    const r = order.receipt;
    const member = memberOf(s, order.memberEmail);
    const card = s.shop.storefront.stampCard;
    if (!member || order.stamp !== 'pending' || card.status !== 'on') return;
    const from = card.rule.period ? new Date(periodStart(card.rule.period, now())).getTime() : 0;
    const earned = member.ledger.filter(
      (e) => e.kind === 'earned' && new Date(e.at).getTime() >= from,
    ).length;
    const delta = earnsOn(card, order);
    if (card.points ? delta > 0 : earnsStamp(card.rule, r.totals.subtotal, earned).earns) {
      member.ledger.push({
        kind: 'earned',
        delta,
        unit: unitOf(card),
        reasonCategory: null,
        orderNo: r.orderNo,
        at,
      });
      order.stamp = 'earned';
    } else {
      order.stamp = 'none';
    }
  }

  // ---- New order and Edit order (T111) -----------------------------------------------------------

  function createdOf(o: OrderRecord) {
    return {
      orderId: o.id,
      orderNo: o.receipt.orderNo,
      token: o.receipt.token,
      status: o.receipt.status,
    };
  }

  function deliveryText(body: OwnerOrderPayload): string | null {
    if (body.type !== 'delivery' || !body.delivery) return null;
    const d = body.delivery;
    return [d.houseNo, d.floor, d.addressLine, d.landmark].filter(Boolean).join(', ');
  }

  // An edited delivery that sends no address keeps the one it has (T199), like the API.
  function keepsAddress(editing: OrderRecord, body: OwnerOrderPayload): boolean {
    return (
      body.type === 'delivery' && body.delivery === null && editing.receipt.type === 'delivery'
    );
  }

  // The customer on an owner-made order: the picked member, or a guest ("Walk-in" without a name).
  /** What the shop knows about the code at checkout: whose order it is, once their mobile is typed. */
  function shopVoucherAsk(s: ShopState, payload: OrderPayload, member: MemberRecord | null) {
    const typed = normalisePhPhone(payload.customer.phone);
    const ask = askVoucher(s, payload.voucherCode, {
      email: member?.email ?? null,
      phone: typed.ok && typed.e164 !== NO_PHONE_YET ? typed.e164 : (member?.phone ?? null),
    });
    // The page asks for the mobile itself; until then the price check doesn't say "who".
    return ask && { ...ask, facts: { ...ask.facts, unknown: false } };
  }

  function ownerCustomer(
    s: ShopState,
    body: OwnerOrderPayload,
  ): { member: MemberRecord | null; name: string; phone: string } {
    const c = body.customer;
    if (c.kind === 'member') {
      const member = s.members.find((m) => memberId(m) === c.memberId);
      if (!member) fail('not_found', 404);
      return { member, name: member.name, phone: member.phone };
    }
    let phone = '';
    if (c.phone) {
      const checked = normalisePhPhone(c.phone);
      if (!checked.ok) fail('invalid_input', 422, { phone: [orderChangeWords.phoneInvalid] });
      phone = checked.e164;
    }
    return { member: null, name: c.name.trim() || orderChangeWords.walkIn, phone };
  }

  // Ways to pay the owner can record: cash at the counter (walk-in and pickup), COD for delivery, and the
  // shop's own transfer accounts.
  function ownerMethods(shop: PublicShop, type: OwnerOrderPayload['type']) {
    const set = new Set(methodsFor(shop, type));
    if (type !== 'delivery') set.add('cash');
    return [...set];
  }

  /**
   * The owner's quote: the storefront's prices and line checks, without the customer-only limits (open
   * now, busy, paused, COD limit, minimum order). Booked times keep closed days and hours; full times,
   * daily limits and notice need Allow anyway (P6). An edit keeps lines that were already on the order
   * even if they sold out since, and keeps its prize.
   */
  function ownerQuote(
    s: ShopState,
    body: OwnerOrderPayload,
    editing: OrderRecord | null,
  ): OwnerQuote {
    const read = publicShop(s);
    // A stock count never stops the counter (T235).
    const shop = { ...read, catalog: withoutCounts(read.catalog) };
    const sf = shop.storefront;
    const member =
      body.customer.kind === 'member'
        ? (s.members.find(
            (m) => body.customer.kind === 'member' && memberId(m) === body.customer.memberId,
          ) ?? null)
        : null;
    const base = quote(
      { shop, now: now(), member: member ? accountFor(s, member) : null },
      {
        type: body.type,
        scheduledAt: null,
        lines: body.lines,
        delivery: null,
        paymentMethod: body.paymentMethod,
        paymentAccountId: body.paymentAccountId,
        useReward: editing ? false : body.useReward && member !== null,
        prizeId: body.prizeId,
      },
    );
    const had = new Map<string, number>();
    for (const l of editing?.receipt.lines ?? []) {
      const key = lineIdentity(l);
      had.set(key, (had.get(key) ?? 0) + l.qty);
    }
    const lines = base.lines.map((l) =>
      l.qty <= (had.get(l.identity) ?? 0)
        ? {
            ...l,
            problems: l.problems.filter(
              (p) => p.code !== 'sold_out' && p.code !== 'sold_out_today',
            ),
          }
        : l,
    );
    const good = lines.filter((l) => l.problems.length === 0);
    const subtotal = good.reduce((sum, l) => sum + l.lineTotal, 0);
    const problems: Quote['problems'] = base.problems.filter(
      (p) => p.code === 'empty_basket' || p.code === 'reward_unavailable',
    );
    const problem = (code: Quote['problems'][number]['code']) =>
      problems.push({ code, amount: null, km: null });

    if (body.type !== 'walk_in' && !sf.orderTypes.includes(body.type))
      problem('fulfillment_unavailable');
    const pickedAccount =
      body.paymentAccountId === null ||
      sf.payments.some((p) => p.id === body.paymentAccountId && p.method === body.paymentMethod);
    if (!ownerMethods(shop, body.type).includes(body.paymentMethod) || !pickedAccount)
      problem('payment_unavailable');

    const at = body.type === 'walk_in' ? null : body.scheduledAt;
    if (body.type === 'walk_in' && body.scheduledAt) problem('slot_unavailable');
    if (at && at !== editing?.receipt.scheduledAt) {
      const date = manilaDate(at);
      const t = new Date(at).getTime();
      const closed =
        sf.closures.some((c) => c.date === date) ||
        !intervalsForDate(sf, date).some((i) => t >= i.start.getTime() && t < i.end.getTime()) ||
        t <= now().getTime();
      if (closed) problem('slot_unavailable');
      else if (!body.override) {
        const sched = ownerScheduleDays(
          sf,
          body.lines,
          shop.catalog.items,
          computeBookings(s, editing?.id),
          now(),
        );
        const day = sched.days.find((d) => d.date === date);
        const slot = day?.slots.find((sl) => sl.at === at);
        if (!day || day.state !== 'open' || !slot || slot.state !== 'open')
          problem('slot_unavailable');
      }
    }

    let fee = 0;
    if (body.type === 'delivery') {
      const kept = editing !== null && keepsAddress(editing, body);
      if (!kept && (!body.delivery || body.delivery.addressLine.trim() === ''))
        problem('zone_required');
      const zone = sf.delivery.zones.find((z) => z.id === body.delivery?.zoneId);
      fee = body.deliveryFee ?? zone?.fee ?? 0;
      // An order with free delivery says ₱0, and an edit sends that back: its fee is what the voucher took off.
      if (fee === 0 && editing?.voucher?.gives.kind === 'delivery') fee = editing.voucher.amount;
    }
    const onOrder = editing?.voucher ?? null;
    const buyer = ownerCustomer(s, body);
    const ask = editing
      ? null
      : askVoucher(s, body.voucherCode, {
          email: buyer.member?.email ?? null,
          phone: buyer.phone || null,
        });
    const code = ownerVoucher(
      {
        kept: onOrder,
        code: editing ? null : body.voucherCode,
        ask,
        other: body.useReward || Boolean(body.discount),
      },
      {
        subtotal,
        lines: good,
        freePrice: freePrice(onOrder?.gives ?? ask?.voucher?.gives, shop.catalog.items, () => true),
        deliveryFee: body.type === 'delivery' ? fee : null,
        now: now(),
      },
    );
    if (code.problem) problems.push(code.problem);
    if (code.voucher) {
      return {
        ...base,
        given: 0,
        lines,
        subtotal,
        discount: code.off,
        voucher: code.voucher,
        deliveryFee: fee - code.fee,
        total: subtotal - code.off + fee - code.fee,
        distanceM: null,
        slots: [],
        readyEstimate: at ?? base.readyEstimate,
        problems,
      };
    }
    // The prize first, then the discount from the counter on what is left (T231). An edit keeps both.
    const prize = Math.min(editing ? prizeOff(editing) : base.discount, subtotal);
    const left = subtotal - prize;
    const kept = editing && givenOn(editing);
    const given = kept
      ? discountOff(sumOf(kept), left)
      : body.discount && !editing
        ? discountsMock.off(s, body.discount, left)
        : 0;
    const discount = prize + given;
    return {
      ...base,
      given,
      lines,
      subtotal,
      discount,
      deliveryFee: fee,
      total: Math.max(0, subtotal - discount) + fee,
      distanceM: null,
      slots: [],
      readyEstimate: at ?? base.readyEstimate,
      problems,
    };
  }

  /** The items of a sale on the screen, for the question about its discount (T231). */
  function saleNow(s: ShopState, sale: OwnerOrderPayload): SaleNow {
    const q = ownerQuote(s, sale, null);
    const { member } = ownerCustomer(s, sale);
    return {
      left: q.subtotal - (q.discount - q.given),
      items: q.lines
        .filter((l) => l.problems.length === 0)
        .map((l) => ({
          name: l.name,
          variantLabel: l.variantLabel,
          qty: l.qty,
          photo: s.shop.catalog.items.find((i) => i.id === l.itemId)?.photos[0] ?? null,
        })),
      member: member && { name: member.name, avatar: memberFace(member) },
    };
  }

  function failOnQuote(q: Quote): void {
    const flagged = q.lines.find((l) => l.problems.length > 0);
    if (flagged) {
      const code = flagged.problems[0]?.code;
      fail(
        code === 'sold_out' || code === 'sold_out_today'
          ? 'out_of_stock'
          : code === 'item_missing' || code === 'variant_missing'
            ? 'item_unavailable'
            : 'invalid_options',
        409,
      );
    }
    const first = q.problems[0];
    if (!first) return;
    if (first.code === 'slot_unavailable') fail('slot_full', 409);
    fail(quoteProblemCode(first), 409);
  }

  // "added 1 Fries, removed 2 Iced Tea" for the customer's chat line; "updated the details" otherwise.
  function changeSummary(
    before: readonly { name: string; variantLabel: string | null; qty: number }[],
    after: readonly { name: string; variantLabel: string | null; qty: number }[],
  ): string {
    const count = (lines: typeof before) => {
      const m = new Map<string, number>();
      for (const l of lines) {
        const key = [l.name, l.variantLabel].filter(Boolean).join(' ');
        m.set(key, (m.get(key) ?? 0) + l.qty);
      }
      return m;
    };
    const was = count(before);
    const now = count(after);
    const parts: string[] = [];
    for (const [name, qty] of now) {
      const diff = qty - (was.get(name) ?? 0);
      if (diff > 0) parts.push(orderChangeWords.added(diff, name));
    }
    for (const [name, qty] of was) {
      const diff = qty - (now.get(name) ?? 0);
      if (diff > 0) parts.push(orderChangeWords.removed(diff, name));
    }
    return parts.length > 0 ? parts.join(', ') : orderChangeWords.details;
  }

  const ownerOrders: DataAdapters['ownerOrders'] = {
    listOrders: (input) =>
      run('orders', () => {
        const s = requireShop(input.slug);
        if (scenario().empty || scenario().ordersMode === 'empty') return [];
        const anyDay = 'anyDay' in input;
        let list =
          'open' in input
            ? s.orders.filter((o) => !isFinal(o.receipt.status))
            : 'from' in input
              ? s.orders.filter((o) => {
                  // Like the API (T257): a done order also counts on the day it was finished.
                  const finished =
                    o.receipt.status === 'completed'
                      ? manilaDate(o.receipt.events.at(-1)?.at ?? o.receipt.placedAt)
                      : null;
                  const inRange = (d: string) => d >= input.from && d <= input.to;
                  return inRange(o.businessDate) || (finished !== null && inRange(finished));
                })
              : s.orders;
        const query = input.q?.trim().toLowerCase() ?? '';
        if (anyDay && !query) return [];
        // Like the API (T151): a scanned or pasted receipt link finds its order by token.
        const scanned = parseFindInput(input.q?.trim() ?? '');
        if (scanned?.kind === 'receipt') {
          list = list.filter((o) => o.receipt.token === scanned.token);
        } else if (query) {
          // "#012" and "012" find order 12, the way the owner reads the number.
          const numberQuery = query.replace(/^#?0*/, '');
          // 0917 123 4567, +63 917… or 917… find +639171234567 (T126).
          const phoneQuery = phoneSearchText(query);
          list = list.filter((o) => {
            const matchesNo =
              numberQuery !== '' &&
              /^\d+$/.test(numberQuery) &&
              String(o.receipt.orderNo).includes(numberQuery);
            const matchesName = o.receipt.customerName.toLowerCase().includes(query);
            const matchesPhone =
              o.customerPhone.toLowerCase().includes(query) ||
              (phoneQuery !== null && o.customerPhone.includes(phoneQuery));
            const matchesCode = o.receipt.pickupCode.toLowerCase().includes(query);
            return matchesNo || matchesName || matchesPhone || matchesCode;
          });
        }
        const sorted = list.sort((a, b) => a.receipt.placedAt.localeCompare(b.receipt.placedAt));
        // Any-day search: the newest matches, like the API's limit.
        return (anyDay ? sorted.slice(-ANY_DAY_ROWS).reverse() : sorted).map((o) =>
          toBoardOrder(s, o),
        );
      }),

    listScheduled: ({ slug, from, to }) =>
      run('orders', () => {
        const s = requireShop(slug);
        if (scenario().empty || scenario().ordersMode === 'empty') return { orders: [], days: [] };
        const scheduled = s.orders
          .filter(
            (o) =>
              // Every order due that day, booked or not (T95); cancelled and expired never show.
              o.receipt.status !== 'cancelled' &&
              o.receipt.status !== 'expired' &&
              manilaDate(o.receipt.dueAt) >= from &&
              manilaDate(o.receipt.dueAt) <= to,
          )
          .sort((a, b) => a.receipt.dueAt.localeCompare(b.receipt.dueAt))
          .map((o) => toBoardOrder(s, o));
        const days = dayLoads(
          s.orders.map((o) => ({
            dueAt: o.receipt.dueAt,
            status: o.receipt.status,
            lines: o.receipt.lines,
          })),
          s.shop.catalog.items,
          from,
          to,
        );
        return { orders: scheduled, days };
      }),

    findOrder: ({ slug, code }) =>
      run('orders', () => {
        const s = requireShop(slug);
        if (scenario().empty || scenario().ordersMode === 'empty') return [];
        // The same reading as the dialog: "#012" is order 12, "k7 qp" is code K7QP, a token is a scanned QR.
        const parsed = parseFindInput(code);
        const token = code.trim();
        const todayDate = manilaDate(now());
        const matches = s.orders.filter((o) => {
          const codeMatch = !parsed
            ? token.length >= 8 && o.receipt.token === token
            : parsed.kind === 'receipt'
              ? o.receipt.token === parsed.token
              : o.receipt.orderNo === parsed.orderNo || o.receipt.pickupCode === parsed.code;
          if (!codeMatch) return false;
          return !isFinal(o.receipt.status) || o.businessDate === todayDate;
        });
        return matches.map((o) => toBoardOrder(s, o));
      }),

    markSeen: ({ slug, orderId }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const order = orderById(s, orderId);
        if (!order.seenAt) {
          order.seenAt = now().toISOString();
          persist();
        }
        return toBoardOrder(s, order);
      }),

    getOrderDetail: ({ slug, orderId }) =>
      run('orders', () => {
        const s = requireShop(slug);
        return ownerOrder(s, orderById(s, orderId));
      }),

    // The demo has no stored photos: each proof is drawn as a sample receipt with its order's amount
    // and reference. A photo the shop said no to shows a short amount, so the reason reads true (T87).
    getProofUrl: ({ slug, path }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const order = s.orders.find((o) => o.proofs.some((p) => p.path === path));
        const proof = order?.proofs.find((p) => p.path === path);
        if (!order || !proof) fail('not_found', 404);
        const total = order.receipt.totals.total;
        return {
          method: words.shop.paymentMethod[order.receipt.paymentMethod],
          amount: proof.status === 'rejected' ? Math.round((total * 0.9) / 100) * 100 : total,
          reference: hasReference(proof.referenceNo) ? proof.referenceNo : '—',
          shopName: s.shop.storefront.info.name,
          at: proof.uploadedAt,
        };
        // The drawing (and its words) load only on the owner's side, never in the storefront bundle.
      }).then(async (receipt) => (await import('./proof-photo')).sampleReceiptUrl(receipt)),

    listChats: ({ slug }) =>
      run('orders', () => {
        const s = requireShop(slug);
        if (scenario().empty || scenario().ordersMode === 'empty') return [];
        const today = manilaDate(now());
        return s.orders
          .filter(
            (o) =>
              (!isFinal(o.receipt.status) || o.businessDate === today) &&
              o.receipt.messages.some((m) => m.from !== 'system'),
          )
          .map((o) => chatSummary(s, o))
          .sort((a, b) => {
            if (a.waitingSince && b.waitingSince)
              return a.waitingSince.localeCompare(b.waitingSince);
            if (a.waitingSince) return -1;
            if (b.waitingSince) return 1;
            return b.last.at.localeCompare(a.last.at);
          })
          .slice(0, 50);
      }),

    markChatSeen: ({ slug, orderId }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const order = orderById(s, orderId);
        const at = now().toISOString();
        seeChat(order, at);
        order.seenAt ??= at;
        persist();
        return chatSummary(s, order);
      }),

    reviewPayment: ({ slug, orderId, approve, rejectReason }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const order = orderById(s, orderId);
        if (order.receipt.paymentStatus !== 'pending') fail('payment_not_pending', 409);
        const proof = [...order.proofs].reverse().find((p) => p.status === 'pending');
        const at = now().toISOString();
        if (approve) {
          // The photo pays the downpayment, or all of it (T195).
          const r = order.receipt;
          const money = { ...r, total: r.totals.total, paidAmount: paidOf(order) };
          const amount = amountDueNow(money);
          addPayment(order, { method: r.paymentMethod, amount, at, photo: true });
          savePaid(order, afterPayment(money, amount, r.paymentMethod));
          if (proof) proof.status = 'approved';
          order.receipt.messages.push({
            id: `${order.id}-paid-${order.proofs.length}`,
            kind: 'status',
            at,
            status: null,
            proof: null,
            text: words.shop.thread.paymentApproved,
            from: 'shop',
            via: 'app',
            seenAt: null,
          });
        } else {
          const reason = rejectReason?.trim();
          if (!reason) fail('invalid_input', 422, { rejectReason: [errorWords('invalid_input')] });
          order.receipt.paymentStatus = 'unpaid';
          if (proof) {
            proof.status = 'rejected';
            proof.rejectReason = reason;
          }
          // Rejecting restarts the unpaid timer.
          order.receipt.expiresAt = addMinutes(at, PAY_MINUTES);
          order.receipt.messages.push({
            id: `${order.id}-rej-${order.proofs.length}`,
            kind: 'status',
            at,
            status: null,
            proof: null,
            text: words.shop.thread.paymentRejected(reason),
            from: 'shop',
            via: 'app',
            seenAt: null,
          });
        }
        // Answering a photo means the shop saw it.
        seeChat(order, at);
        // Keep the thread's proof copies in step with the proof list.
        for (const m of order.receipt.messages) {
          const p = m.proof ? order.proofs.find((x) => x.id === m.proof?.id) : undefined;
          if (p) m.proof = clone(p);
        }
        persist();
        return payment(order);
      }),

    recordPayment: ({ slug, orderId, method, amount }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const order = orderById(s, orderId);
        const total = order.receipt.totals.total;
        const paid = paidOf(order);
        if (order.receipt.paymentStatus === 'paid' || paid >= total) fail('already_paid', 409);
        // A photo that waits is answered first; without one, the owner records any way they saw it paid
        // (T195), all of it or a part.
        if (order.receipt.paymentStatus === 'pending') fail('invalid_transition', 409);
        const add = amount ?? total - paid;
        if (!Number.isInteger(add) || add <= 0 || paid + add > total) fail('invalid_input', 422);
        addPayment(order, { method, amount: add, at: now().toISOString() });
        savePaid(order, afterPayment({ ...order.receipt, total, paidAmount: paid }, add, method));
        persist();
        return payment(order);
      }),

    getOwnerSchedule: ({ slug, lines, orderId }) =>
      run('orders', () => {
        const s = requireShop(slug);
        return ownerScheduleDays(
          s.shop.storefront,
          lines,
          s.shop.catalog.items,
          computeBookings(s, orderId),
          now(),
        );
      }),

    recordGiveBack: ({ slug, orderId }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const order = orderById(s, orderId);
        const { back } = balanceOf({
          total: order.receipt.totals.total,
          paidAmount: paidOf(order),
        });
        if (back <= 0) fail('invalid_input', 422);
        const yes = yesOfDiscount(order, back);
        if (!yes) asksMock.mayGo(s, slug, back);
        giveChange(order, yes);
        persist();
        return payment(order);
      }),

    quoteOwnerOrder: ({ slug, payload, orderId }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const parsed = OwnerOrderPayloadSchema.safeParse(payload);
        if (!parsed.success) fail('invalid_input', 422);
        const editing = orderId ? orderById(s, orderId) : null;
        return OwnerQuoteSchema.parse(ownerQuote(s, parsed.data, editing));
      }),

    createOwnerOrder: async ({ slug, input }) => {
      const tier = input.payload.discount ? await settingsMock.tierNow(slug) : null;
      return run('orders', () => {
        const s = requireShop(slug);
        const parsed = CreateOwnerOrderInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 422);
        const { payload: body, pay, handedOver, clientKey } = parsed.data;
        const again = s.orders.find((o) => o.clientKey === clientKey);
        if (again) return createdOf(again);
        if (handedOver && body.type !== 'walk_in') fail('invalid_input', 422);
        // An unpaid plan pauses New order too, as the API does (T174).
        if (scenario().plan === 'paused') fail('plan_paused', 409);

        const q = ownerQuote(s, body, null);
        failOnQuote(q);
        const who = ownerCustomer(s, body);
        const total = q.total;
        let paidAmount = 0;
        if (pay.kind === 'paid') paidAmount = total;
        if (pay.kind === 'part') {
          const amount = pay.amount ?? 0;
          if (amount <= 0 || amount >= total)
            fail('invalid_input', 422, {
              amount: [orderChangeWords.partInvalid(formatPeso(total))],
            });
          paidAmount = amount;
        }

        const t = now();
        const iso = t.toISOString();
        const card = s.shop.storefront.stampCard;
        const prize = q.voucher ? 0 : q.discount - q.given;
        const redeemed = who.member && prize > 0 ? (q.prize?.uses ?? 0) : 0;
        const { discount } = body;
        const given =
          tier && discount
            ? discountsMock.check(s, tier, discount, q.subtotal - prize, null)
            : null;
        const orderNo = nextOrderNo(s, manilaDate(t));
        const token = makeToken(rng);
        const record = buildOrder(s.shop, {
          id: `${slug}-n-${token.slice(0, 10)}`,
          slug,
          token,
          orderNo,
          placedAt: iso,
          type: body.type,
          status: 'placed',
          paymentStatus: paidStatusFor(total, paidAmount),
          paymentMethod: body.paymentMethod,
          paymentAccountId: body.paymentAccountId,
          lines: body.lines,
          customer: {
            name: who.name,
            phone: who.phone,
            email: who.member ? memberEmail(who.member) : null,
          },
          scheduledAt: body.type === 'walk_in' ? null : body.scheduledAt,
          deliveryAddress: deliveryText(body),
          deliveryFee: q.deliveryFee,
          discount: q.discount,
          rewardTitle: redeemed > 0 ? (q.prize?.title ?? null) : null,
          expiresAt: null,
          note: body.note,
          clientKey,
          isFirstOrder: who.phone !== '' && !s.orders.some((o) => o.customerPhone === who.phone),
          memberEmail: who.member?.email ?? null,
          redeemed,
          stamp:
            who.member && card.status === 'on' && q.subtotal >= card.rule.minOrderTotal
              ? 'pending'
              : 'none',
          byCustomer: false,
          // The owner made it, so it is seen already (no chime, no New dot).
          seenAt: iso,
        });
        record.source = 'owner';
        putVoucher(s, record, q.voucher);
        if (given) {
          putOn(record, given, q.given, iso);
          labelDiscount(record);
          if (discount?.kind === 'pesos' && discount.askId !== null)
            asksMock.becameOrder(s, discount.askId, record.id);
        }
        record.payments = [];
        if (paidAmount > 0)
          addPayment(record, { method: body.paymentMethod, amount: paidAmount, at: iso });
        savePaid(record, {
          paidAmount,
          paymentStatus: record.receipt.paymentStatus,
          downpayment: pay.kind === 'part' ? paidAmount : null,
        });
        record.version = 1;
        record.editedAt = null;
        if (who.member && redeemed > 0) {
          who.member.ledger.push({
            kind: 'used',
            delta: -redeemed,
            unit: unitOf(card),
            reasonCategory: null,
            orderNo,
            at: iso,
          });
        }
        s.orders.push(record);
        if (handedOver) {
          addStatus(record, 'completed', iso);
          awardStamp(s, record, iso);
        }
        persist();
        return createdOf(record);
      });
    },

    editOrder: ({ slug, orderId, input }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const order = orderById(s, orderId);
        const parsed = EditOrderInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 422);
        const block = editBlock(order.receipt);
        if (block) fail(block, 409);
        if ((order.version ?? 1) !== parsed.data.version) fail('order_changed', 409);
        const body = parsed.data.payload;
        // A discount has its own act: an edit only keeps it and works it out again (T231).
        if (body.discount) fail('invalid_input', 422);
        const q = ownerQuote(s, body, order);
        failOnQuote(q);
        const who = ownerCustomer(s, body);
        const r = order.receipt;
        const at = now().toISOString();
        const paid = paidOf(order);
        const beforeLines = r.lines.map((l) => ({ ...l }));
        const beforeTotal = r.totals.total;

        r.lines = receiptLines(s.shop, body.lines);
        r.totals = {
          subtotal: q.subtotal,
          discount: q.discount,
          deliveryFee: q.deliveryFee,
          total: q.total,
        };
        resizeGiven(order, q.given, at);
        if (order.voucher) showVoucher(order, { ...order.voucher, amount: q.voucher?.amount ?? 0 });
        labelDiscount(order);
        const keptAddress = keepsAddress(order, body) ? r.deliveryAddress : deliveryText(body);
        r.type = body.type;
        r.customerName = who.name;
        r.note = body.note;
        r.deliveryAddress = keptAddress;
        const scheduledAt = body.type === 'walk_in' ? null : body.scheduledAt;
        const times = editedDueTimes({
          was: r,
          scheduledAt,
          prepMinutes: s.shop.storefront.prepMinutes ?? 20,
          now: now(),
        });
        r.scheduledAt = scheduledAt;
        r.dueAt = times.dueAt;
        r.startBy = times.startBy;
        // Money already in keeps the way it was paid.
        if (paid === 0) r.paymentMethod = body.paymentMethod;
        savePaid(order, {
          paidAmount: paid,
          paymentStatus: r.paymentStatus === 'refunded' ? 'refunded' : paidStatusFor(q.total, paid),
          downpayment: keptDownpayment(r.downpayment, q.total),
        });
        order.customerPhone = who.phone;
        order.customerEmail = who.member ? memberEmail(who.member) : null;
        if ((order.memberEmail ?? null) !== (who.member?.email ?? null)) {
          // Another member (or a guest now): the stamp follows the member on the order.
          order.memberEmail = who.member?.email ?? null;
        }
        const card = s.shop.storefront.stampCard;
        if (order.stamp === 'pending' || order.stamp === 'none') {
          order.stamp =
            who.member && card.status === 'on' && q.subtotal >= card.rule.minOrderTotal
              ? 'pending'
              : 'none';
        }
        // Lines the edit leaves as they were stay ticked in the kitchen (T228).
        order.made = keptTicks(
          beforeLines.map((l, i) => ({ ...l, made: order.made?.[i] ?? null })),
          r.lines,
          r.status === 'ready' ? (r.events.at(-1)?.at ?? r.placedAt) : null,
        );
        order.version = (order.version ?? 1) + 1;
        order.editedAt = at;
        logOrderChange(s, order, beforeTotal, q.total, at);
        r.messages.push({
          id: `${order.id}-changed-${order.version}`,
          kind: 'changed',
          at,
          status: null,
          proof: null,
          text: orderChangeWords.changedLine(
            changeSummary(beforeLines, r.lines),
            formatPeso(q.total),
          ),
          from: 'shop',
          via: 'app',
          seenAt: null,
        });
        persist();
        return ownerOrder(s, order);
      }),

    setDiscount: async ({ slug, orderId, input }) => {
      const tier = await settingsMock.tierNow(slug);
      return run('orders', () => {
        const s = requireShop(slug);
        const order = orderById(s, orderId);
        const answer = discountsMock.set(s, tier, order, input);
        persist();
        return answer;
      });
    },

    advanceOrder: ({ slug, orderId, toStatus, trackingUrl }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const order = orderById(s, orderId);
        stepTo(s, order, toStatus);
        if (trackingUrl) order.receipt.trackingUrl = trackingUrl;
        persist();
        return ownerOrder(s, order);
      }),

    recallOrder: ({ slug, orderId }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const order = orderById(s, orderId);
        stepBack(order);
        persist();
        return ownerOrder(s, order);
      }),

    getRescheduleSchedule: ({ slug, orderId }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const order = orderById(s, orderId);
        return ownerScheduleDays(
          s.shop.storefront,
          order.receipt.lines,
          s.shop.catalog.items,
          computeBookings(s, order.id),
          now(),
        );
      }),

    rescheduleOrder: ({ slug, orderId, scheduledAt, override }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const order = orderById(s, orderId);
        if (!canReschedule(order.receipt)) {
          fail('reschedule_not_allowed', 409);
        }
        const date = manilaDate(scheduledAt);
        const intervals = intervalsForDate(s.shop.storefront, date);
        const isClosure = s.shop.storefront.closures.some((c) => c.date === date);
        if (isClosure || intervals.length === 0) {
          fail('reschedule_not_allowed', 409, {
            scheduledAt: ['Shop is closed on that day'],
          });
        }
        const slotTime = new Date(scheduledAt).getTime();
        const inside = intervals.some(
          (inv) => slotTime >= inv.start.getTime() && slotTime < inv.end.getTime(),
        );
        if (!inside) {
          fail('reschedule_not_allowed', 409, {
            scheduledAt: ['Time is outside opening hours'],
          });
        }
        if (!override) {
          // The owner's window: any open day in the next 60, not the customers' days ahead (T86).
          const sched = ownerScheduleDays(
            s.shop.storefront,
            order.receipt.lines,
            s.shop.catalog.items,
            computeBookings(s, order.id),
            now(),
          );
          const day = sched.days.find((d) => d.date === date);
          const slot = day?.slots.find((sl) => sl.at === scheduledAt);
          // An item that needs more notice is its own reason, not a full time (T85).
          if (day?.state === 'too_soon') fail('notice_too_short', 409);
          if (!day || day.state !== 'open' || !slot || slot.state !== 'open') {
            fail('slot_full', 409);
          }
        }
        const times = dueTimes({
          placedAt: order.receipt.placedAt,
          scheduledAt,
          prepMinutes: s.shop.storefront.prepMinutes ?? 20,
        });
        order.receipt.scheduledAt = scheduledAt;
        order.receipt.dueAt = times.dueAt;
        order.receipt.startBy = times.startBy;
        const formattedDate = `${formatManila(scheduledAt, 'day')} ${formatClock(scheduledAt)}`;
        order.receipt.messages.push({
          id: `${order.id}-schedule-${Date.now()}`,
          kind: 'schedule',
          at: now().toISOString(),
          status: null,
          proof: null,
          text: words.receipt.thread.scheduleChanged(formattedDate),
          from: 'shop',
          via: 'app',
          seenAt: null,
        });
        persist();
        return ownerOrder(s, order);
      }),

    saveOwnerNote: ({ slug, orderId, note }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const order = orderById(s, orderId);
        order.ownerNote = note ? note.trim().slice(0, 300) : null;
        persist();
        return ownerOrder(s, order);
      }),

    cancelOrder: ({ slug, orderId, reason, itemsGone }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const order = orderById(s, orderId);
        const r = order.receipt;
        if (!canCancel(r.status)) fail('invalid_transition', 409);
        const why = reason.trim();
        if (!why) fail('invalid_input', 422, { reason: [errorWords('invalid_input')] });
        asksMock.mayGo(s, slug, paidOf(order));
        if (itemsGone)
          order.itemsGone = r.status === 'placed' || r.status === 'preparing' ? 'made' : 'all';
        cancelNow(s, order, why, { yes: null });
        persist();
        return ownerOrder(s, order);
      }),

    saveDeliveryInfo: ({ slug, orderId, provider, trackingUrl, riderName, riderPhone }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const order = orderById(s, orderId);
        const r = order.receipt;
        if (r.type !== 'delivery') fail('invalid_transition', 409);
        const at = now().toISOString();
        const was = {
          name: r.rider?.name ?? null,
          phone: r.rider?.phone ?? null,
          provider: r.rider?.provider ?? null,
          trackingUrl: r.trackingUrl,
        };
        const next = deliveryInfoChange(was, { riderName, riderPhone, provider, trackingUrl });
        if (!next) fail('invalid_input', 422);
        r.rider = next.name
          ? { name: next.name, phone: next.phone, provider: next.provider }
          : null;
        r.trackingUrl = next.trackingUrl === null ? null : z.url().parse(next.trackingUrl);
        if (next.name && next.name !== was.name) {
          r.messages.push({
            id: `${order.id}-rider-${r.messages.length}`,
            kind: 'rider',
            at,
            status: null,
            proof: null,
            text: words.shop.thread.rider(next.name),
            from: 'shop',
            via: 'app',
            seenAt: null,
          });
        }
        if (next.trackingUrl && next.trackingUrl !== was.trackingUrl) {
          r.messages.push({
            id: `${order.id}-track-${r.messages.length}`,
            kind: 'tracking',
            at,
            status: null,
            proof: null,
            text: words.shop.thread.tracking,
            from: 'shop',
            via: 'app',
            seenAt: null,
          });
        }
        persist();
        return ownerOrder(s, order);
      }),

    getBookingRules: ({ slug }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const sf = s.shop.storefront;
        return BookingRulesSchema.parse({
          daysAhead: sf.daysAhead ?? 3,
          slotMinutes: sf.slotMinutes ?? 30,
          ordersPerSlot: sf.ordersPerSlot ?? null,
          prepMinutes: sf.prepMinutes ?? 20,
          takeOrdersWhileClosed: sf.takeOrdersWhileClosed ?? false,
        });
      }),

    saveBookingRules: ({ slug, rules }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const parsed = BookingRulesSchema.parse(rules);
        s.shop.storefront.daysAhead = parsed.daysAhead;
        s.shop.storefront.slotMinutes = parsed.slotMinutes;
        s.shop.storefront.ordersPerSlot = parsed.ordersPerSlot;
        s.shop.storefront.prepMinutes = parsed.prepMinutes;
        s.shop.storefront.takeOrdersWhileClosed = parsed.takeOrdersWhileClosed;
        persist();
        return parsed;
      }),

    setPause: ({ slug, mode }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const t = now();
        logPause(s, pauseLog(mode, s.shop.storefront.pause, t), t.toISOString());
        switch (mode) {
          case 'busy_15':
            s.shop.storefront.pause.paused = false;
            s.shop.storefront.pause.busyUntil = addMinutes(t.toISOString(), 15);
            break;
          case 'busy_30':
            s.shop.storefront.pause.paused = false;
            s.shop.storefront.pause.busyUntil = addMinutes(t.toISOString(), 30);
            break;
          case 'pause':
            s.shop.storefront.pause.paused = true;
            s.shop.storefront.pause.busyUntil = null;
            break;
          case 'resume':
            s.shop.storefront.pause.paused = false;
            s.shop.storefront.pause.busyUntil = null;
            break;
        }
        persist();
        return OpenStateSchema.parse(openState(s.shop.storefront, t));
      }),
  };

  const ownerAiSetup: DataAdapters['ownerAiSetup'] = {
    readSetup: async () => {
      const slug = await resolveOwnerShopSlug();
      return run('orders', () => {
        // Only the founder helping a shop reads with AI (T254), as the API refuses everyone else.
        if (!helping()) fail('not_allowed', 403);
        const s = requireShop(slug);
        return AiReadingSchema.parse(sampleReading(s.shop.storefront.info.kind));
      });
    },
  };

  const ownerSamples: DataAdapters['ownerSamples'] = {
    applySamplePack: ({ slug, packSlug }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const pack = packFor(packSlug, true);
        if (!pack) fail('not_found', 404);
        const { variantTemplates, ...catalog } = clone(pack.catalog);
        s.shop.catalog = catalog;
        // The shop keeps its own variants and gains the pack's that it does not have yet.
        const own = s.variantTemplates ?? [];
        s.variantTemplates = [
          ...own,
          ...variantTemplates.filter((t) => !own.some((o) => o.id === t.id)),
        ];
        s.shop.storefront.look = {
          ...clone(pack.storefront.look),
          brandColor: s.shop.storefront.look.brandColor,
        };
        s.shop.storefront.stampCard = clone(pack.storefront.stampCard);
        return publicShop(s);
      }),

    // Removes every sample: the shop then looks like test-blank (tested).
    clearSamples: ({ slug }) =>
      run('orders', () => {
        const s = requireShop(slug);
        const items = s.shop.catalog.items.filter((i) => !i.sample);
        const usedCategories = new Set(items.map((i) => i.categoryId));
        const usedGroups = new Set(items.flatMap((i) => i.optionGroupIds));
        s.shop.catalog = {
          items,
          categories: s.shop.catalog.categories.filter((c) => usedCategories.has(c.id)),
          optionGroups: s.shop.catalog.optionGroups.filter((g) => usedGroups.has(g.id)),
        };
        // Defaults stay; sample variants go unless a remaining item still links them.
        const linked = new Set(items.flatMap((i) => i.axes.map((a) => a.templateId)));
        s.variantTemplates = (s.variantTemplates ?? []).filter(
          (t) => !t.sample || linked.has(t.id),
        );
        s.shop.storefront.info.logo = null;
        s.shop.storefront.info.tagline = null;
        s.shop.storefront.info.about = null;
        s.shop.storefront.look.banners = [];
        s.shop.storefront.look.cover = null;
        s.shop.storefront.look.announcement = null;
        s.shop.storefront.stampCard.status = 'off';
        return publicShop(s);
      }),
  };

  /** What is given away, as a prize or with a voucher: it stays on the menu. */
  function giftsOf(s: ShopState) {
    return [...prizeSizes(s.shop.storefront.stampCard), ...voucherGifts(s)];
  }

  function isRewardItem(s: ShopState, itemId: string): boolean {
    return giftsOf(s).some((p) => p.itemId === itemId);
  }

  const ownerCatalog: DataAdapters['ownerCatalog'] = {
    listCategories: async () => {
      const slug = await resolveOwnerShopSlug();
      return run('catalog', () => {
        const s = requireShop(slug);
        // The dev Empty switch shows the first-run screens (decision T45).
        return s.shop.catalog.categories
          .filter((c) => shownIn(c.id))
          .map((c) => CategorySchema.parse(c))
          .sort((a, b) => a.sort - b.sort);
      });
    },

    saveCategory: async (input) => {
      const slug = await resolveOwnerShopSlug();
      const draft = CategoryDraftSchema.parse(input);
      return run('catalog', () => {
        const s = requireShop(slug);
        if (draft.id) {
          const existing = s.shop.catalog.categories.find((c) => c.id === draft.id);
          if (!existing) fail('not_found', 404);
          existing.name = draft.name;
          existing.icon = draft.icon;
          return CategorySchema.parse(existing);
        }
        const maxSort = s.shop.catalog.categories.reduce((m, c) => Math.max(m, c.sort), -1);
        const newCat = {
          id: `cat_${Math.random().toString(36).slice(2, 9)}`,
          name: draft.name,
          icon: draft.icon,
          sort: maxSort + 1,
        };
        made.add(newCat.id);
        s.shop.catalog.categories.push(newCat);
        return CategorySchema.parse(newCat);
      });
    },

    removeCategory: async ({ id }) => {
      const slug = await resolveOwnerShopSlug();
      return run('catalog', () => {
        const s = requireShop(slug);
        const hasItems = s.shop.catalog.items.some((i) => i.categoryId === id);
        if (hasItems) {
          fail('category_not_empty', 400);
        }
        s.shop.catalog.categories = s.shop.catalog.categories.filter((c) => c.id !== id);
      });
    },

    listItems: async () => {
      const slug = await resolveOwnerShopSlug();
      return run('catalog', () => {
        const s = requireShop(slug);
        // The dev Empty switch shows the first-run screens (decision T45).
        return s.shop.catalog.items
          .filter((i) => shownIn(i.id))
          .map((item) => {
            const hasOrders = s.orders.some((o) =>
              o.receipt.lines.some((l) => l.itemId === item.id),
            );
            return OwnerItemSchema.parse({ ...item, hasOrders });
          });
      });
    },

    saveItem: async ({ id, draft }) => {
      const slug = await resolveOwnerShopSlug();
      const parsed = ItemDraftSchema.parse(draft);
      return runMenu(slug, (s) => {
        const gifts = giftsOf(s).filter((p) => p.itemId === id);
        if (gifts.length > 0) {
          if (gifts.some((p) => !parsed.variants.some((v) => v.id === p.variantId))) {
            fail('variant_is_reward', 400);
          }
          if (parsed.status !== 'active') fail('item_is_reward', 409);
        }
        for (const axis of parsed.axes) {
          if (axis.templateId) {
            const tmpl = s.variantTemplates?.find((t) => t.id === axis.templateId);
            if (!tmpl || !isInSync(axis, tmpl)) fail('invalid_input', 400);
          }
        }
        // The server owns every price: base + option changes, or the special price.
        const priced = buildVersions(parsed.axes, parsed.variants, parsed.basePrice);
        if (id) {
          const existing = s.shop.catalog.items.find((i) => i.id === id);
          if (!existing) fail('not_found', 404);
          const hasOrders = s.orders.some((o) => o.receipt.lines.some((l) => l.itemId === id));
          existing.name = parsed.name;
          existing.description = parsed.description;
          existing.categoryId = parsed.categoryId;
          existing.photos = parsed.photos;
          existing.basePrice = parsed.basePrice;
          existing.axes = parsed.axes;
          existing.variants = priced;
          existing.optionGroupIds = parsed.optionGroupIds;
          existing.pairingIds = parsed.pairingIds;
          existing.featured = parsed.featured;
          existing.isNew = parsed.isNew;
          existing.status = parsed.status;
          return OwnerItemSchema.parse({ ...existing, hasOrders });
        }
        const newItemId = `item_${Math.random().toString(36).slice(2, 9)}`;
        const variants = priced.map((v, i) => ({
          ...v,
          id: v.id ? v.id : `${newItemId}_var_${i + 1}`,
        }));
        const newItem = {
          id: newItemId,
          categoryId: parsed.categoryId,
          name: parsed.name,
          description: parsed.description,
          photos: parsed.photos,
          basePrice: parsed.basePrice,
          axes: parsed.axes,
          variants,
          optionGroupIds: parsed.optionGroupIds,
          pairingIds: parsed.pairingIds,
          featured: parsed.featured,
          isNew: parsed.isNew,
          noticeDays: parsed.noticeDays,
          dailyLimit: parsed.dailyLimit,
          status: parsed.status,
          sample: false,
        };
        made.add(newItem.id);
        s.shop.catalog.items.push(newItem);
        return OwnerItemSchema.parse({ ...newItem, hasOrders: false });
      });
    },

    removeItem: async ({ id }) => {
      const slug = await resolveOwnerShopSlug();
      return run('catalog', () => {
        const s = requireShop(slug);
        const item = s.shop.catalog.items.find((i) => i.id === id);
        if (!item) fail('not_found', 404);
        const hasOrders = s.orders.some((o) => o.receipt.lines.some((l) => l.itemId === id));
        if (hasOrders) {
          fail('item_has_orders', 400);
        }
        if (isRewardItem(s, id)) fail('item_is_reward', 409);
        s.shop.catalog.items = s.shop.catalog.items.filter((i) => i.id !== id);
      });
    },

    setItemStatus: async ({ id, status }) => {
      const slug = await resolveOwnerShopSlug();
      return run('catalog', () => {
        const s = requireShop(slug);
        const item = s.shop.catalog.items.find((i) => i.id === id);
        if (!item) fail('not_found', 404);
        // The prize item can't be hidden or archived while it is the prize (M10).
        if (status !== 'active' && isRewardItem(s, id)) fail('item_is_reward', 409);
        const hasOrders = s.orders.some((o) => o.receipt.lines.some((l) => l.itemId === id));
        item.status = status;
        return OwnerItemSchema.parse({ ...item, hasOrders });
      });
    },

    setSoldOut: async ({ variantId, availability, soldOutUntil }) => {
      const slug = await resolveOwnerShopSlug();
      return runMenu(slug, (s) => {
        const item = s.shop.catalog.items.find((i) => i.variants.some((v) => v.id === variantId));
        if (!item) fail('not_found', 404);
        const variant = item.variants.find((v) => v.id === variantId);
        if (!variant) fail('not_found', 404);
        variant.availability = availability;
        variant.soldOutUntil =
          soldOutUntil ??
          (availability === 'sold_out_today' ? soldOutTodayUntil(s.shop.storefront, now()) : null);
        const hasOrders = s.orders.some((o) => o.receipt.lines.some((l) => l.itemId === item.id));
        return OwnerItemSchema.parse({ ...item, hasOrders });
      });
    },

    listOptionGroups: async () => {
      const slug = await resolveOwnerShopSlug();
      return run('catalog', () => {
        const s = requireShop(slug);
        // The dev Empty switch shows the first-run screens (decision T45).
        return s.shop.catalog.optionGroups
          .filter((g) => shownIn(g.id))
          .map((group) => {
            const usedBy = s.shop.catalog.items.filter((i) =>
              i.optionGroupIds.includes(group.id),
            ).length;
            return OwnerOptionGroupSchema.parse({ ...group, usedBy });
          });
      });
    },

    saveOptionGroup: async (input) => {
      const slug = await resolveOwnerShopSlug();
      const parsed = OptionGroupDraftSchema.parse(input);
      return runMenu(slug, (s) => {
        const options = parsed.options.map((opt, i) => ({
          ...opt,
          id: opt.id ?? `opt_${Math.random().toString(36).slice(2, 9)}_${i}`,
        }));
        if (parsed.id) {
          const existing = s.shop.catalog.optionGroups.find((g) => g.id === parsed.id);
          if (!existing) fail('not_found', 404);
          existing.name = parsed.name;
          existing.min = parsed.min;
          existing.max = parsed.max;
          existing.options = options;
          const usedBy = s.shop.catalog.items.filter((i) =>
            i.optionGroupIds.includes(parsed.id!),
          ).length;
          return OwnerOptionGroupSchema.parse({ ...existing, usedBy });
        }
        const newGroup = {
          id: `grp_${Math.random().toString(36).slice(2, 9)}`,
          name: parsed.name,
          min: parsed.min,
          max: parsed.max,
          options,
        };
        made.add(newGroup.id);
        s.shop.catalog.optionGroups.push(newGroup);
        return OwnerOptionGroupSchema.parse({ ...newGroup, usedBy: 0 });
      });
    },

    removeOptionGroup: async ({ id }) => {
      const slug = await resolveOwnerShopSlug();
      return run('catalog', () => {
        const s = requireShop(slug);
        const place = s.shop.catalog.optionGroups.findIndex((g) => g.id === id);
        const set = s.shop.catalog.optionGroups[place];
        if (!set) fail('not_found', 404);
        keepDeleted(s, {
          kind: 'add_on',
          set,
          items: s.shop.catalog.items.flatMap((i) => {
            const sort = i.optionGroupIds.indexOf(id);
            return sort < 0 ? [] : [{ id: i.id, sort }];
          }),
          place,
          deletedAt: now().toISOString(),
        });
        for (const item of s.shop.catalog.items) {
          item.optionGroupIds = item.optionGroupIds.filter((gid) => gid !== id);
        }
        s.shop.catalog.optionGroups = s.shop.catalog.optionGroups.filter((g) => g.id !== id);
      });
    },

    listVariantTemplates: async () => {
      const slug = await resolveOwnerShopSlug();
      return run('catalog', () => {
        const s = requireShop(slug);
        return templatesOf(s)
          .filter((t) => shownIn(t.id))
          .map((t) => ownerTemplate(s, t));
      });
    },

    saveVariantTemplate: async (input) => {
      const slug = await resolveOwnerShopSlug();
      const { draft, applyToItems } = SaveVariantTemplateInputSchema.parse(input);
      return run('catalog', () => {
        const s = requireShop(slug);
        const templates = templatesOf(s);
        const options = draft.options.map((opt) => ({
          id: opt.id ?? newId('opt'),
          name: opt.name,
        }));
        const result: SaveVariantTemplateResult = {
          template: { id: '', name: '', options: [], sample: false, usedBy: 0 },
          updatedItemIds: [],
          unlinkedItemIds: [],
          skippedItemIds: [],
          soldOutItemIds: [],
        };

        if (!draft.id) {
          if (templates.length >= VARIANT_LIMITS.templates) fail('invalid_input', 400);
          const created: VariantTemplate = {
            id: newId('vt'),
            name: draft.name,
            options,
            sample: false,
          };
          made.add(created.id);
          templates.push(created);
          return SaveVariantTemplateResultSchema.parse({
            ...result,
            template: ownerTemplate(s, created),
          });
        }

        const index = templates.findIndex((t) => t.id === draft.id);
        const before = templates[index];
        if (!before) fail('not_found', 404);
        const after: VariantTemplate = {
          id: before.id,
          name: draft.name,
          options,
          sample: before.sample,
        };
        const mode = applyToItems ? 'update' : 'keep';

        // Work on copies first, so a blocked prize leaves every item as it was.
        const nextItems = s.shop.catalog.items.map((item) => {
          const applied = applyTemplateToItem(item, before, after, mode);
          if (applied.outcome === 'updated') result.updatedItemIds.push(item.id);
          if (applied.outcome === 'unlinked') result.unlinkedItemIds.push(item.id);
          if (applied.outcome === 'skipped') result.skippedItemIds.push(item.id);
          if (applied.soldOut) result.soldOutItemIds.push(item.id);
          return applied.item;
        });
        for (const gift of giftsOf(s)) {
          const prizeItem = nextItems.find((i) => i.id === gift.itemId);
          if (prizeItem && !prizeItem.variants.some((v) => v.id === gift.variantId)) {
            fail('variant_is_reward', 400);
          }
        }
        s.shop.catalog.items = nextItems;
        templates[index] = after;
        return SaveVariantTemplateResultSchema.parse({
          ...result,
          template: ownerTemplate(s, after),
        });
      });
    },

    removeVariantTemplate: async ({ id }) => {
      const slug = await resolveOwnerShopSlug();
      return run('catalog', () => {
        const s = requireShop(slug);
        const templates = templatesOf(s);
        const place = templates.findIndex((t) => t.id === id);
        const set = templates[place];
        if (!set) fail('not_found', 404);
        const unlinkedItemIds: string[] = [];
        for (const item of s.shop.catalog.items) {
          if (!item.axes.some((a) => a.templateId === id)) continue;
          item.axes = item.axes.map((a) => (a.templateId === id ? unlinkChoice(a) : a));
          unlinkedItemIds.push(item.id);
        }
        s.variantTemplates = templates.filter((t) => t.id !== id);
        keepDeleted(s, {
          kind: 'variant',
          set,
          items: unlinkedItemIds.map((itemId) => ({ id: itemId })),
          place,
          deletedAt: now().toISOString(),
        });
        return RemoveVariantTemplateResultSchema.parse({ unlinkedItemIds });
      });
    },

    listDeletedSets: async () => {
      const slug = await resolveOwnerShopSlug();
      return run('catalog', () => listDeleted(requireShop(slug), now().getTime()));
    },

    putBackSet: async ({ id }) => {
      const slug = await resolveOwnerShopSlug();
      return run('catalog', () => {
        const s = requireShop(slug);
        const templates = templatesOf(s);
        const back = putBackDeleted(s, templates, id, now().getTime());
        if (!back) fail('not_found', 404);
        made.add(id);
        return back;
      });
    },

    saveSortOrder: async (input) => {
      const slug = await resolveOwnerShopSlug();
      const { kind, ids } = SortOrderInputSchema.parse(input);
      return run('catalog', () => {
        const s = requireShop(slug);
        if (kind === 'category') {
          const catMap = new Map(s.shop.catalog.categories.map((c) => [c.id, c]));
          const sorted: typeof s.shop.catalog.categories = [];
          ids.forEach((id, idx) => {
            const cat = catMap.get(id);
            if (cat) {
              cat.sort = idx;
              sorted.push(cat);
              catMap.delete(id);
            }
          });
          let curSort = sorted.length;
          for (const rem of catMap.values()) {
            rem.sort = curSort++;
            sorted.push(rem);
          }
          s.shop.catalog.categories = sorted;
        } else if (kind === 'item') {
          const itemMap = new Map(s.shop.catalog.items.map((i) => [i.id, i]));
          const sorted: typeof s.shop.catalog.items = [];
          for (const id of ids) {
            const item = itemMap.get(id);
            if (item) {
              sorted.push(item);
              itemMap.delete(id);
            }
          }
          for (const rem of itemMap.values()) {
            sorted.push(rem);
          }
          s.shop.catalog.items = sorted;
        }
      });
    },

    // Bulk menu actions (Q7, T117): every item is checked first, so a refusal changes nothing.
    bulkItems: async (input) => {
      const slug = await resolveOwnerShopSlug();
      const parsed = BulkItemsInputSchema.parse(input);
      return runMenu(slug, (s) => {
        const items = s.shop.catalog.items;
        if (parsed.action === 'soldOut') {
          const targets = parsed.variants.map((change) => {
            const item = items.find((i) => i.variants.some((v) => v.id === change.variantId));
            const variant = item?.variants.find((v) => v.id === change.variantId);
            if (!item || !variant) fail('not_found', 404);
            return { item, variant, change };
          });
          for (const { variant, change } of targets) {
            variant.availability = change.availability;
            variant.soldOutUntil =
              change.availability === 'sold_out_today'
                ? (change.soldOutUntil ?? soldOutTodayUntil(s.shop.storefront, now()))
                : null;
          }
          return { count: new Set(targets.map((t) => t.item.id)).size };
        }
        const picked = [...new Set(parsed.ids)].map((id) => {
          const item = items.find((i) => i.id === id);
          if (!item) fail('not_found', 404);
          return item;
        });
        if (parsed.action === 'status') {
          if (parsed.status !== 'active' && picked.some((i) => isRewardItem(s, i.id)))
            fail('item_is_reward', 409);
          for (const item of picked) item.status = parsed.status;
          return { count: picked.length };
        }
        if (!s.shop.catalog.categories.some((c) => c.id === parsed.categoryId))
          fail('not_found', 404);
        for (const item of picked) item.categoryId = parsed.categoryId;
        return { count: picked.length };
      });
    },
  };

  // Uploads (T116): the same two steps as NestJS. The pretend address takes no file; confirm answers the path.
  const pendingUploads = new Map<string, { path: string; bytes: number }>();
  const uploads: DataAdapters['uploads'] = {
    createUploadUrl: async ({ kind, bytes }) => {
      UploadKindEnum.parse(kind);
      // NestJS checks the shop's storage before it signs an upload (T66).
      await settingsMock.reserveUpload(kind, bytes);
      return run('catalog', () => {
        const uploadId = `upload-${makeToken(rng).slice(0, 10)}`;
        const path = `uploads/${kind}/${Date.now()}-${makeToken(rng).slice(0, 6)}.webp`;
        pendingUploads.set(uploadId, { path, bytes: bytes ?? 0 });
        return UploadResultSchema.parse({ id: uploadId, uploadUrl: `mock://upload/${path}`, path });
      });
    },
    confirmUpload: async ({ id: uploadId }) =>
      run('catalog', () => {
        const pending = pendingUploads.get(uploadId);
        if (!pending) fail('not_found', 404);
        pendingUploads.delete(uploadId);
        return ConfirmUploadResultSchema.parse({ ref: pending.path, bytes: pending.bytes });
      }),
  };

  // Owner Members (decisions T57 to T60). The shop comes from the owner's login, like the catalog.
  async function ownerShop(): Promise<string> {
    return resolveOwnerShopSlug();
  }

  function membersShop(slug: string): ShopState {
    const s = requireShop(slug);
    if (scenario().empty) {
      s.members = [];
      s.archive = [];
    }
    return s;
  }

  function personById(s: ShopState, customerId: string): Person {
    const person = peopleOf(s).find((p) => p.id === customerId);
    if (!person) fail('not_found', 404);
    return person;
  }

  function memberById(s: ShopState, customerId: string): MemberRecord {
    const member = s.members.find((m) => memberId(m) === customerId);
    if (!member) fail('not_found', 404);
    return member;
  }

  function detailOf(s: ShopState, member: MemberRecord) {
    return memberDetail(s, personById(s, memberId(member)), now());
  }

  function cardOf(s: ShopState) {
    return StampCardSettingsSchema.parse(s.shop.storefront.stampCard);
  }

  function counterChange(s: ShopState, member: MemberRecord, entry: StoredLedgerEntry) {
    const index = member.ledger.indexOf(entry);
    return CounterChangeSchema.parse({
      member: detailOf(s, member),
      entryId: entryIdOf(member, entry, index),
      undoUntil: new Date(new Date(entry.at).getTime() + UNDO_SECONDS * 1000).toISOString(),
    });
  }

  function claimById(s: ShopState, claimId: string): { member: MemberRecord; claim: StoredClaim } {
    for (const member of s.members) {
      const claim = member.claims.find((c) => claimIdOf(member, c) === claimId);
      if (claim) return { member, claim };
    }
    fail('not_found', 404);
  }

  function capCheck(member: MemberRecord): void {
    if (changesLeftToday(counterEntries(member), now()) <= 0) fail('stamp_cap_reached', 429);
  }

  /** A prize handed over at once at the counter, or a claim for later; both hold a piece (D8). */
  function newClaim(s: ShopState, member: MemberRecord, at: string, given: boolean): StoredClaim {
    const card = s.shop.storefront.stampCard;
    if (card.reward.quantityLeft !== null && card.reward.quantityLeft <= 0)
      fail('reward_all_claimed', 409);
    if (card.reward.onePerCustomer && member.claims.some((c) => c.status !== 'cancelled'))
      fail('reward_unavailable', 409);
    if (card.reward.quantityLeft !== null) card.reward.quantityLeft -= 1;
    const code = `${s.shop.storefront.slug.slice(0, 2).toUpperCase()}-${makeToken(rng).slice(0, 6).toUpperCase()}`;
    const claim: StoredClaim = {
      id: newId('claim'),
      code,
      status: given ? 'given' : 'pending',
      qrUrl: memberQrUrl(code),
      title: card.reward.title,
      createdAt: at,
      givenAt: given ? at : null,
      cancelledAt: null,
      cancelReason: null,
    };
    member.claims.push(claim);
    return claim;
  }

  const ownerMembers: DataAdapters['ownerMembers'] = {
    getStampCard: async () => {
      const slug = await ownerShop();
      return run('members', () => cardOf(requireShop(slug)));
    },

    previewStampCardChange: async (input) => {
      const slug = await ownerShop();
      const next = StampCardSettingsSchema.parse(input);
      return run('members', () => {
        const s = membersShop(slug);
        const card = s.shop.storefront.stampCard;
        const impact = stampImpact(
          s.members.map((m) => memberBalance(m)),
          card.rule.stampsNeeded,
          next.rule.stampsNeeded,
        );
        return StampCardImpactSchema.parse({
          ...impact,
          pendingClaims: s.members.flatMap((m) => m.claims).filter((c) => c.status === 'pending')
            .length,
        });
      });
    },

    saveStampCard: async (input) => {
      const slug = await ownerShop();
      const parsed = StampCardSettingsSchema.safeParse(input);
      if (!parsed.success) fail('invalid_input', 422);
      const next = parsed.data;
      return run('members', () => {
        const s = requireShop(slug);
        const card = s.shop.storefront.stampCard;
        if (next.reward.kind === 'free_item') {
          const item = s.shop.catalog.items.find((i) => i.id === next.reward.itemId);
          if (
            !item ||
            item.status !== 'active' ||
            !item.variants.some((v) => v.id === next.reward.variantId)
          )
            fail('item_unavailable', 409);
        }
        // Pieces can be added, never set below what claims already hold (M7). Only custom prizes have pieces.
        const held =
          card.reward.quantityTotal !== null && card.reward.quantityLeft !== null
            ? card.reward.quantityTotal - card.reward.quantityLeft
            : 0;
        const total = next.reward.kind === 'custom' ? next.reward.quantityTotal : null;
        if (total !== null && total < held)
          fail('invalid_input', 422, { quantityTotal: [membersWords.piecesBelowHeld(held)] });
        s.shop.storefront.stampCard = {
          status: next.status,
          rule: next.rule,
          reward: {
            ...next.reward,
            quantityTotal: total,
            quantityLeft: total === null ? null : total - held,
          },
          points: card.points ?? null,
        };
        persist();
        return cardOf(s);
      });
    },

    savePoints: async (input) => {
      const slug = await ownerShop();
      const parsed = PointsDraftSchema.safeParse(input);
      if (!parsed.success) fail('invalid_input', 422);
      const draft = parsed.data;
      return run('members', () => {
        const s = membersShop(slug);
        savePoints(s, draft, now().toISOString(), fail);
        persist();
        return cardOf(s);
      });
    },

    backToStamps: async () => {
      const slug = await ownerShop();
      return run('members', () => {
        const s = membersShop(slug);
        backToStamps(s, now().toISOString());
        persist();
        return cardOf(s);
      });
    },

    setStampCardStatus: async ({ status }) => {
      const slug = await ownerShop();
      return run('members', () => {
        const s = requireShop(slug);
        s.shop.storefront.stampCard.status = StampCardStatusEnum.parse(status);
        persist();
        return cardOf(s);
      });
    },

    getMembersOverview: async () => {
      const slug = await ownerShop();
      return run('members', () => {
        const s = membersShop(slug);
        const t = now();
        return overview(s, peopleOf(s), t);
      });
    },

    listCustomers: async (input) => {
      const slug = await ownerShop();
      const parsed = ListCustomersInputSchema.parse(input);
      return run('members', () => {
        const s = membersShop(slug);
        const t = now();
        return listPage(
          s.shop.storefront.stampCard,
          peopleOf(s).map((p) => customerRow(s, p, t)),
          parsed,
        );
      });
    },

    getMember: async ({ customerId }) => {
      const slug = await ownerShop();
      return run('members', () => {
        const s = membersShop(slug);
        return memberDetail(s, personById(s, customerId), now());
      });
    },

    findMember: async ({ code }) => {
      const slug = await ownerShop();
      return run('members', () => {
        const s = membersShop(slug);
        const typed = normaliseMemberCode(code);
        // A prize code opens its member with the claim to give (M13); a member code matches exactly (D7).
        for (const member of s.members) {
          const claim = member.claims.find((c) => normaliseMemberCode(c.code) === typed);
          if (claim)
            return FoundMemberSchema.parse({
              customerId: memberId(member),
              claimId: claim.status === 'pending' ? claimIdOf(member, claim) : null,
            });
        }
        const member = s.members.find((m) => memberCodeMatches(m.memberCode, code));
        if (!member) fail('not_found', 404);
        return FoundMemberSchema.parse({ customerId: memberId(member), claimId: null });
      });
    },

    giveStamp: async ({ customerId, clientKey, confirmRecent }) => {
      const slug = await ownerShop();
      return run('members', () => {
        const s = membersShop(slug);
        const member = memberById(s, customerId);
        // A retry of the same tap returns the first result (D2).
        const again = member.ledger.find((e) => e.clientKey === clientKey);
        if (again) return counterChange(s, member, again);
        if (s.shop.storefront.stampCard.status !== 'on') fail('stamp_card_off', 409);
        capCheck(member);
        if (!confirmRecent && recentCounterStamp(counterEntries(member), now()) !== null)
          fail('stamp_recent', 409);
        const entry: StoredLedgerEntry = {
          id: newId('l'),
          kind: 'given',
          ...worth(s.shop.storefront.stampCard, 1),
          reasonCategory: 'counter_purchase',
          orderNo: null,
          at: now().toISOString(),
          note: null,
          byOwner: true,
          undone: false,
          clientKey,
        };
        member.ledger.push(entry);
        persist();
        return counterChange(s, member, entry);
      });
    },

    undoChange: async ({ customerId, entryId }) => {
      const slug = await ownerShop();
      return run('members', () => {
        const s = membersShop(slug);
        const member = memberById(s, customerId);
        const index = member.ledger.findIndex((e, i) => entryIdOf(member, e, i) === entryId);
        const entry = member.ledger[index];
        if (!entry) fail('not_found', 404);
        const undoable =
          (entry.byOwner ?? false) &&
          !(entry.undone ?? false) &&
          (entry.kind === 'given' || entry.kind === 'used' || entry.kind === 'claimed');
        if (!undoable || !canUndo(entry.at, now())) fail('undo_expired', 409);
        if (memberBalance(member) - entry.delta < 0) fail('undo_expired', 409);
        if (entry.kind === 'claimed') {
          // The prize handed over by mistake goes back on the shelf.
          const claim = [...member.claims].reverse().find((c) => c.createdAt === entry.at);
          if (claim) {
            claim.status = 'cancelled';
            claim.cancelledAt = now().toISOString();
            claim.cancelReason = 'other';
          }
          const reward = s.shop.storefront.stampCard.reward;
          if (reward.quantityLeft !== null) reward.quantityLeft += 1;
        }
        entry.undone = true;
        member.ledger.push({
          id: newId('l'),
          kind: 'undone',
          delta: -entry.delta,
          unit: entry.unit,
          reasonCategory: entry.reasonCategory,
          orderNo: null,
          at: now().toISOString(),
          note: null,
          byOwner: true,
          undone: true,
        });
        persist();
        return detailOf(s, member);
      });
    },

    adjustStamps: async (input) => {
      const slug = await ownerShop();
      const parsed = AdjustStampsInputSchema.parse(input);
      return run('members', () => {
        const s = membersShop(slug);
        const member = memberById(s, parsed.customerId);
        const card = s.shop.storefront.stampCard;
        if (parsed.delta > 0 && card.status !== 'on') fail('stamp_card_off', 409);
        capCheck(member);
        // Never below 0 (M6).
        const balance = memberBalance(member);
        if (balance + parsed.delta < 0) fail('stamps_insufficient', 409);
        const one = worth(card, 1);
        member.ledger.push({
          id: newId('l'),
          kind: parsed.delta > 0 ? 'given' : 'removed',
          ...one,
          delta: parsed.delta > 0 ? one.delta : -Math.min(one.delta, balance),
          reasonCategory: parsed.reason,
          orderNo: null,
          at: now().toISOString(),
          note: parsed.note ? parsed.note : null,
          byOwner: true,
          undone: false,
        });
        persist();
        return detailOf(s, member);
      });
    },

    useReward: async ({ customerId, clientKey, prizeId }) => {
      const slug = await ownerShop();
      return run('members', () => {
        const s = membersShop(slug);
        const member = memberById(s, customerId);
        const again = member.ledger.find((e) => e.clientKey === clientKey);
        if (again) return counterChange(s, member, again);
        const card = s.shop.storefront.stampCard;
        // Paused keeps ready rewards usable (M1); Off stops using (M2).
        if (card.status === 'off') fail('reward_unavailable', 409);
        const balance = memberBalance(member);
        if (balance < goalOf(card)) fail('stamps_insufficient', 409);
        const picked = card.points ? prizeFor(card.points, prizeId, balance) : null;
        if (card.points && !picked) fail('reward_unavailable', 409);
        const custom = !card.points && card.reward.kind === 'custom';
        const at = now().toISOString();
        if (custom) newClaim(s, member, at, true);
        const entry: StoredLedgerEntry = {
          id: newId('l'),
          kind: custom ? 'claimed' : 'used',
          delta: -(picked?.points ?? card.rule.stampsNeeded),
          unit: unitOf(card),
          reasonCategory: null,
          orderNo: null,
          at,
          note: null,
          byOwner: true,
          undone: false,
          clientKey,
        };
        member.ledger.push(entry);
        persist();
        return counterChange(s, member, entry);
      });
    },

    saveMemberNote: async ({ customerId, note }) => {
      const slug = await ownerShop();
      const clean = note?.trim() ? note.trim() : null;
      if (clean !== null && clean.length > 300) fail('invalid_input', 422);
      return run('members', () => {
        const s = membersShop(slug);
        const member = memberById(s, customerId);
        member.note = clean;
        persist();
        return detailOf(s, member);
      });
    },

    addMember: async (input) => {
      const slug = await ownerShop();
      return run('members', () => pins.add(membersShop(slug), input));
    },

    checkMemberList: async (input) => {
      const slug = await ownerShop();
      return run('members', () => pins.checkList(membersShop(slug), input));
    },

    addMemberList: async (input) => {
      const slug = await ownerShop();
      return run('members', () => pins.addList(membersShop(slug), input));
    },

    editMember: async ({ customerId, ...input }) => {
      const slug = await ownerShop();
      return run('members', () => {
        const s = membersShop(slug);
        return pins.edit(s, memberById(s, customerId), input);
      });
    },

    newStarterPin: async ({ customerId }) => {
      const slug = await ownerShop();
      return run('members', () => {
        const s = membersShop(slug);
        return pins.newStarter(s, memberById(s, customerId));
      });
    },

    getPinSettings: async () => {
      const slug = await ownerShop();
      return run('members', () => pins.getSettings(slug));
    },

    savePinSettings: async (input) => {
      const slug = await ownerShop();
      return run('members', () => pins.saveSettings(slug, input));
    },

    removeMember: async ({ customerId }) => {
      const slug = await ownerShop();
      return run('members', () => {
        const s = membersShop(slug);
        const member = memberById(s, customerId);
        s.members = s.members.filter((m) => m !== member);
        persist();
        return { ok: true as const };
      });
    },

    listRewardClaims: async () => {
      const slug = await ownerShop();
      return run('members', () => {
        const s = membersShop(slug);
        // Waiting longest first, then the rest newest first.
        return s.members
          .flatMap((m) => m.claims.map((c) => ownerClaim(m, c)))
          .sort((a, b) =>
            a.status === 'pending' && b.status === 'pending'
              ? a.createdAt.localeCompare(b.createdAt)
              : a.status === 'pending'
                ? -1
                : b.status === 'pending'
                  ? 1
                  : b.createdAt.localeCompare(a.createdAt),
          );
      });
    },

    giveClaim: async ({ claimId }) => {
      const slug = await ownerShop();
      return run('members', () => {
        const s = membersShop(slug);
        const { member, claim } = claimById(s, claimId);
        if (claim.status !== 'pending') fail('claim_not_pending', 409);
        claim.status = 'given';
        claim.givenAt = now().toISOString();
        persist();
        return ownerClaim(member, claim);
      });
    },

    cancelClaim: async ({ claimId, reason }) => {
      const slug = await ownerShop();
      const why = ClaimCancelReasonEnum.parse(reason);
      return run('members', () => {
        const s = membersShop(slug);
        const { member, claim } = claimById(s, claimId);
        if (claim.status !== 'pending') fail('claim_not_pending', 409);
        const at = now().toISOString();
        claim.status = 'cancelled';
        claim.cancelledAt = at;
        claim.cancelReason = why;
        // The stamps and the piece come back (M7).
        const taken = member.ledger.find((e) => e.kind === 'claimed' && e.at === claim.createdAt);
        member.ledger.push({
          id: newId('l'),
          kind: 'returned',
          ...worth(
            s.shop.storefront.stampCard,
            taken ? -taken.delta : s.shop.storefront.stampCard.rule.stampsNeeded,
          ),
          reasonCategory: null,
          orderNo: null,
          at,
          note: null,
          byOwner: true,
          undone: false,
        });
        const reward = s.shop.storefront.stampCard.reward;
        if (reward.quantityLeft !== null && reward.quantityTotal !== null)
          reward.quantityLeft = Math.min(reward.quantityTotal, reward.quantityLeft + 1);
        persist();
        return ownerClaim(member, claim);
      });
    },
  };

  // The sign-up tour (T108): sample shops only, no owner signed in, no scenario, no wait. Every shop gives
  // its storefront and its own story: a payment-photo chat, open orders, the week, a member and news.
  const story = (slug: string): ShowcaseStory => {
    const s = requireShop(slug);
    const byNewest = [...s.orders].sort((a, b) =>
      b.receipt.placedAt.localeCompare(a.receipt.placedAt),
    );
    // The chat shows a member with a face when one sent a payment photo.
    const photoOrders = byNewest.filter((o) => o.proofs.length > 0);
    const withFace = (o: (typeof photoOrders)[number]) =>
      toBoardOrder(s, o).customerAvatar !== null;
    const withPhoto =
      photoOrders.find((o) => withFace(o) && !isFinal(o.receipt.status)) ??
      photoOrders.find(withFace) ??
      photoOrders.find((o) => !isFinal(o.receipt.status)) ??
      photoOrders[0] ??
      null;
    const open = byNewest.filter((o) => !isFinal(o.receipt.status)).map((o) => toBoardOrder(s, o));
    const board = [
      ...open.filter((o) => o.customerAvatar),
      ...open.filter((o) => !o.customerAvatar),
    ];
    const faced =
      board.find((o) => o.customerAvatar) ??
      byNewest.map((o) => toBoardOrder(s, o)).find((o) => o.customerAvatar) ??
      null;
    const today = manilaDate(now());
    const weekAgo = manilaDate(new Date(now().getTime() - 6 * 86_400_000));
    return {
      chat: withPhoto
        ? { order: toBoardOrder(s, withPhoto), detail: ownerOrder(s, withPhoto) }
        : null,
      board: board.slice(0, 3),
      week: homeMock.periodFor(slug, { from: weekAgo, to: today }),
      member: faced?.customerAvatar
        ? { name: faced.customerName, avatar: faced.customerAvatar }
        : null,
      news: newsMock.inbox(slug).slice(0, 3),
    };
  };
  // Offline New order (T180): on only with ?mock=offline-sales; sales go through New order.
  const ownerOffline = createMockOwnerOffline({
    enabled: () => scenario().offlineSales,
    now,
    shopOf: async (slug) => {
      const shop = await storefront.getStorefront({ slug });
      if (!shop) fail('not_found', 404);
      return shop;
    },
    membersOf: (slug) =>
      run('members', () =>
        membersShop(slug).members.map((m) => ({
          id: memberId(m),
          name: m.name,
          code: m.memberCode,
        })),
      ),
    tier: (slug) => settingsMock.tierNow(slug),
    createOrder: (slug, input) => ownerOrders.createOwnerOrder({ slug, input }),
    markOffline: (slug, orderId, info) =>
      run('orders', () => {
        const order = orderById(requireShop(slug), orderId);
        order.offline = info;
        persist();
      }),
  });
  const showcase: DataAdapters['showcase'] = {
    getShowcase: () =>
      Promise.resolve().then((): Showcase =>
        ShowcaseSchema.parse({
          shops: DEMO_SHOP_SLUGS.map((slug) => ({
            slug,
            shop: clone(requireShop(slug).shop),
            story: story(slug),
          })),
        }),
      ),
  };

  return {
    showcase,
    storefront,
    customerAuth,
    ownerOrders,
    ownerSamples,
    ownerAiSetup,
    ownerOffline,
    ownerCatalog,
    uploads,
    ownerMembers,
    ownerNews: newsMock.adapter,
    ownerSettings: settingsMock.adapter,
    ownerHome: homeMock.adapter,
    ownerTeam: { ...teamMock, ...peopleMock.adapter },
    ownerAsks: asksMock.adapter,
    ownerDrawers: drawersMock,
    ownerVouchers: vouchersMock,
    ownerStock: stockMock,
    ownerSales: salesMock,
    ownerBoard: boardMock,
    staffDoor: peopleMock.door,
    ownerEditor: editorMock.adapter,
    onboarding,
    platform,
    now,
    reset() {
      state = { shops: new Map(), session: null, codes: {} };
      settingsMock.reset();
      platformMock = null;
      platformSetup = defaultPlatformSetup(STARTER_PRICE_MONTHLY);
      homeMock.reset();
      salesMock.reset();
      newsMock.reset();
      peopleMock.reset();
      if (persistence) editorMock.reset();
      appliedAs = new Map();
      saved = null;
      rng = mulberry32(seed);
      persistence?.save(null);
    },
    inspect: (slug) => shopState(slug),
  };
}

/** Methods an order type allows (cash for walk-in and pickup, COD for delivery). */
export { methodsFor, receiptLines };
