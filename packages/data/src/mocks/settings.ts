// The mock back end for owner Settings (decisions T64 to T68): same names, inputs, outputs and error codes as
// docs/api.md "Settings (owner)". Shop facts live in the shop's storefront (so the storefront shows them at
// once); the owner's profile, emails, plan, stored files and exports live here, per shop.
import {
  DEMO_SHOPS,
  BookingRulesSchema,
  CleanupPreviewSchema,
  RECEIPT_START,
  ReceiptSettingsSchema,
  SaveReceiptInputSchema,
  CreateExportInputSchema,
  FilesDownloadSchema,
  FirstPasswordInputSchema,
  StoredFileIdsInputSchema,
  StoredFileListSchema,
  FilePicturesInputSchema,
  FilePicturesSchema,
  DataExportSchema,
  DeliverySettingsSchema,
  HoursSettingsSchema,
  NotificationPrefsSchema,
  OrderingSettingsSchema,
  OwnerProfileSchema,
  OwnerSettingsSchema,
  PaymentSettingsSchema,
  PlanSchema,
  STARTER_STORAGE_BYTES,
  PROOF_KEEP_DAYS,
  SaveProfileInputSchema,
  SendBillingNoteInputSchema,
  SendBillingPhotoInputSchema,
  SetPlanNextInputSchema,
  SendCodeResultSchema,
  ShopFactsSchema,
  StorageSummarySchema,
  SubmitPlanPaymentInputSchema,
  STORAGE_KINDS,
  TRANSFER_METHODS,
  addDays,
  distanceRowProblems,
  formatManila,
  hoursProblems,
  isFinal,
  manilaDate,
  manilaToDate,
  normalisePhPhone,
  planCoversUntil,
  planAmount,
  planGraceUntil,
  planStatus,
  startingAvatar,
  paymentLabel,
  words,
  type BillingMessage,
  type CleanupKind,
  type DataExport,
  type ErrorCode,
  type ExportRange,
  type NotificationPrefs,
  type OwnerProfile,
  type OwnerSettings,
  type ReceiptLook,
  type PlanMove,
  type PlanPayment,
  type PlanPayTo,
  type FileLock,
  type StorageKind,
  type StoredFile as StoredFileView,
  type StorageSummary,
  type UploadKind,
  orderEmailsIncluded,
  planBackFrom,
  accountLog,
  type PlanTier,
} from '@smartapp/core';
import { logAccounts } from './team';
import { mockActor } from './team-browser';
import type { OwnerSettingsAdapter } from '../adapters/types';
import {
  isProState,
  moveBill,
  newShopPlan,
  paymentFacts,
  planView,
  showProState,
  type ShopPlan,
} from './plan-book';
import type { MockScenario } from './scenario-state';
import { mockOwnerHasPassword, setMockOwnerPassword } from './owner-auth';
import { mulberry32, token as makeToken, type Rng } from './rng';
import { addMinutes, type ShopState } from './state';
import { csv, makeZip } from './zip';

const KB = 1024;
const DAY = 86_400_000;
const RESEND_SECONDS = 60;
const PASSWORD_CODE = '123456';
// The mock's export is ready after this long.
const EXPORT_MS = 2_500;

interface OwnerClaims {
  email: string;
  fullName?: string | undefined;
  demoShop?: string | undefined;
}

export interface SettingsMockDeps {
  run: <T>(area: 'settings', fn: () => T) => Promise<T>;
  requireShop: (slug: string) => ShopState;
  ownerShop: () => Promise<string>;
  ownerClaims: () => Promise<OwnerClaims | null>;
  now: () => Date;
  scenario: () => MockScenario;
  fail: (code: ErrorCode, status?: number, fieldErrors?: Record<string, string[]>) => never;
  seed: number;
  production: boolean;
  // The platform's price, the 6-month bonus and where owners pay (Super Admin › Setup, T92).
  setup: () => { priceMonthly: number; sixMonthBonus: boolean; payTo: PlanPayTo };
  // The founder is helping in this shop (help mode, T91): password, email, plan payments and deleting lock.
  helping: () => boolean;
}

interface StoredFile {
  id: string;
  kind: StorageKind;
  bytes: number;
  at: string;
  // Proofs: the order is finished (completed or cancelled), so a cleanup may delete it.
  finished: boolean;
  // Menu photos on archived items.
  archived: boolean;
  exportIds: string[];
}

/** An account made on the sign-up page in this browser, not a sample shop's owner. */
function isNewOwner(claims: OwnerClaims | null): claims is OwnerClaims {
  return claims !== null && !claims.demoShop;
}

// The plan book (ShopPlan) is shared with Super Admin, so an approval there shows on the owner's Plan at once.
interface OwnerState extends ShopPlan {
  slug: string;
  profile: OwnerProfile;
  // '' until the owner says (T249); a sample shop has its own.
  city: string;
  prefs: NotificationPrefs;
  // Sample data has no push key: "this device" is one switch kept here.
  deviceAlerts: boolean;
  // People whose own phone rings for a cashier's question (T246).
  phoneAlerts: string[];
  files: StoredFile[];
  // Uploads never attached to anything; they clear by themselves every night.
  unused: { id: string; bytes: number; at: string }[];
  exports: DataExport[];
  codeSentAt: string | null;
  // Bytes made on the phone for an export, kept so Download works until reload.
  exportBlobs: Map<string, string>;
}

// Each demo shop tells a different storage story (docs/demo-shops.md): how many files of each kind it keeps
// and their average size. Sizes vary per file from the seed; the totals land near 61, 128, 212, 431 and 486 MB.
interface Story {
  files: Record<StorageKind, number>;
  avgKb: Record<StorageKind, number>;
  archived: number;
  unused: number;
  // Days until the plan is due; null for a shop still on its free trial.
  paidDays: number | null;
  months: number;
}

const STORIES: Record<string, Story> = {
  aqualinis: {
    files: { menu: 70, proofs: 320, look: 10, qr: 2, profile: 0 },
    avgKb: { menu: 190, proofs: 140, look: 300, qr: 90, profile: 20 },
    archived: 0,
    unused: 3,
    paidDays: null,
    months: 0,
  },
  'kape-juan': {
    files: { menu: 180, proofs: 600, look: 18, qr: 3, profile: 0 },
    avgKb: { menu: 200, proofs: 145, look: 330, qr: 90, profile: 20 },
    archived: 14,
    unused: 5,
    paidDays: 18,
    months: 4,
  },
  'kanto-smash': {
    files: { menu: 300, proofs: 930, look: 36, qr: 4, profile: 0 },
    avgKb: { menu: 215, proofs: 148, look: 340, qr: 250, profile: 20 },
    archived: 30,
    unused: 10,
    paidDays: 30,
    months: 3,
  },
  'tala-apparel': {
    files: { menu: 1500, proofs: 560, look: 30, qr: 2, profile: 0 },
    avgKb: { menu: 230, proofs: 150, look: 330, qr: 90, profile: 20 },
    archived: 380,
    unused: 15,
    paidDays: 25,
    months: 6,
  },
  'lola-remy': {
    files: { menu: 420, proofs: 2600, look: 50, qr: 3, profile: 0 },
    avgKb: { menu: 200, proofs: 150, look: 330, qr: 100, profile: 20 },
    archived: 60,
    unused: 40,
    paidDays: 3,
    months: 5,
  },
};

const DEFAULT_STORY: Story = {
  files: { menu: 40, proofs: 120, look: 6, qr: 1, profile: 0 },
  avgKb: { menu: 190, proofs: 140, look: 300, qr: 90, profile: 20 },
  archived: 0,
  unused: 2,
  paidDays: 30,
  months: 1,
};

// Smart App PH's own pay-to numbers in the demo; sample numbers until the founder sets real ones.

// "#041", as the dashboard writes order numbers.
const orderLabel = (orderNo: number) => `#${String(orderNo).padStart(3, '0')}`;
// "Classic Smash" → "classic-smash", for sample file names.
const slugify = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'file';

function hashOf(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

function uploadStorageKind(kind: UploadKind): StorageKind | null {
  switch (kind) {
    case 'item':
      return 'menu';
    case 'logo':
    case 'banner':
    case 'category':
    case 'news_photo':
      return 'look';
    case 'qr':
      return 'qr';
    case 'avatar':
      return 'profile';
    case 'plan_proof':
      return null;
  }
}

function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

function inRange(range: ExportRange, at: string, now: Date): boolean {
  const day = manilaDate(at);
  const today = manilaDate(now);
  if (range === 'everything') return true;
  const thisMonth = monthStart(today);
  if (range === 'this_month') return day >= thisMonth;
  const lastMonth = monthStart(addDays(thisMonth, -1));
  return day >= lastMonth && day < thisMonth;
}

/** Order alerts belong to the login on this device: the owner's email, or the person who typed their PIN (T246). */
function alertsOn(o: OwnerState): boolean {
  const me = mockActor();
  return me.kind === 'staff' ? o.phoneAlerts.includes(me.person.id) : o.deviceAlerts;
}

function setAlerts(o: OwnerState, on: boolean): boolean {
  const me = mockActor();
  if (me.kind === 'staff') {
    const others = o.phoneAlerts.filter((id) => id !== me.person.id);
    o.phoneAlerts = on ? [...others, me.person.id] : others;
  } else o.deviceAlerts = on;
  return on;
}

export function createSettingsMock(deps: SettingsMockDeps) {
  const { run, requireShop, ownerShop, now, scenario } = deps;
  // Typed here so a failed check narrows like a throw.
  const fail: SettingsMockDeps['fail'] = deps.fail;
  let owners = new Map<string, OwnerState>();
  // The printed receipt each shop chose (T234); a shop that chose nothing has the starting look.
  let receipts = new Map<string, ReceiptLook>();
  let seq = 0;
  const id = (prefix: string) => {
    seq += 1;
    return `${prefix}_${seq.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  };

  function billingLine(
    from: BillingMessage['from'],
    kind: BillingMessage['kind'],
    at: string,
    extra: Partial<Omit<BillingMessage, 'from' | 'kind' | 'at' | 'id'>> = {},
  ): BillingMessage {
    return {
      id: id('bm'),
      at,
      from,
      kind,
      paymentId: null,
      text: null,
      reason: null,
      days: null,
      photoPath: null,
      photoUrl: null,
      reference: null,
      seenAt: null,
      ...extra,
    };
  }

  // The demo's Smart App PH sees an owner's line 8 seconds after it is sent (T107), like the demo
  // shop in the order chat.
  const SEEN_AFTER_MS = 8_000;
  function markSeenByUs(o: OwnerState, t: Date): void {
    for (const line of o.thread) {
      if (line.from === 'owner' && line.seenAt === null) {
        const seen = new Date(line.at).getTime() + SEEN_AFTER_MS;
        if (seen <= t.getTime()) line.seenAt = new Date(seen).toISOString();
      }
    }
  }

  function locked(): void {
    if (deps.helping()) fail('support_locked', 403);
  }

  function seedFiles(slug: string, story: Story, rng: Rng): StoredFile[] {
    const t = now().getTime();
    const files: StoredFile[] = [];
    for (const kind of STORAGE_KINDS) {
      for (let i = 0; i < story.files[kind]; i++) {
        // ±25 % around the average, so no two shops look typed in.
        const bytes = Math.round(story.avgKb[kind] * KB * (0.75 + rng() * 0.5));
        // Proofs arrive over the last 30 days; the newest few are on open orders.
        const roll = rng();
        // A few menu and shop photos are new, so the library's first days show more than payments.
        const first = kind === 'menu' ? story.archived : 0;
        const isNew = (kind === 'menu' || kind === 'look') && i >= first && i < first + 6;
        const ageDays =
          kind === 'proofs' ? roll * (PROOF_KEEP_DAYS - 0.5) : isNew ? roll * 9 : 30 + roll * 300;
        files.push({
          id: `${slug}-${kind}-${i}`,
          kind,
          bytes,
          at: new Date(t - ageDays * DAY).toISOString(),
          finished: kind === 'proofs' ? ageDays > 0.6 : false,
          archived: kind === 'menu' && i < story.archived,
          exportIds: [],
        });
      }
    }
    return files;
  }

  async function owner(slug: string): Promise<OwnerState> {
    const existing = owners.get(slug);
    if (existing) return existing;
    const s = requireShop(slug);
    const story = STORIES[slug] ?? DEFAULT_STORY;
    const rng = mulberry32(deps.seed + hashOf(slug));
    // In help mode the signed-in account is the founder's: the profile is still the shop owner's own.
    const claims = await deps.ownerClaims().catch(() => null);
    const demoOwner = claims ? undefined : DEMO_SHOPS.find((d) => d.slug === slug)?.ownerName;
    const typed = claims?.fullName?.trim() || demoOwner;
    const name = typed ?? claims?.email.split('@')[0] ?? words.shell.myShop;
    const email = claims?.email ?? `owner@${slug}.example.com`;
    const today = manilaDate(now());
    const paidUntil = story.paidDays === null ? null : addDays(today, story.paidDays);
    const history: PlanPayment[] = [];
    for (let m = 0; m < story.months; m++) {
      const covers = paidUntil ? addDays(paidUntil, -30 * m) : today;
      history.push({
        id: `${slug}-plan-${m}`,
        months: 1,
        amount: deps.setup().priceMonthly,
        method: m % 3 === 2 ? 'maya' : 'gcash',
        reference: String(1_000_000_000_000 + Math.floor(rng() * 8_999_999_999_999)),
        status: 'approved',
        submittedAt: new Date(
          now().getTime() - (30 * m + 31 - (story.paidDays ?? 0)) * DAY,
        ).toISOString(),
        coversUntil: covers,
        rejectReason: null,
        proofUrl: null,
        receiptNo: null,
        voidReason: null,
        tier: 'starter',
        credit: 0,
        coversFrom: addDays(covers, -30),
      });
    }
    // The Billing chat so far: each past payment and its approval, oldest first.
    const thread: BillingMessage[] = [];
    const oldestFirst = [...history].reverse();
    oldestFirst.forEach((p, index) => {
      const at = new Date(p.submittedAt).getTime();
      const approvedAt = at + 3 * 3_600_000;
      // The newest answer is still unread, so the phone's chat card shows "1 new" (T107).
      const latest = index === oldestFirst.length - 1;
      thread.push(
        billingLine('owner', 'payment', new Date(at).toISOString(), {
          paymentId: p.id,
          seenAt: new Date(at + 20 * 60_000).toISOString(),
        }),
        billingLine('admin', 'approved', new Date(approvedAt).toISOString(), {
          paymentId: p.id,
          seenAt: latest ? null : new Date(approvedAt + 3_600_000).toISOString(),
        }),
      );
    });
    const state: OwnerState = {
      ...newShopPlan(),
      slug,
      profile: OwnerProfileSchema.parse({
        name,
        email,
        avatar: startingAvatar(name),
        unnamed: claims !== null && !typed,
      }),
      city: isNewOwner(claims) ? '' : (DEMO_SHOPS.find((d) => d.slug === slug)?.city ?? ''),
      prefs: {
        newOrder: true,
        paymentToCheck: true,
        storage: true,
        planPayment: true,
        email,
        orderEmails: false,
      },
      deviceAlerts: false,
      phoneAlerts: [],
      trialEndsAt:
        story.paidDays === null ? new Date(now().getTime() + 9 * DAY).toISOString() : null,
      paidUntil,
      history,
      thread,
      files: seedFiles(s.shop.storefront.slug, story, rng),
      unused: Array.from({ length: story.unused }, (_, i) => ({
        id: `${s.shop.storefront.slug}-unused-${i}`,
        bytes: Math.round(150 * KB * (0.6 + rng() * 0.8)),
        at: new Date(now().getTime() - rng() * 0.9 * DAY).toISOString(),
      })),
      exports: [],
      codeSentAt: null,
      exportBlobs: new Map(),
    };
    owners.set(slug, state);
    return state;
  }

  // ---------- settings read and saves ----------

  function bookedCounts(s: ShopState) {
    const t = now().getTime();
    const booked = (type: 'pickup' | 'delivery') =>
      s.orders.filter(
        (o) =>
          o.receipt.type === type &&
          o.receipt.scheduledAt !== null &&
          new Date(o.receipt.scheduledAt).getTime() > t &&
          !isFinal(o.receipt.status),
      ).length;
    return { pickup: booked('pickup'), delivery: booked('delivery') };
  }

  function settingsOf(s: ShopState): OwnerSettings {
    const sf = s.shop.storefront;
    return OwnerSettingsSchema.parse({
      slug: sf.slug,
      kind: sf.info.kind,
      isDemo: sf.info.isDemo,
      shop: { name: sf.info.name, city: owners.get(sf.slug)?.city, contact: sf.info.contact },
      hours: { hours: sf.hours, closures: sf.closures },
      ordering: {
        orderTypes: sf.orderTypes,
        rules: BookingRulesSchema.parse({
          daysAhead: sf.daysAhead,
          slotMinutes: sf.slotMinutes,
          ordersPerSlot: sf.ordersPerSlot,
          prepMinutes: sf.prepMinutes,
          takeOrdersWhileClosed: sf.takeOrdersWhileClosed,
        }),
      },
      delivery: sf.delivery,
      payments: {
        payments: sf.payments,
        codMaxTotal: sf.codMaxTotal,
        downpayment: sf.downpayment,
      },
      booked: bookedCounts(s),
    });
  }

  async function shopNow(): Promise<ShopState> {
    return (await current()).s;
  }

  // ---------- the printed receipt (T234) ----------

  async function onPro(s: ShopState): Promise<boolean> {
    const o = await owner(s.shop.storefront.slug);
    proState(o);
    return planView(o, deps.setup().priceMonthly, now()).tier !== 'starter';
  }

  function printedReceipt(s: ShopState, pro: boolean) {
    if (!pro) fail('plan_needed', 403);
    const { contact } = s.shop.storefront.info;
    return ReceiptSettingsSchema.parse({
      look: receipts.get(s.shop.storefront.slug) ?? RECEIPT_START,
      address: contact.showAddress ? contact.address : null,
      reviewUrl: contact.googleReviewUrl,
      facebookUrl: contact.facebookUrl,
    });
  }

  // ---------- storage ----------

  function proofFiles(o: OwnerState) {
    return o.files.filter((f) => f.kind === 'proofs');
  }

  function oldProofs(o: OwnerState) {
    const cutoff = now().getTime() - 7 * DAY;
    return proofFiles(o).filter((f) => f.finished && new Date(f.at).getTime() < cutoff);
  }

  function lastReadyExport(o: OwnerState): DataExport | null {
    const latest = o.exports[o.exports.length - 1];
    return latest && latest.status === 'ready' ? latest : null;
  }

  function exportedProofs(o: OwnerState) {
    const latest = lastReadyExport(o);
    if (!latest || !latest.parts.proofs) return [];
    return proofFiles(o).filter((f) => f.finished && f.exportIds.includes(latest.id));
  }

  function cleanupFiles(o: OwnerState, kind: CleanupKind): StoredFile[] {
    if (kind === 'old_proofs') return oldProofs(o);
    if (kind === 'archived_photos') return o.files.filter((f) => f.kind === 'menu' && f.archived);
    return exportedProofs(o);
  }

  const sum = (files: readonly { bytes: number }[]) =>
    files.reduce((total, f) => total + f.bytes, 0);

  function refreshExports(o: OwnerState): void {
    const t = now().getTime();
    for (const e of o.exports) {
      if (e.status === 'preparing' && new Date(e.createdAt).getTime() + EXPORT_MS <= t)
        finish(o, e);
      if (e.status === 'ready' && e.expiresAt && new Date(e.expiresAt).getTime() <= t) {
        e.status = 'expired';
        e.url = null;
      }
    }
  }

  function summaryOf(o: OwnerState): StorageSummary {
    refreshExports(o);
    const kinds = STORAGE_KINDS.map((kind) => {
      const files = o.files.filter((f) => f.kind === kind);
      return { kind, bytes: sum(files), files: files.length };
    });
    const unused = { files: o.unused.length, bytes: sum(o.unused) };
    let used = kinds.reduce((total, k) => total + k.bytes, 0) + unused.bytes;
    // Dev scenario: a shop over its limit (proofs still came in).
    if (scenario().storage === 'full' && used < STARTER_STORAGE_BYTES + 12 * KB * KB) {
      const extra = STARTER_STORAGE_BYTES + 12 * KB * KB - used;
      const proofs = kinds.find((k) => k.kind === 'proofs');
      if (proofs) proofs.bytes += extra;
      used += extra;
    }
    const cleanups = (['old_proofs', 'archived_photos'] as const).map((kind) => {
      const files = cleanupFiles(o, kind);
      return { kind, files: files.length, bytes: sum(files) };
    });
    return StorageSummarySchema.parse({
      usedBytes: used,
      limitBytes: STARTER_STORAGE_BYTES,
      kinds,
      cleanups,
      unusedUploads: unused,
      proofDays: PROOF_KEEP_DAYS,
      lastExport: o.exports[o.exports.length - 1] ?? null,
    });
  }

  // ---------- the photo library (T93, T202) ----------

  // What the library shows for each stored photo: what uses it, and whether it may go (the cleanup rules).
  function filesOf(o: OwnerState): StoredFileView[] {
    const s = requireShop(o.slug);
    const t = now().getTime();
    const day = (iso: string) => manilaDate(iso).replace(/-/g, '');
    const { items, categories } = s.shop.catalog;
    const { look, payments } = s.shop.storefront;
    const { logo, name: shopName } = s.shop.storefront.info;
    const categoryOf = (item: (typeof items)[number]) =>
      categories.find((c) => c.id === item.categoryId)?.name ?? null;
    const at = <T>(list: readonly T[], i: number): T | undefined =>
      list[i % Math.max(1, list.length)];
    const orders = [...s.orders].sort((a, b) =>
      b.receipt.placedAt.localeCompare(a.receipt.placedAt),
    );
    // Older payment photos than the demo's orders count back from the newest order number.
    const latest = orders[0]?.receipt.orderNo ?? 900;

    const proofView = (f: StoredFile, i: number) => {
      const order = orders[i];
      const number = orderLabel(
        order ? order.receipt.orderNo : ((((latest - i - 1) % 999) + 999) % 999) + 1,
      );
      const lock: FileLock | null = !f.finished
        ? 'open_order'
        : t - new Date(f.at).getTime() < 7 * DAY
          ? 'recent'
          : null;
      return {
        name: `order-${number.replace('#', '')}-${day(f.at)}.jpg`,
        usedBy: { kind: 'order' as const, id: order?.id ?? f.id, label: number },
        about: (order ?? at(orders, i))?.receipt.customerName ?? null,
        lock,
        amount: order?.receipt.totals.total ?? (250 + ((i * 79) % 900)) * 100,
      };
    };
    const menuView = (f: StoredFile, i: number) => {
      const item = at(items, i);
      if (!item) return { name: `item-${day(f.at)}-${i + 1}.webp`, lock: 'in_use' as const };
      // The sample shops have no archived items of their own: these stand for last season's menu.
      const label = f.archived ? `${item.name} (2025)` : item.name;
      return {
        name: `${slugify(label)}.webp`,
        ref: item.photos[0] ?? null,
        usedBy: { kind: 'item' as const, id: item.id, label },
        about: categoryOf(item),
        lock: f.archived ? null : ('in_use' as const),
      };
    };
    const lookView = (_f: StoredFile, i: number) => {
      const lock = 'in_use' as const;
      if (i === 0 && logo)
        return {
          name: 'logo.webp',
          ref: logo,
          usedBy: { kind: 'logo' as const, id: 'logo', label: shopName },
          lock,
        };
      const spot = (i - 1 + 1000) % Math.max(1, look.banners.length + categories.length);
      // The cover takes the first banner's turn when it is a photo of its own (T206).
      const { cover } = look;
      if (cover && i === 1 && !look.banners.some((banner) => banner.ref === cover.ref))
        return {
          name: 'cover.webp',
          ref: cover.ref,
          usedBy: { kind: 'cover' as const, id: 'cover', label: shopName },
          lock,
        };
      const banner = look.banners[spot];
      if (banner)
        return {
          name: `banner-${spot + 1}.webp`,
          ref: banner.ref,
          usedBy: { kind: 'banner' as const, id: 'banner', label: String(spot + 1) },
          lock,
        };
      const category = categories[spot - look.banners.length];
      return {
        name: `${slugify(category?.name ?? 'category')}-icon.webp`,
        ref: items.find((item) => item.categoryId === category?.id)?.photos[0] ?? null,
        usedBy: category
          ? { kind: 'category' as const, id: category.id, label: category.name }
          : null,
        lock,
      };
    };
    const qrView = (_f: StoredFile, i: number) => {
      const place = at(payments, i);
      const label = place ? words.shop.paymentMethod[place.method] : 'QR';
      return {
        name: `${slugify(label)}-qr.png`,
        usedBy: { kind: 'qr' as const, id: place?.method ?? 'qr', label },
        lock: 'in_use' as const,
      };
    };
    const view = (f: StoredFile, i: number) => {
      switch (f.kind) {
        case 'proofs':
          return proofView(f, i);
        case 'menu':
          return menuView(f, i);
        case 'look':
          return lookView(f, i);
        case 'qr':
          return qrView(f, i);
        case 'profile':
          return {
            name: 'your-picture.webp',
            usedBy: { kind: 'avatar' as const, id: 'avatar', label: o.profile.name },
            lock: 'in_use' as const,
          };
      }
    };

    const blank = { ref: null, usedBy: null, about: null, lock: null, amount: null };
    const kept = STORAGE_KINDS.flatMap((kind) =>
      o.files
        .filter((f) => f.kind === kind)
        .sort((a, b) => b.at.localeCompare(a.at))
        .map((f, i): StoredFileView => ({
          ...blank,
          id: f.id,
          folder: kind,
          bytes: f.bytes,
          uploadedAt: f.at,
          ...view(f, i),
        })),
    );
    const unused = o.unused.map((f, i): StoredFileView => ({
      ...blank,
      id: f.id,
      folder: 'unused',
      name: `upload-${day(f.at)}-${i + 1}.webp`,
      bytes: f.bytes,
      uploadedAt: f.at,
      ref: at(items, i + 4)?.photos[0] ?? null,
    }));
    return [...kept, ...unused].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }

  function pickedFiles(o: OwnerState, ids: readonly string[]): StoredFileView[] {
    const wanted = new Set(ids);
    return filesOf(o).filter((f) => wanted.has(f.id));
  }

  /** The sample receipt that stands for a payment photo in the demo. */
  const receiptOf = (f: StoredFileView, shopName: string) => ({
    method: words.shop.paymentMethod.gcash,
    amount: f.amount ?? 0,
    reference: String(1_000_000_000_000 + hashOf(f.id)),
    shopName,
    at: f.uploadedAt,
  });

  function cleanupToken(files: readonly StoredFile[]): string {
    return `${files.length}-${sum(files)}-${hashOf(files.map((f) => f.id).join(','))}`;
  }

  // ---------- exports ----------

  function finish(o: OwnerState, e: DataExport): void {
    if (scenario().exportFails) {
      e.status = 'failed';
      return;
    }
    const s = requireShop(o.slug);
    const t = now();
    const orders = s.orders.filter((x) => inRange(e.range, x.receipt.placedAt, t));
    const archived = (s.archive ?? []).filter((x) => inRange(e.range, x.placedAt, t));
    const entries = [];
    const peso = (centavos: number) => (centavos / 100).toFixed(2);
    if (e.parts.orders) {
      entries.push({
        name: 'orders.csv',
        text: csv([
          ['Order', 'Placed (Manila)', 'Type', 'Status', 'Customer', 'Items', 'Total (PHP)'],
          ...orders.map((x) => [
            x.receipt.orderNo,
            formatManila(x.receipt.placedAt, 'datetime'),
            words.shop.orderType[x.receipt.type],
            words.shop.orderStatus[x.receipt.status],
            x.receipt.customerName,
            x.receipt.lines.map((l) => `${l.qty} × ${l.name}`).join('; '),
            peso(x.receipt.totals.total),
          ]),
          ...archived.map((x) => [
            x.orderNo,
            formatManila(x.placedAt, 'datetime'),
            '',
            words.shop.orderStatus[x.status],
            x.customerName,
            x.lines.map((l) => `${l.qty} × ${l.name}`).join('; '),
            peso(x.total),
          ]),
        ]),
      });
    }
    if (e.parts.payments) {
      entries.push({
        name: 'payments.csv',
        text: csv([
          ['Order', 'Method', 'Status', 'Reference', 'Sent (Manila)', 'Amount (PHP)'],
          ...orders.flatMap((x) =>
            x.proofs.map((p) => [
              x.receipt.orderNo,
              paymentLabel({
                method: x.receipt.paymentMethod,
                bank: x.receipt.payment?.bank ?? null,
              }),
              p.status,
              p.referenceNo,
              formatManila(p.uploadedAt, 'datetime'),
              peso(x.receipt.totals.total),
            ]),
          ),
        ]),
      });
    }
    const proofs = e.parts.proofs ? proofFiles(o).filter((f) => inRange(e.range, f.at, t)) : [];
    if (e.parts.proofs) {
      for (const f of proofs) f.exportIds.push(e.id);
      // The demo has no real screenshots, so the ZIP lists them; the real export holds the photos.
      entries.push({
        name: 'proofs/list.csv',
        text: csv([
          ['File', 'Sent (Manila)', 'Size (KB)'],
          ...proofs.map((f) => [
            `${f.id}.webp`,
            formatManila(f.at, 'datetime'),
            Math.round(f.bytes / KB),
          ]),
        ]),
      });
    }
    const zip = makeZip(entries, t);
    let url: string | null = null;
    if (
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function' &&
      typeof Blob !== 'undefined'
    ) {
      url = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
      o.exportBlobs.set(e.id, url);
    }
    e.status = 'ready';
    e.orderRows = orders.length + archived.length;
    e.proofFiles = proofs.length;
    e.bytes = zip.length + sum(proofs);
    e.readyAt = t.toISOString();
    e.expiresAt = new Date(t.getTime() + DAY).toISOString();
    e.url = url;
  }

  async function current(): Promise<{ s: ShopState; o: OwnerState }> {
    const slug = await ownerShop();
    const s = requireShop(slug);
    return { s, o: await owner(slug) };
  }

  // ---------- plan ----------

  /** The Pro preview states (T225) set the shop's own book up once; what the owner does then stays. */
  function proState(o: OwnerState) {
    const setup = deps.setup();
    const { plan } = scenario();
    if (isProState(plan))
      showProState(
        o,
        plan,
        { slug: o.slug, priceMonthly: setup.priceMonthly, bonus: setup.sixMonthBonus },
        now(),
        billingLine,
      );
  }

  /** The plan decides the order emails (T139), never the save. */
  function prefsOf(o: OwnerState): NotificationPrefs {
    proState(o);
    const { tier } = planView(o, deps.setup().priceMonthly, now());
    return { ...o.prefs, orderEmails: orderEmailsIncluded(tier) };
  }

  function planOf(o: OwnerState) {
    const t = now();
    const today = manilaDate(t);
    const setup = deps.setup();
    proState(o);
    // A payment waits until the founder approves it in Super Admin (T88).
    let trialEndsAt = o.trialEndsAt;
    let paidUntil = o.paidUntil;
    // T140 demo states: a payment waiting (sent now, or on the last day of grace) or just rejected.
    let extra: { status: 'pending' | 'rejected'; at: Date } | null = null;
    switch (scenario().plan) {
      case 'trial':
        trialEndsAt = new Date(t.getTime() + 10 * DAY).toISOString();
        paidUntil = null;
        break;
      case 'due':
        trialEndsAt = null;
        paidUntil = addDays(today, 3);
        break;
      case 'overdue':
        trialEndsAt = null;
        paidUntil = addDays(today, -2);
        break;
      case 'paused':
        trialEndsAt = null;
        paidUntil = addDays(today, -10);
        break;
      case 'checking':
        trialEndsAt = null;
        paidUntil = addDays(today, -2);
        extra = { status: 'pending', at: new Date(t.getTime() - 2 * 3_600_000) };
        break;
      case 'held':
        trialEndsAt = null;
        paidUntil = addDays(today, -9);
        extra = { status: 'pending', at: manilaToDate(addDays(today, -2), '12:00') };
        break;
      case 'rejected':
        trialEndsAt = null;
        paidUntil = addDays(today, -2);
        extra = { status: 'rejected', at: new Date(t.getTime() - 5 * 3_600_000) };
        break;
      default:
        break;
    }
    markSeenByUs(o, t);
    let history = o.history;
    let thread = o.thread;
    if (extra && !history.some((p) => p.status === 'pending')) {
      const shown: PlanPayment = {
        id: `${o.slug}-plan-demo`,
        months: 1,
        amount: setup.priceMonthly,
        method: 'gcash',
        reference: '7034 551 902118',
        status: extra.status,
        submittedAt: extra.at.toISOString(),
        coversUntil: planCoversUntil(paidUntil, 1, extra.at, trialEndsAt),
        rejectReason: extra.status === 'rejected' ? 'unreadable' : null,
        proofUrl: null,
        receiptNo: null,
        voidReason: null,
        tier: 'starter',
        credit: 0,
        coversFrom: null,
      };
      history = [...history, shown];
      thread = [
        ...thread,
        billingLine('owner', 'payment', extra.at.toISOString(), { paymentId: shown.id }),
        ...(extra.status === 'rejected'
          ? [
              billingLine(
                'admin',
                'rejected',
                new Date(extra.at.getTime() + 3_600_000).toISOString(),
                {
                  paymentId: shown.id,
                  reason: 'unreadable',
                },
              ),
            ]
          : []),
      ];
    }
    const pending = history.find((p) => p.status === 'pending') ?? null;
    const end = paidUntil ?? (trialEndsAt ? manilaDate(trialEndsAt) : null);
    const view = planView(o, setup.priceMonthly, t);
    const open = o.proOpen || view.tier !== 'starter';
    return PlanSchema.parse({
      name: view.tier,
      payFor: view.payFor,
      priceMonthly: view.priceMonthly,
      prices: view.prices,
      next: view.next,
      proOpen: open,
      move:
        open && !pending && view.tier === 'starter'
          ? moveBill({ ...o, trialEndsAt, paidUntil }, setup.priceMonthly, setup.sixMonthBonus, t)
          : null,
      sixMonthBonus: setup.sixMonthBonus,
      storageLimitBytes: STARTER_STORAGE_BYTES,
      status: planStatus(
        { trialEndsAt, paidUntil, pendingSentAt: pending?.submittedAt ?? null },
        t,
      ),
      trialEndsAt,
      paidUntil,
      graceUntil: planGraceUntil(end, pending?.submittedAt ?? null),
      payTo: setup.payTo,
      pending,
      history: [...history].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
      thread,
    });
  }

  const adapter: OwnerSettingsAdapter = {
    getSettings: async () => {
      const { s } = await current();
      return run('settings', () => settingsOf(s));
    },

    getReceipt: async () => {
      const s = await shopNow();
      const pro = await onPro(s);
      return run('settings', () => printedReceipt(s, pro));
    },

    saveReceipt: async (input) => {
      const s = await shopNow();
      const pro = await onPro(s);
      return run('settings', () => {
        const parsed = SaveReceiptInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        printedReceipt(s, pro);
        receipts.set(s.shop.storefront.slug, parsed.data);
        return printedReceipt(s, pro);
      });
    },

    saveShopFacts: async (input) => {
      const { s, o } = await current();
      return run('settings', () => {
        const parsed = ShopFactsSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const phone = parsed.data.contact.phone;
        if (phone && !normalisePhPhone(phone).ok)
          fail('invalid_input', 400, { phone: ['invalid'] });
        const info = s.shop.storefront.info;
        info.name = parsed.data.name;
        info.contact = parsed.data.contact;
        // A page from before the city field leaves it out: the saved one stays (T249).
        if (parsed.data.city !== undefined) o.city = parsed.data.city;
        return settingsOf(s);
      });
    },

    saveHours: async (input) => {
      const s = await shopNow();
      return run('settings', () => {
        const parsed = HoursSettingsSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const problems = hoursProblems(parsed.data.hours);
        if (problems.size > 0)
          fail(
            'hours_overlap',
            400,
            Object.fromEntries([...problems].map(([i, p]) => [`hours.${i}`, [p]])),
          );
        const dates = new Set<string>();
        const closures = parsed.data.closures
          .filter((c) => (dates.has(c.date) ? false : (dates.add(c.date), true)))
          .sort((a, b) => a.date.localeCompare(b.date));
        s.shop.storefront.hours = parsed.data.hours;
        s.shop.storefront.closures = closures;
        return settingsOf(s);
      });
    },

    saveOrdering: async (input) => {
      const s = await shopNow();
      return run('settings', () => {
        if (input.orderTypes.length === 0) fail('last_order_type', 400);
        const parsed = OrderingSettingsSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const sf = s.shop.storefront;
        sf.orderTypes = [...new Set(parsed.data.orderTypes)];
        sf.daysAhead = parsed.data.rules.daysAhead;
        sf.slotMinutes = parsed.data.rules.slotMinutes;
        sf.ordersPerSlot = parsed.data.rules.ordersPerSlot;
        sf.prepMinutes = parsed.data.rules.prepMinutes;
        sf.takeOrdersWhileClosed = parsed.data.rules.takeOrdersWhileClosed;
        return settingsOf(s);
      });
    },

    saveDelivery: async (input) => {
      const s = await shopNow();
      return run('settings', () => {
        const parsed = DeliverySettingsSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const problems = distanceRowProblems(parsed.data.distance);
        if (problems.size > 0)
          fail(
            'invalid_input',
            400,
            Object.fromEntries([...problems].map(([i, p]) => [`distance.${i}`, [p]])),
          );
        s.shop.storefront.delivery = parsed.data;
        return settingsOf(s);
      });
    },

    savePayments: async (input) => {
      const s = await shopNow();
      return run('settings', () => {
        if (input.payments.length === 0) fail('last_payment_method', 400);
        const parsed = PaymentSettingsSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const missing = parsed.data.payments.filter(
          (p) =>
            TRANSFER_METHODS.some((m) => m === p.method) && (!p.accountName || !p.accountNumber),
        );
        if (missing.length > 0)
          fail('invalid_input', 400, Object.fromEntries(missing.map((p) => [p.id, ['missing']])));
        logAccounts(
          s,
          accountLog(s.shop.storefront.payments, parsed.data.payments),
          now().toISOString(),
        );
        s.shop.storefront.payments = parsed.data.payments;
        s.shop.storefront.codMaxTotal = parsed.data.codMaxTotal;
        s.shop.storefront.downpayment = parsed.data.downpayment;
        return settingsOf(s);
      });
    },

    getProfile: async () => {
      const { o } = await current();
      return run('settings', () => o.profile);
    },

    saveProfile: async (input) => {
      const { o } = await current();
      return run('settings', () => {
        const parsed = SaveProfileInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const { name, avatar } = parsed.data;
        o.profile = { ...o.profile, avatar };
        // Only the picture changed: a guessed name stays a guess (T249).
        if (name !== undefined) o.profile = { ...o.profile, name, unnamed: false };
        // A photo is a stored file; a face or initials uses none (T68).
        o.files = o.files.filter((f) => f.kind !== 'profile');
        if (parsed.data.avatar.kind === 'photo')
          o.files.push({
            id: `${o.slug}-profile-${id('p')}`,
            kind: 'profile',
            bytes: parsed.data.avatar.bytes,
            at: now().toISOString(),
            finished: false,
            archived: false,
            exportIds: [],
          });
        return o.profile;
      });
    },

    sendPasswordCode: async () => {
      const { o } = await current();
      return run('settings', () => {
        const t = now();
        if (o.codeSentAt && t.getTime() - new Date(o.codeSentAt).getTime() < RESEND_SECONDS * 1000)
          fail('rate_limited', 429);
        o.codeSentAt = t.toISOString();
        return SendCodeResultSchema.parse({
          sentAt: o.codeSentAt,
          resendAt: addMinutes(o.codeSentAt, RESEND_SECONDS / 60),
          devCode: deps.production ? null : PASSWORD_CODE,
        });
      });
    },

    resetPasswordWithCode: async ({ code, newPassword }) => {
      const { o } = await current();
      return run('settings', () => {
        locked();
        if (!o.codeSentAt) fail('invalid_code', 400);
        if (now().getTime() - new Date(o.codeSentAt).getTime() > 10 * 60_000)
          fail('code_expired', 400);
        if (code.replace(/\s/g, '') !== PASSWORD_CODE) fail('invalid_code', 400);
        if (newPassword.length < 8) fail('weak_password', 400);
        o.codeSentAt = null;
        return { ok: true as const };
      });
    },

    setFirstPassword: async (input) => {
      const claims = await deps.ownerClaims().catch(() => null);
      return run('settings', () => {
        locked();
        const parsed = FirstPasswordInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        // Only a new owner without one; a sample shop's owner changes theirs with a code.
        if (!isNewOwner(claims) || mockOwnerHasPassword(claims.email)) fail('not_allowed', 403);
        setMockOwnerPassword(claims.email, parsed.data.newPassword);
        return { ok: true as const };
      });
    },

    signOutEverywhere: async () => {
      await current();
      return run('settings', () => ({ ok: true as const }));
    },

    requestAccountDelete: async () => {
      await current();
      return run('settings', () => {
        locked();
        return { ok: true as const };
      });
    },

    getNotificationPrefs: async () => {
      const { o } = await current();
      return run('settings', () => prefsOf(o));
    },

    getOwnerPushKey: async () => {
      await current();
      return run('settings', () => ({ key: null }));
    },

    getDeviceAlerts: async () => {
      const { o } = await current();
      return run('settings', () => ({ on: alertsOn(o) }));
    },

    turnOnDeviceAlerts: async () => {
      const { o } = await current();
      return run('settings', () => ({ on: setAlerts(o, true) }));
    },

    turnOffDeviceAlerts: async () => {
      const { o } = await current();
      return run('settings', () => ({ on: setAlerts(o, false) }));
    },

    // Sample data has no push key: the dashboard shows the test on the page itself (T153).
    testDeviceAlert: async () => {
      const { o } = await current();
      return run('settings', () => {
        if (!alertsOn(o)) fail('push_not_reached', 409);
        return { sent: true };
      });
    },

    saveNotificationPrefs: async (input) => {
      const { o } = await current();
      return run('settings', () => {
        const parsed = NotificationPrefsSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400, { email: ['invalid'] });
        // The plan decides the order emails (T139), never the save.
        o.prefs = parsed.data;
        return prefsOf(o);
      });
    },

    getPlan: async () => {
      const { o } = await current();
      // Past payments show the demo's sample receipt photo (kept out of first-load JS).
      if (o.history.some((p) => p.proofUrl === null)) {
        const { sampleReceiptUrl } = await import('./proof-photo');
        const setup = deps.setup();
        for (const p of o.history) {
          p.proofUrl ??= sampleReceiptUrl({
            method: words.shop.paymentMethod[p.method],
            amount: p.amount,
            reference: p.reference ?? '',
            shopName: setup.payTo.accountName,
            at: p.submittedAt,
          });
        }
      }
      return run('settings', () => planOf(o));
    },

    submitPlanPayment: async (input) => {
      const { o } = await current();
      // The demo's photo of the payment (kept out of first-load JS, like the order chat's).
      const { sampleReceiptUrl } = await import('./proof-photo');
      return run('settings', () => {
        locked();
        const parsed = SubmitPlanPaymentInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400, { reference: ['invalid'] });
        const clean = (r: string | null) => (r ?? '').replace(/[\s-]/g, '');
        const ref = clean(parsed.data.reference);
        if (
          ref !== '' &&
          o.history.some((p) => clean(p.reference) === ref && p.status !== 'rejected')
        )
          fail('duplicate_reference', 409);
        if (o.history.some((p) => p.status === 'pending')) fail('payment_not_pending', 409);
        const setup = deps.setup();
        const { months, moveAsOf } = parsed.data;
        const view = planView(o, setup.priceMonthly, now());
        // A move pays the bill of its day: today's, or yesterday's just after midnight (T225).
        let move: PlanMove | null = null;
        let billAt = now();
        if (moveAsOf) {
          if (moveAsOf !== manilaDate(billAt)) billAt = new Date(billAt.getTime() - DAY);
          if (moveAsOf !== manilaDate(billAt) || !o.proOpen || view.tier !== 'starter')
            fail('plan_changed', 409);
          move = moveBill(o, setup.priceMonthly, setup.sixMonthBonus, billAt);
        }
        const amount = move
          ? (move.choices.find((c) => c.months === months)?.amount ?? fail('plan_changed', 409))
          : planAmount(months, view.priceMonthly, setup.sixMonthBonus);
        const at = now().toISOString();
        const payment: PlanPayment = {
          id: id('plan'),
          months,
          amount,
          method: parsed.data.method,
          reference: parsed.data.reference,
          status: 'pending',
          submittedAt: at,
          ...paymentFacts(o, setup.priceMonthly, months, billAt, move),
          rejectReason: null,
          receiptNo: null,
          voidReason: null,
          proofUrl: sampleReceiptUrl({
            method: words.shop.paymentMethod[parsed.data.method],
            amount,
            reference: parsed.data.reference ?? '',
            shopName: setup.payTo.accountName,
            at,
          }),
        };
        o.history.push(payment);
        o.thread.push(billingLine('owner', 'payment', at, { paymentId: payment.id }));
        return planOf(o);
      });
    },

    setPlanNext: async (input) => {
      const { o } = await current();
      return run('settings', () => {
        locked();
        proState(o);
        const parsed = SetPlanNextInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const view = planView(o, deps.setup().priceMonthly, now());
        if (view.tier !== 'pro') fail('plan_changed', 409);
        if (o.history.some((p) => p.status === 'pending')) fail('plan_payment_waiting', 409);
        if (parsed.data.tier === 'starter' && !view.next) {
          o.nextTier = 'starter';
          o.nextTierFrom = planBackFrom(o, now());
        } else if (parsed.data.tier === 'pro' && view.next) {
          if (o.paidUntil && o.paidUntil >= view.next.from) fail('plan_changed', 409);
          o.nextTier = null;
          o.nextTierFrom = null;
        }
        return planOf(o);
      });
    },

    sendPlanNote: async (input) => {
      const { o } = await current();
      return run('settings', () => {
        const parsed = SendBillingNoteInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400, { text: ['invalid'] });
        o.thread.push(
          billingLine('owner', 'note', now().toISOString(), { text: parsed.data.text }),
        );
        return planOf(o);
      });
    },

    sendPlanPhoto: async (input) => {
      const { o } = await current();
      return run('settings', () => {
        const parsed = SendBillingPhotoInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400, { reference: ['invalid'] });
        // The mock keeps no file: the chat shows the photo from the phone's own copy until reload.
        o.thread.push(
          billingLine('owner', 'photo', now().toISOString(), {
            photoPath: parsed.data.photoPath,
            reference: parsed.data.reference,
          }),
        );
        return planOf(o);
      });
    },

    markPlanChatSeen: async () => {
      const { o } = await current();
      return run('settings', () => {
        const at = now().toISOString();
        for (const line of o.thread)
          if (line.from !== 'owner' && line.seenAt === null) line.seenAt = at;
        return planOf(o);
      });
    },

    getStorage: async () => {
      const { o } = await current();
      return run('settings', () => summaryOf(o));
    },

    previewCleanup: async ({ kind }) => {
      const { o } = await current();
      return run('settings', () => {
        refreshExports(o);
        const files = cleanupFiles(o, kind);
        const latest = lastReadyExport(o);
        const savedCopy =
          files.length > 0 &&
          files.every(
            (f) => f.kind !== 'proofs' || (latest !== null && f.exportIds.includes(latest.id)),
          );
        return CleanupPreviewSchema.parse({
          kind,
          files: files.length,
          bytes: sum(files),
          savedCopy: kind === 'archived_photos' ? true : savedCopy,
          token: cleanupToken(files),
        });
      });
    },

    runCleanup: async ({ kind, token }) => {
      const { o } = await current();
      return run('settings', () => {
        const files = cleanupFiles(o, kind);
        if (cleanupToken(files) !== token) fail('cleanup_changed', 409);
        const gone = new Set(files.map((f) => f.id));
        o.files = o.files.filter((f) => !gone.has(f.id));
        return summaryOf(o);
      });
    },

    listStoredFiles: async () => {
      const { o } = await current();
      return run('settings', () => StoredFileListSchema.parse({ files: filesOf(o) }));
    },

    listFilePictures: async (input) => {
      const { o } = await current();
      const { sampleReceiptUrl } = await import('./proof-photo');
      return run('settings', () => {
        const parsed = FilePicturesInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const shopName = requireShop(o.slug).shop.storefront.info.name;
        return FilePicturesSchema.parse({
          pictures: pickedFiles(o, parsed.data.ids)
            .filter((f) => f.folder === 'proofs')
            .map((f) => ({ id: f.id, url: sampleReceiptUrl(receiptOf(f, shopName)) })),
        });
      });
    },

    deleteStoredFiles: async (input) => {
      const { o } = await current();
      return run('settings', () => {
        locked();
        const parsed = StoredFileIdsInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const files = pickedFiles(o, parsed.data.ids);
        // Only files that may go, all of them, or nothing (the list may have moved since).
        if (files.length !== new Set(parsed.data.ids).size || files.some((f) => f.lock !== null))
          fail('file_locked', 409);
        const gone = new Set(files.map((f) => f.id));
        o.files = o.files.filter((f) => !gone.has(f.id));
        o.unused = o.unused.filter((f) => !gone.has(f.id));
        return summaryOf(o);
      });
    },

    downloadStoredFiles: async (input) => {
      const { o } = await current();
      const { sampleReceiptUrl } = await import('./proof-photo');
      return run('settings', () => {
        const parsed = StoredFileIdsInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const files = pickedFiles(o, parsed.data.ids);
        if (files.length === 0) fail('not_found', 404);
        const shopName = requireShop(o.slug).shop.storefront.info.name;
        // The demo has no real pictures to zip: each proof is the sample receipt, anything else a note.
        const entries = files.map((f) => {
          if (f.folder === 'proofs') {
            const svg = decodeURIComponent(
              sampleReceiptUrl(receiptOf(f, shopName)).split(',')[1] ?? '',
            );
            return { name: f.name.replace(/\.jpg$/, '.svg'), text: svg };
          }
          return { name: `${f.name}.txt`, text: `${f.name} · ${f.bytes} bytes · ${f.uploadedAt}` };
        });
        const zip = makeZip(entries, now());
        const url =
          typeof URL.createObjectURL === 'function'
            ? URL.createObjectURL(new Blob([zip], { type: 'application/zip' }))
            : 'data:application/zip;base64,';
        return FilesDownloadSchema.parse({
          fileName: `${o.slug}-files-${manilaDate(now())}.zip`,
          url,
          files: files.length,
        });
      });
    },

    createExport: async (input) => {
      const { o } = await current();
      return run('settings', () => {
        const parsed = CreateExportInputSchema.safeParse(input);
        if (!parsed.success) fail('invalid_input', 400);
        const t = now();
        const stamp = manilaDate(t);
        const e = DataExportSchema.parse({
          id: id('export'),
          range: parsed.data.range,
          parts: parsed.data.parts,
          status: 'preparing',
          fileName: `${o.slug}-${parsed.data.range === 'everything' ? 'all' : stamp.slice(0, 7)}-${makeToken(mulberry32(t.getTime())).slice(0, 4).toLowerCase()}.zip`,
          bytes: null,
          orderRows: 0,
          proofFiles: 0,
          createdAt: t.toISOString(),
          readyAt: null,
          expiresAt: null,
          url: null,
        });
        o.exports.push(e);
        return e;
      });
    },

    getExport: async ({ id: exportId }) => {
      const { o } = await current();
      return run('settings', () => {
        refreshExports(o);
        const e = o.exports.find((x) => x.id === exportId);
        if (!e) fail('not_found', 404);
        return e;
      });
    },
  };

  return {
    adapter,
    /** The plan book Super Admin reads and changes (T88). */
    book: (slug: string): Promise<ShopPlan> => owner(slug),
    billingLine,
    /**
     * The owner's devices with order alerts on, for Home's nudge (T139). Sample shops are set up, so their
     * counter laptop already has alerts (T153): the checklist stays done, and a phone still gets "off on this
     * phone" until "this device" is turned on.
     */
    async alertDevices(slug: string): Promise<number> {
      return 1 + ((await owner(slug)).deviceAlerts ? 1 : 0);
    },
    /** Whose own phones ring for a cashier's question (T246). */
    async phoneAlerts(slug: string): Promise<readonly string[]> {
      return (await owner(slug)).phoneAlerts;
    },
    /** The plan the shop is on now, for what only Pro may ask (T226). */
    async tierNow(slug: string): Promise<PlanTier> {
      const o = await owner(slug);
      proState(o);
      return planView(o, deps.setup().priceMonthly, now()).tier;
    },
    /** The owner's name and face, beside the team's (T227). */
    async ownerNow(slug: string): Promise<Pick<OwnerProfile, 'name' | 'avatar'>> {
      const { name, avatar } = (await owner(slug)).profile;
      return { name, avatar };
    },
    /** Bytes the shop keeps, for the admin's storage column. */
    async storageUsed(slug: string): Promise<number> {
      return summaryOf(await owner(slug)).usedBytes;
    },
    /**
     * Checks room for an upload (T66) and records the file. Proofs and plan receipts never count against
     * the limit; anything else waits when storage is full.
     */
    async reserveUpload(kind: UploadKind, bytes: number | undefined): Promise<void> {
      const target = uploadStorageKind(kind);
      if (!target) return;
      const { o } = await current();
      const summary = summaryOf(o);
      const size = Math.max(0, bytes ?? 150 * KB);
      if (summary.usedBytes + size > summary.limitBytes) fail('storage_full', 409);
      o.files.push({
        id: `${o.slug}-${target}-${id('u')}`,
        kind: target,
        bytes: size,
        at: now().toISOString(),
        finished: false,
        archived: false,
        exportIds: [],
      });
    },
    /** What the owner has given since sign up, for the setup checklist (T249). */
    async ownerFacts(slug: string) {
      const o = await owner(slug);
      const claims = await deps.ownerClaims().catch(() => null);
      return {
        name: o.profile.unnamed ? null : o.profile.name,
        city: o.city,
        hasPassword: !isNewOwner(claims) || mockOwnerHasPassword(claims.email),
        facebook: requireShop(slug).shop.storefront.info.contact.facebookUrl !== null,
      };
    },
    /** A customer's proof always goes through (T66), even when the shop is full. */
    async recordProof(slug: string, bytes: number): Promise<void> {
      const o = await owner(slug);
      o.files.push({
        id: `${slug}-proofs-${id('c')}`,
        kind: 'proofs',
        bytes,
        at: now().toISOString(),
        finished: false,
        archived: false,
        exportIds: [],
      });
    },
    reset(): void {
      for (const o of owners.values())
        for (const url of o.exportBlobs.values()) URL.revokeObjectURL(url);
      owners = new Map();
      receipts = new Map();
    },
  };
}
