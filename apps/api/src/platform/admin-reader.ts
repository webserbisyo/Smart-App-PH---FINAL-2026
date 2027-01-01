import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EMAIL_DAILY_LIMIT,
  ADMIN_SHOP_FILTERS,
  AdminInboxSchema,
  AdminLeadSchema,
  PlanTierEnum,
  type AdminInbox,
  AdminPaymentListSchema,
  AdminShopDetailSchema,
  AdminShopListSchema,
  AdminTodaySchema,
  CloseReasonEnum,
  SETUP_MIN_ITEMS,
  ShopActivitySchema,
  SignupChannelEnum,
  TrackingSummarySchema,
  UNDO_APPROVAL_MS,
  adminFlags,
  adminNeedShopIds,
  adminNeeds,
  addDays,
  lastMonths,
  manilaDate,
  maskPhone,
  planGraceUntil,
  planStatus,
  setupDoneCount,
  type AdminLead,
  type AdminNeed,
  type AdminPayment,
  type AdminPaymentList,
  type AdminPaymentView,
  type AdminShopDetail,
  type AdminShopFilter,
  type AdminShopList,
  type AdminShopRow,
  type AdminToday,
  type OnboardingStep,
  type OwnerStep,
  adminWords,
  type ShopActivity,
  type TrackingSummary,
  planMove,
  planNext,
  planRenewal,
  planTierOn,
  AdminOfflineDevicesSchema,
  offlineDeviceAlarm,
  type AdminOfflineDevices,
} from '@smartapp/core';
import { sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { EmailCounter } from '../email/email-counter.js';
import { AUTH_PROVIDER, type AuthProvider } from '../auth/auth-provider.js';
import { notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { MetaSender } from './meta-sender.js';
import { day, iso, PLAN_COLUMNS, planBookOf } from './plan-columns.js';
import { PlanReader } from './plan-reader.js';
import { testToolsAllowed } from './test-tools-env.js';

const TimeSchema = z.union([z.string(), z.date()]);
const Num = z.coerce.number();

const ShopRowSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  kind: z.string(),
  city: z.string(),
  stage: z.string(),
  price_monthly: z.number(),
  storage_limit_bytes: Num,
  trial_ends_at: TimeSchema.nullable(),
  paid_until: TimeSchema.nullable(),
  created_at: TimeSchema,
  asked_at: TimeSchema.nullable(),
  live_at: TimeSchema.nullable(),
  closed_at: TimeSchema.nullable(),
  closes_on: TimeSchema.nullable(),
  close_reason: z.string().nullable(),
  channel: z.string(),
  campaign: z.string().nullable(),
  facebook_page: z.string().nullable(),
  facebook_url: z.string().nullable(),
  is_demo: z.boolean(),
  is_test: z.boolean(),
  offline_sales: z.boolean(),
  reminded_at: TimeSchema.nullable(),
  owner_id: z.string().nullable(),
  notify_email: z.string().nullable(),
  full_name: z.string().nullable(),
  phone: z.string().nullable(),
  lead_email: z.string().nullable(),
  lead_phone: z.string().nullable(),
  lead_name: z.string().nullable(),
  storage_used: Num,
  orders7d: Num,
  members: Num,
  last_active: TimeSchema.nullable(),
  step_items: z.boolean().nullable(),
  step_look: z.boolean().nullable(),
  step_hours: z.boolean().nullable(),
  step_payments: z.boolean().nullable(),
  password_set_at: TimeSchema.nullable(),
  pending_id: z.string().nullable(),
  paid_ever: z.boolean(),
  last_payment: z
    .object({ amount: z.number(), months: z.number(), at: z.string(), tier: z.string() })
    .nullable(),
  ...PLAN_COLUMNS,
});
type ShopDbRow = z.infer<typeof ShopRowSchema>;

const ActivityRowSchema = z.object({
  id: z.string(),
  at: TimeSchema,
  kind: z.string(),
  by: z.string(),
  amount: z.number().nullable(),
  days: z.number().nullable(),
  minutes: z.number().nullable(),
  reason: z.string().nullable(),
  note: z.string().nullable(),
  events: z.array(z.string()),
});

const InboxRowSchema = z.object({
  shop_id: z.string(),
  name: z.string(),
  is_test: z.boolean(),
  full_name: z.string().nullable(),
  lead_name: z.string().nullable(),
  id: z.string(),
  from: z.string(),
  kind: z.string(),
  payment_id: z.string().nullable(),
  text: z.string().nullable(),
  reason: z.string().nullable(),
  days: z.number().nullable(),
  reference: z.string().nullable(),
  seen_at: TimeSchema.nullable(),
  created_at: TimeSchema,
  unseen: Num,
  waiting_since: TimeSchema.nullable(),
});

const LeadRowSchema = z.object({
  id: z.string(),
  full_name: z.string().nullable(),
  shop_name: z.string().nullable(),
  shop_kind: z.string().nullable(),
  email: z.string(),
  phone: z.string(),
  created_at: TimeSchema,
  channel: z.string(),
  campaign: z.string().nullable(),
  contacted_at: TimeSchema.nullable(),
});

const EventRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  event_id: z.string(),
  event_time: TimeSchema,
  via: z.string(),
  status: z.string(),
  problem: z.string().nullable(),
  value: z.number().nullable(),
  test: z.boolean(),
  shop_name: z.string().nullable(),
  lead_phone: z.string().nullable(),
});

const PHONE = /^\+639\d{9}$/;
const phoneOrNull = (value: string | null) => (value && PHONE.test(value) ? value : null);

/** The shop list's base query: one row per shop with its owner, numbers and setup steps. */
function shopsQuery(where: SQL): SQL {
  return sql`
    select t.id, t.slug, t.name, t.kind, t.city, t.stage, t.price_monthly, t.storage_limit_bytes,
      t.trial_ends_at, t.paid_until, t.plan_tier, t.pro_price_monthly, t.next_tier, t.next_tier_from,
      t.created_at, t.asked_at, t.live_at, t.closed_at, t.closes_on,
      t.close_reason, t.channel, t.campaign, t.facebook_page, t.is_demo, t.is_test, t.offline_sales,
      t.reminded_at,
      o.user_id as owner_id, o.notify_email, p.full_name, p.phone,
      p.password_set_at,
      (select s.facebook_url from public.shop_settings s where s.tenant_id = t.id) as facebook_url,
      l.email as lead_email, l.phone as lead_phone, l.full_name as lead_name,
      coalesce((select sum(m.bytes) from public.media_files m
        where m.tenant_id = t.id and m.deleted_at is null and m.kind <> 'plan_proof'), 0) as storage_used,
      (select count(*) from public.orders x
        where x.tenant_id = t.id and x.created_at > now() - interval '7 days') as orders7d,
      (select count(*) from public.members x where x.tenant_id = t.id) as members,
      (select max(x.created_at) from public.orders x where x.tenant_id = t.id) as last_active,
      ((select count(*) from public.items i where i.tenant_id = t.id and i.status = 'active')
        >= ${SETUP_MIN_ITEMS}) as step_items,
      (select coalesce(jsonb_typeof(c.published -> 'logo'), 'null') <> 'null'
        from public.storefront_content c where c.tenant_id = t.id) as step_look,
      exists (select 1 from public.opening_hours h where h.tenant_id = t.id) as step_hours,
      exists (select 1 from public.payment_accounts a
        where a.tenant_id = t.id and a.removed_at is null) as step_payments,
      (select pp.id from public.plan_payments pp
        where pp.tenant_id = t.id and pp.status = 'pending' limit 1) as pending_id,
      exists (select 1 from public.plan_payments pp
        where pp.tenant_id = t.id and pp.status = 'approved') as paid_ever,
      (select jsonb_build_object('amount', pp.amount, 'months', pp.months, 'at', pp.created_at, 'tier', pp.tier)
        from public.plan_payments pp where pp.tenant_id = t.id and pp.status = 'approved'
        order by pp.created_at desc limit 1) as last_payment
    from public.tenants t
    left join lateral (
      select tm.user_id, tm.notify_email from public.tenant_members tm
      where tm.tenant_id = t.id and tm.role = 'owner' order by tm.created_at limit 1
    ) o on true
    left join public.profiles p on p.id = o.user_id
    left join lateral (
      select sl.email, sl.phone, sl.full_name from public.signup_leads sl
      where sl.tenant_id = t.id order by sl.created_at desc limit 1
    ) l on true
    ${where}
    order by t.created_at desc`;
}

function stepsOf(r: ShopDbRow): OnboardingStep[] {
  return [
    { step: 'items', done: r.step_items === true },
    { step: 'look', done: r.step_look === true },
    { step: 'hours', done: r.step_hours === true },
    { step: 'payments', done: r.step_payments === true },
  ];
}

/** What sign up no longer asks (T249), by the same rule as the owner's checklist. */
function ownerStepsOf(r: ShopDbRow): OwnerStep[] {
  return [
    { step: 'name', done: (r.full_name ?? '').trim() !== '' },
    { step: 'city', done: r.city !== '' },
    { step: 'password', done: r.password_set_at !== null },
  ];
}

/** One chip's rows. "Needs you" is the shops Today names (`needing`, from the same rule, audit F2). */
export function matchesFilter(
  r: AdminShopRow,
  filter: AdminShopFilter,
  needing: ReadonlySet<string>,
): boolean {
  switch (filter) {
    case 'needs_you':
      return needing.has(r.id);
    case 'leads':
      return false;
    case 'setting_up':
      return r.stage === 'setting_up' || r.stage === 'asked';
    case 'trial':
    case 'active':
    case 'due':
    case 'overdue':
    case 'paused':
      return r.stage === 'live' && r.planStatus === filter;
    case 'late':
      return (
        r.stage === 'live' &&
        (r.planStatus === 'due' || r.planStatus === 'overdue' || r.planStatus === 'paused')
      );
    case 'closed':
      return r.stage === 'closed';
    case 'all':
      return true;
  }
}

/**
 * What Super Admin reads (api.md "Super Admin", T88 to T92, T118): the shop list with its chips, one shop,
 * Today, leads, payments and Tracking. Runs as app_admin; the shapes are the mock's, so the screens do not
 * change when the area moves to the API.
 */
@Injectable()
export class AdminReader {
  // The owner's sign-in email from Supabase Auth, kept a few minutes (the list would call it per shop).
  private readonly emails = new Map<string, { email: string | null; until: number }>();

  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(PlanReader) private readonly plans: PlanReader,
    @Inject(AUTH_PROVIDER) private readonly auth: AuthProvider,
    @Inject(MetaSender) private readonly meta: MetaSender,
    @Inject(EmailCounter) private readonly emailCount: EmailCounter,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.testTools = testToolsAllowed(config.get<string>('APP_ENV'));
  }
  // Staging and laptops: the billing Test tools card on test shops (T140).
  private readonly testTools: boolean;

  async rows(where: SQL = sql``): Promise<{ row: AdminShopRow; db: ShopDbRow }[]> {
    const result = await this.db.tx.execute(shopsQuery(where));
    const rows = ShopRowSchema.array().parse(result.rows);
    const pending = new Map<string, AdminPayment>();
    if (rows.some((r) => r.pending_id))
      for (const p of await this.payments(sql`where p.status = 'pending'`))
        if (p.shopId) pending.set(p.shopId, p);
    const now = new Date();
    const out: { row: AdminShopRow; db: ShopDbRow }[] = [];
    for (const r of rows) {
      const plan = planBookOf(r);
      const renewal = planRenewal(plan, now);
      const { trialEndsAt, paidUntil } = plan;
      const end = paidUntil ?? (trialEndsAt ? manilaDate(trialEndsAt) : null);
      const steps = stepsOf(r);
      const storageUsed = r.storage_used;
      const lastActive = iso(r.last_active);
      const createdAt = iso(r.created_at);
      const stage =
        r.stage === 'asked' || r.stage === 'live' || r.stage === 'closed' ? r.stage : 'setting_up';
      const ownerEmail =
        r.notify_email ?? r.lead_email ?? (r.owner_id ? await this.ownerEmail(r.owner_id) : null);
      const p = pending.get(r.id) ?? null;
      const row: AdminShopRow = {
        id: r.id,
        slug: r.slug,
        name: r.name,
        kind: r.kind === 'retail' ? 'retail' : 'food',
        city: r.city,
        ownerName: r.full_name ?? r.lead_name ?? adminWords.noName,
        ownerEmail: ownerEmail ?? 'unknown@webserbisyo.com',
        ownerPhone: phoneOrNull(r.phone) ?? phoneOrNull(r.lead_phone),
        stage,
        planStatus:
          stage === 'live'
            ? planStatus({ trialEndsAt, paidUntil, pendingSentAt: p?.submittedAt ?? null }, now)
            : null,
        trialEndsAt,
        paidUntil,
        graceUntil: planGraceUntil(end, p?.submittedAt ?? null),
        planTier: planTierOn(plan, now),
        planNext: planNext(plan, now),
        payFor: renewal.tier,
        priceMonthly: renewal.priceMonthly,
        storageUsedBytes: storageUsed,
        storageLimitBytes: r.storage_limit_bytes,
        orders7d: r.orders7d,
        members: r.members,
        lastActiveAt: lastActive,
        createdAt,
        askedAt: iso(r.asked_at),
        liveAt: iso(r.live_at),
        closedAt: iso(r.closed_at),
        closesOn: day(r.closes_on),
        source: {
          channel: SignupChannelEnum.catch('direct').parse(r.channel),
          campaign: r.campaign,
        },
        flags: adminFlags(
          {
            stage,
            createdAt,
            lastActiveAt: lastActive,
            storageUsedBytes: storageUsed,
            storageLimitBytes: r.storage_limit_bytes,
          },
          now,
        ),
        pending: p
          ? {
              id: p.id,
              months: p.months,
              amount: p.amount,
              method: p.method,
              reference: p.reference,
              status: p.status,
              submittedAt: p.submittedAt,
              coversUntil: p.coversUntil,
              rejectReason: p.rejectReason,
              proofUrl: p.proofUrl,
              receiptNo: p.receiptNo,
              voidReason: p.voidReason,
              tier: p.tier,
              credit: p.credit,
              coversFrom: p.coversFrom,
            }
          : null,
        setupDone: setupDoneCount(steps),
        ownerSetupDone: ownerStepsOf(r).filter((s) => s.done).length,
        hasDemoData: r.is_demo,
        lastPayment: r.last_payment
          ? {
              amount: r.last_payment.amount,
              months: r.last_payment.months,
              at: new Date(r.last_payment.at).toISOString(),
              tier: PlanTierEnum.catch('starter').parse(r.last_payment.tier),
            }
          : null,
        isTest: r.is_test,
      };
      out.push({ row, db: r });
    }
    return out;
  }

  async list(filter: AdminShopFilter, q: string, test = false): Promise<AdminShopList> {
    // Test shops stay out of the rows and the chip counts unless "Show test shops" is on (S4).
    const every = (await this.rows()).map((r) => r.row);
    const all = every.filter((r) => test || !r.isTest);
    const leads = await this.openLeadCount();
    const needing = adminNeedShopIds(await this.needs(every));
    const counts = Object.fromEntries(
      ADMIN_SHOP_FILTERS.map((f) => [
        f,
        f === 'leads' ? leads : all.filter((r) => matchesFilter(r, f, needing)).length,
      ]),
    );
    const query = q.trim().toLowerCase();
    const digits = query.replace(/\D/g, '');
    const rows = all
      .filter((r) => matchesFilter(r, filter, needing))
      .filter(
        (r) =>
          query === '' ||
          r.name.toLowerCase().includes(query) ||
          r.ownerName.toLowerCase().includes(query) ||
          r.ownerEmail.includes(query) ||
          r.city.toLowerCase().includes(query) ||
          (digits.length >= 4 && (r.ownerPhone ?? '').replace(/^\+63/, '0').includes(digits)),
      );
    return AdminShopListSchema.parse({ rows, counts });
  }

  /** One shop with its payments, chat and Activity. Reading it marks nothing seen (T253): see `seen`. */
  async detail(shopId: string): Promise<AdminShopDetail> {
    const [found] = await this.rows(sql`where t.id = ${shopId}::uuid`);
    if (!found) throw notFound();
    const payments = await this.plans.payments(shopId);
    const thread = await this.plans.thread(shopId);
    const activity = await this.activity(shopId);
    const old = await this.db.tx.execute(sql`
      select slug from public.tenant_old_slugs where tenant_id = ${shopId}::uuid
      order by replaced_at desc, slug`);
    return AdminShopDetailSchema.parse({
      ...found.row,
      // The page the owner keeps in Settings, else the one from sign up (T249).
      facebookPage: found.db.facebook_url ?? found.db.facebook_page,
      steps: stepsOf(found.db),
      ownerSteps: ownerStepsOf(found.db),
      closeReason: CloseReasonEnum.nullable().catch(null).parse(found.db.close_reason),
      payments,
      thread,
      activity,
      remindedAt: iso(found.db.reminded_at),
      undo: await this.undoOf(shopId),
      move:
        found.row.stage === 'live' && found.row.planTier === 'starter' && !found.row.pending
          ? planMove(
              planBookOf(found.db),
              payments,
              (await this.plans.setup()).sixMonthBonus,
              new Date(),
            )
          : null,
      testTools: this.testTools && found.row.isTest && found.row.stage === 'live',
      offlineSales: found.db.offline_sales,
      oldSlugs: z
        .array(z.object({ slug: z.string() }))
        .parse(old.rows)
        .map((r) => r.slug),
    });
  }

  /** The newest approval still inside its 10 minutes (T118 Q4), from the approval's audit row. */
  async undoOf(shopId: string): Promise<{ paymentId: string; until: string } | null> {
    const result = await this.db.tx.execute(sql`
      select a.target, a.at from public.audit_log a
      join public.plan_payments p on p.id::text = a.target and p.status = 'approved'
      where a.tenant_id = ${shopId}::uuid and a.action = 'payment.approve'
        and a.at > now() - make_interval(secs => ${UNDO_APPROVAL_MS / 1000})
        and not exists (select 1 from public.audit_log u
          where u.action = 'payment.undo' and u.target = a.target and u.at > a.at)
      order by a.at desc limit 1`);
    const row = z.array(z.object({ target: z.string(), at: TimeSchema })).parse(result.rows)[0];
    if (!row) return null;
    return {
      paymentId: row.target,
      until: new Date(new Date(row.at).getTime() + UNDO_APPROVAL_MS).toISOString(),
    };
  }

  async activity(shopId: string): Promise<ShopActivity[]> {
    const result = await this.db.tx.execute(sql`
      select id, at, kind, by, amount, days, minutes, reason, note,
        array_remove(events, '') as events
      from public.shop_activity where tenant_id = ${shopId}::uuid order by at desc limit 200`);
    return ActivityRowSchema.array()
      .parse(result.rows)
      .map((r) =>
        ShopActivitySchema.parse({
          id: r.id,
          at: iso(r.at),
          kind: r.kind,
          by: r.by,
          amount: r.amount,
          days: r.days,
          minutes: r.minutes,
          reason: r.reason,
          note: r.note,
          events: r.events,
        }),
      );
  }

  /** The shop's chat is on the founder's screen: the owner's lines are read now (T253). */
  async seen(shopId: string): Promise<{ ok: true }> {
    await this.db.tx.execute(sql`
      update public.billing_messages set seen_at = now()
      where tenant_id = ${shopId}::uuid and "from" = 'owner' and seen_at is null`);
    return { ok: true };
  }

  /** Every shop's Billing chat by its newest line (T253). One query, so 500 shops cost what 5 do. */
  async inbox(): Promise<AdminInbox> {
    const result = await this.db.tx.execute(sql`
      select t.id as shop_id, t.name, t.is_test, p.full_name, l.full_name as lead_name,
        b.id, b."from", b.kind, b.payment_id, b.text, b.reason, b.days, b.reference, b.seen_at, b.created_at,
        (select count(*) from public.billing_messages u
          where u.tenant_id = t.id and u."from" = 'owner' and u.seen_at is null) as unseen,
        (select w.created_at from public.plan_payments w
          where w.tenant_id = t.id and w.status = 'pending' limit 1) as waiting_since
      from public.tenants t
      join lateral (
        select * from public.billing_messages m where m.tenant_id = t.id
        order by m.created_at desc, m.id desc limit 1
      ) b on true
      left join lateral (
        select tm.user_id from public.tenant_members tm
        where tm.tenant_id = t.id and tm.role = 'owner' order by tm.created_at limit 1
      ) o on true
      left join public.profiles p on p.id = o.user_id
      left join lateral (
        select sl.full_name from public.signup_leads sl
        where sl.tenant_id = t.id order by sl.created_at desc limit 1
      ) l on true
      where exists (select 1 from public.billing_messages x
        where x.tenant_id = t.id and x."from" <> 'system')
      order by b.created_at desc limit 500`);
    const rows = InboxRowSchema.array().parse(result.rows);
    const about = rows.flatMap((r) => (r.payment_id ? [r.payment_id] : []));
    const payments = new Map(
      about.length === 0
        ? []
        : (
            await this.payments(
              sql`where p.id in (${sql.join(
                about.map((id) => sql`${id}::uuid`),
                sql`, `,
              )})`,
            )
          ).map((p) => [p.id, p] as const),
    );
    return AdminInboxSchema.parse({
      rows: rows.map((r) => ({
        shopId: r.shop_id,
        shopName: r.name,
        ownerName: r.full_name ?? r.lead_name ?? adminWords.noName,
        isTest: r.is_test,
        last: {
          id: r.id,
          at: iso(r.created_at),
          from: r.from,
          kind: r.kind,
          paymentId: r.payment_id,
          text: r.text,
          reason: r.reason,
          days: r.days,
          reference: r.reference,
          seenAt: iso(r.seen_at),
        },
        payment: r.payment_id ? (payments.get(r.payment_id) ?? null) : null,
        unseen: r.unseen,
        waitingSince: iso(r.waiting_since),
      })),
      unread: rows.filter((r) => r.unseen > 0).length,
    });
  }

  /** What owners wrote that nobody here has read, for Today (T253). */
  private async unreadChats(): Promise<Map<string, { count: number; at: string }>> {
    const result = await this.db.tx.execute(sql`
      select tenant_id, count(*) as count, max(created_at) as at from public.billing_messages
      where "from" = 'owner' and seen_at is null group by tenant_id`);
    return new Map(
      z
        .array(z.object({ tenant_id: z.string(), count: Num, at: TimeSchema }))
        .parse(result.rows)
        .map((r) => [r.tenant_id, { count: r.count, at: iso(r.at) ?? '' }]),
    );
  }

  async leads(): Promise<AdminLead[]> {
    const result = await this.db.tx.execute(sql`
      select id, full_name, shop_name, shop_kind, email, phone, created_at, channel, campaign, contacted_at
      from public.signup_leads where tenant_id is null order by created_at desc limit 500`);
    return LeadRowSchema.array()
      .parse(result.rows)
      .map((l) =>
        AdminLeadSchema.parse({
          id: l.id,
          fullName: l.full_name ?? adminWords.noName,
          named: l.full_name !== null,
          shopName: l.shop_name,
          shopKind: l.shop_kind,
          email: l.email,
          phone: l.phone,
          createdAt: iso(l.created_at),
          source: { channel: l.channel, campaign: l.campaign },
          contactedAt: iso(l.contacted_at),
        }),
      );
  }

  /** Every shop's plan payments, newest first; `where` narrows them (alias p). */
  async payments(where: SQL = sql``): Promise<AdminPayment[]> {
    const result = await this.db.tx.execute(sql`
      select p.tenant_id, p.id, coalesce(t.name, p.shop_name) as name, coalesce(t.is_test, false) as is_test,
        (select b.text from public.billing_messages b
          where b.payment_id = p.id and b.kind = 'approved' order by b.created_at desc limit 1) as note
      from public.plan_payments p left join public.tenants t on t.id = p.tenant_id
      ${where}
      order by p.created_at desc limit 500`);
    const rows = z
      .array(
        z.object({
          tenant_id: z.string().nullable(),
          id: z.string(),
          name: z.string(),
          is_test: z.boolean(),
          note: z.string().nullable(),
        }),
      )
      .parse(result.rows);
    const byShop = new Map<string | null, Awaited<ReturnType<PlanReader['payments']>>>();
    const out: AdminPayment[] = [];
    for (const r of rows) {
      let list = byShop.get(r.tenant_id);
      if (!list) {
        list = await this.plans.payments(r.tenant_id);
        byShop.set(r.tenant_id, list);
      }
      const p = list.find((x) => x.id === r.id);
      if (!p) continue;
      out.push({
        ...p,
        shopId: r.tenant_id,
        shopName: r.name,
        note: r.note ? r.note.slice(0, 120) : null,
        isTest: r.is_test,
      });
    }
    return out;
  }

  async paymentList(view: AdminPaymentView): Promise<AdminPaymentList> {
    const all = await this.payments();
    const toCheck = all.filter((p) => p.status === 'pending');
    return AdminPaymentListSchema.parse({
      // To check: oldest first, so a payment near Meta's 7 days is seen first (T118).
      rows: view === 'to_check' ? [...toCheck].reverse() : all,
      toCheck: toCheck.length,
      monthTotal: await this.monthTotal(),
    });
  }

  /** Approved this Manila month, test shops left out (T118 Q7). */
  async monthTotal(): Promise<number> {
    const month = manilaDate(new Date()).slice(0, 7);
    const result = await this.db.tx.execute(sql`
      select coalesce(sum(p.amount), 0) as total from public.plan_payments p
      left join public.tenants t on t.id = p.tenant_id
      where p.status = 'approved' and not coalesce(t.is_test, false)
        and to_char(p.decided_at at time zone 'Asia/Manila', 'YYYY-MM') = ${month}`);
    return z.array(z.object({ total: Num })).parse(result.rows)[0]?.total ?? 0;
  }

  /** Approved plan money per Manila month, the last 6 months, test shops left out (Today A, T132). */
  async moneyByMonth(): Promise<{ month: string; amount: number }[]> {
    const months = lastMonths(new Date(), 6);
    const result = await this.db.tx.execute(sql`
      select to_char(p.decided_at at time zone 'Asia/Manila', 'YYYY-MM') as month,
        coalesce(sum(p.amount), 0) as total
      from public.plan_payments p
      left join public.tenants t on t.id = p.tenant_id
      where p.status = 'approved' and not coalesce(t.is_test, false) and p.decided_at is not null
        and to_char(p.decided_at at time zone 'Asia/Manila', 'YYYY-MM') >= ${months[0] ?? ''}
      group by 1`);
    const totals = new Map(
      z
        .array(z.object({ month: z.string(), total: Num }))
        .parse(result.rows)
        .map((r) => [r.month, r.total]),
    );
    return months.map((month) => ({ month, amount: totals.get(month) ?? 0 }));
  }

  async today(): Promise<AdminToday> {
    const rows = (await this.rows()).map((r) => r.row);
    const counted = rows.filter((r) => !r.isTest && !r.hasDemoData);
    const paying = (r: AdminShopRow) =>
      r.stage === 'live' && r.paidUntil !== null && r.planStatus !== 'paused';
    const funnel = await this.db.tx.execute(sql`
      select
        -- Real visits only: our own test events never count (audit S11).
        (select count(*) from public.track_events
          where name = 'PageView' and not test and created_at > now() - interval '30 days') as visits,
        (select count(*) from public.signup_leads where created_at > now() - interval '30 days') as leads,
        (select count(*) from public.tenants
          where created_at > now() - interval '30 days' and not is_demo and not is_test) as signed_up,
        (select count(*) from public.tenants where created_at > now() - interval '30 days'
          and not is_demo and not is_test and live_at is not null) as live,
        (select count(distinct t.id) from public.tenants t join public.plan_payments p on p.tenant_id = t.id
          where t.created_at > now() - interval '30 days' and not t.is_demo and not t.is_test
            and p.status = 'approved') as paying,
        (select count(*) from public.track_events where status = 'failed') as failed`);
    const f = z
      .array(
        z.object({
          visits: Num,
          leads: Num,
          signed_up: Num,
          live: Num,
          paying: Num,
          failed: Num,
        }),
      )
      .parse(funnel.rows)[0];
    return AdminTodaySchema.parse({
      needs: await this.needs(rows, f?.failed ?? 0),
      liveShops: counted.filter((r) => r.stage === 'live').length,
      payingShops: counted.filter(paying).length,
      collectedThisMonth: await this.monthTotal(),
      moneyByMonth: await this.moneyByMonth(),
      emails: { sent: await this.emailCount.sentOn(), limit: EMAIL_DAILY_LIMIT },
      monthlyRunRate: counted.filter(paying).reduce((sum, r) => sum + r.priceMonthly, 0),
      funnel: {
        visits: f?.visits ?? 0,
        // Every sign-up starts as a lead (step 1), so the leads count already holds the shops.
        leads: Math.max(f?.leads ?? 0, f?.signed_up ?? 0),
        signedUp: f?.signed_up ?? 0,
        live: f?.live ?? 0,
        paying: f?.paying ?? 0,
      },
    });
  }

  /** Today's list (one rule with the Shops chip, in core). */
  private async needs(rows: AdminShopRow[], failed?: number): Promise<AdminNeed[]> {
    const failedEvents =
      failed ??
      z
        .array(z.object({ n: Num }))
        .parse(
          (
            await this.db.tx.execute(
              sql`select count(*) as n from public.track_events where status = 'failed'`,
            )
          ).rows,
        )[0]?.n ??
      0;
    return adminNeeds(rows, {
      now: new Date(),
      failedEvents,
      deleteRequests: await this.deleteRequests(),
      skipDemo: true,
      unread: await this.unreadChats(),
    });
  }

  /** Owners who asked to delete their shop from Settings, newest request per shop (audit S15). */
  private async deleteRequests(): Promise<Map<string, string>> {
    const result = await this.db.tx.execute(sql`
      select tenant_id, max(at) as at from public.audit_log
      where action = 'account.delete_request' and tenant_id is not null
        and at > now() - interval '90 days'
      group by tenant_id`);
    return new Map(
      z
        .array(z.object({ tenant_id: z.string(), at: TimeSchema }))
        .parse(result.rows)
        .map((r) => [r.tenant_id, iso(r.at)]),
    );
  }

  /**
   * Super Admin › Offline phones (T182, blueprint 10.3): every phone still turned on, across shops, from its
   * last heartbeat. Phones that need a look first (not seen for 3 days with sales on them, then an unsent
   * sale over a day old), then the oldest unsent sale. Counts and times only, never a customer.
   */
  async offlineDevices(): Promise<AdminOfflineDevices> {
    const result = await this.db.tx.execute(sql`
      select d.id, d.tenant_id, t.name as shop_name, t.is_test, d.label, d.name, d.installed, d.persisted,
        d.armed_at, d.last_seen_at, d.last_queued, d.last_needs_check, d.last_quarantined,
        d.last_oldest_at, d.build
      from public.offline_devices d
      join public.tenants t on t.id = d.tenant_id
      where d.revoked_at is null`);
    const rows = z
      .array(
        z.object({
          id: z.string(),
          tenant_id: z.string(),
          shop_name: z.string(),
          is_test: z.boolean(),
          label: z.string(),
          name: z.string(),
          installed: z.boolean(),
          persisted: z.boolean().nullable(),
          armed_at: TimeSchema,
          last_seen_at: TimeSchema.nullable(),
          last_queued: z.number(),
          last_needs_check: z.number(),
          last_quarantined: z.number(),
          last_oldest_at: TimeSchema.nullable(),
          build: z.string().nullable(),
        }),
      )
      .parse(result.rows)
      .map((r) => ({
        id: r.id,
        shopId: r.tenant_id,
        shopName: r.shop_name,
        isTest: r.is_test,
        label: r.label,
        name: r.name,
        installed: r.installed,
        persisted: r.persisted,
        armedAt: iso(r.armed_at),
        lastSeenAt: r.last_seen_at === null ? null : iso(r.last_seen_at),
        lastQueued: r.last_queued,
        lastNeedsCheck: r.last_needs_check,
        lastQuarantined: r.last_quarantined,
        lastOldestAt: r.last_oldest_at === null ? null : iso(r.last_oldest_at),
        build: r.build,
      }));
    const now = new Date();
    const rank = (d: (typeof rows)[number]) => {
      const alarm = offlineDeviceAlarm(d, now);
      return alarm === 'not_seen' ? 0 : alarm === 'old_queue' ? 1 : 2;
    };
    rows.sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.lastOldestAt ?? '9999').localeCompare(b.lastOldestAt ?? '9999') ||
        a.shopName.localeCompare(b.shopName) ||
        a.label.localeCompare(b.label),
    );
    return AdminOfflineDevicesSchema.parse({ rows });
  }

  async tracking(): Promise<TrackingSummary> {
    const settings = await this.db.tx.execute(
      sql`select tracking_sending, tracking_test_mode from public.platform_settings limit 1`,
    );
    const s = z
      .array(z.object({ tracking_sending: z.boolean(), tracking_test_mode: z.boolean() }))
      .parse(settings.rows)[0];
    const events = await this.db.tx.execute(sql`
      select e.id, e.name, e.event_id, e.event_time, e.via, e.status, e.problem, e.value, e.test,
        t.name as shop_name, l.phone as lead_phone
      from public.track_events e
      left join public.tenants t on t.id = e.tenant_id
      left join public.signup_leads l on l.id = e.lead_id
      order by e.created_at desc limit 60`);
    const facts = await this.db.tx.execute(sql`
      select (select max(sent_at) from public.track_events where status = 'sent') as last_sent,
        (select count(*) from public.track_events where status = 'failed') as failed`);
    const fact = z
      .array(z.object({ last_sent: TimeSchema.nullable(), failed: Num }))
      .parse(facts.rows)[0];
    return TrackingSummarySchema.parse({
      connected: this.meta.connected,
      sending: s?.tracking_sending ?? false,
      testMode: s?.tracking_test_mode ?? true,
      testCodeSet: this.meta.testCodeSet,
      lastEventAt: iso(fact?.last_sent ?? null),
      byAd: await this.byAd(),
      daily: await this.daily(),
      events: EventRowSchema.array()
        .parse(events.rows)
        .map((e) => ({
          id: e.id,
          name: e.name,
          eventId: e.event_id,
          at: iso(e.event_time),
          via: e.via,
          status: e.status,
          // The shop's name, or a lead's masked mobile: never a person's details in full.
          subject: (e.shop_name ?? (e.lead_phone ? maskPhone(e.lead_phone) : maskPhone(''))).slice(
            0,
            80,
          ),
          value: e.value,
          problem: e.problem,
          test: e.test,
        })),
      failed: fact?.failed ?? 0,
    });
  }

  private async byAd() {
    const result = await this.db.tx.execute(sql`
      with l as (
        select coalesce(campaign, '') as k, count(*) as leads from public.signup_leads group by 1
      ), s as (
        select coalesce(t.campaign, '') as k, count(*) as signed_up, count(t.live_at) as live,
          count(*) filter (where exists (
            select 1 from public.plan_payments p where p.tenant_id = t.id and p.status = 'approved'
          )) as paying,
          coalesce(sum((select sum(p.amount) from public.plan_payments p
            where p.tenant_id = t.id and p.status = 'approved')), 0) as money
        from public.tenants t
        where not t.is_demo and not t.is_test
        group by 1
      )
      -- One row per ad ('' = no ad). Each shop counts once however many payments it has.
      select nullif(coalesce(l.k, s.k), '') as campaign, coalesce(l.leads, 0) as leads,
        coalesce(s.signed_up, 0) as signed_up, coalesce(s.live, 0) as live, coalesce(s.paying, 0) as paying,
        coalesce(s.money, 0) as money
      from l full join s on l.k = s.k
      order by (coalesce(l.k, s.k) = ''), coalesce(l.leads, 0) desc
      limit 30`);
    return z
      .array(
        z.object({
          campaign: z.string().nullable(),
          leads: Num,
          signed_up: Num,
          live: Num,
          paying: Num,
          money: Num,
        }),
      )
      .parse(result.rows)
      .map((r) => ({
        campaign: r.campaign,
        leads: Math.max(r.leads, r.signed_up),
        signedUp: r.signed_up,
        live: r.live,
        paying: r.paying,
        money: r.money,
      }));
  }

  /** Leads, sign-ups and first approved payments per Manila day, the last 30 days (Tracking B). */
  private async daily() {
    const today = manilaDate(new Date());
    const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
    const from = days[0] ?? today;
    const result = await this.db.tx.execute(sql`
      select d.day,
        (select count(*) from public.signup_leads l
          where (l.created_at at time zone 'Asia/Manila')::date = d.day) as leads,
        (select count(*) from public.tenants t where not t.is_demo and not t.is_test
          and (t.created_at at time zone 'Asia/Manila')::date = d.day) as signed_up,
        (select count(*) from public.tenants t where not t.is_demo and not t.is_test
          and (select (min(p.decided_at) at time zone 'Asia/Manila')::date from public.plan_payments p
            where p.tenant_id = t.id and p.status = 'approved') = d.day) as paying
      from generate_series(${from}::date, ${today}::date, interval '1 day') as g(x)
      cross join lateral (select g.x::date as day) d
      order by d.day`);
    return z
      .array(z.object({ day: TimeSchema, leads: Num, signed_up: Num, paying: Num }))
      .parse(result.rows)
      .map((r) => ({
        day: typeof r.day === 'string' ? r.day.slice(0, 10) : manilaDate(r.day),
        leads: Math.max(r.leads, r.signed_up),
        signedUp: r.signed_up,
        paying: r.paying,
      }));
  }

  private async openLeadCount(): Promise<number> {
    const result = await this.db.tx.execute(
      sql`select count(*) as n from public.signup_leads where tenant_id is null`,
    );
    return z.array(z.object({ n: Num })).parse(result.rows)[0]?.n ?? 0;
  }

  /** The owner's sign-in email (not their alert email), for the set-password code (S10). */
  async ownerLoginEmail(shopId: string): Promise<string | null> {
    const result = await this.db.tx.execute(sql`
      select tm.user_id from public.tenant_members tm
      where tm.tenant_id = ${shopId}::uuid and tm.role = 'owner' order by tm.created_at limit 1`);
    const ownerId = z.array(z.object({ user_id: z.string() })).parse(result.rows)[0]?.user_id;
    return ownerId ? this.auth.getUserEmail(ownerId) : null;
  }

  private async ownerEmail(userId: string): Promise<string | null> {
    const hit = this.emails.get(userId);
    if (hit && hit.until > Date.now()) return hit.email;
    const email = await this.auth.getUserEmail(userId);
    this.emails.set(userId, { email, until: Date.now() + 10 * 60_000 });
    return email;
  }
}
