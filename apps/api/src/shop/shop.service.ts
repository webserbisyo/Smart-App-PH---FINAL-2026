import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  founderEmailWords,
  manilaDate,
  canAskToGoLive,
  defaultVariantTemplates,
  isShopSlug,
  metaEventId,
  MyShopSchema,
  newShopContent,
  OwnerOnboardingSchema,
  PlanOfferSchema,
  SETUP_MIN_ITEMS,
  ShopStageEnum,
  slugCandidates,
  StorefrontContentSchema,
  type MyShop,
  type OnboardingStep,
  type OwnerOnboarding,
  type PlanOffer,
  type BrowserTrackEvent,
  type OwnerStep,
  type RegisterShopData,
  type SignupLeadData,
  type SignupLeadResult,
  type TrackInput,
} from '@smartapp/core';
import { and, count, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { AUTH_PROVIDER, type AuthProvider } from '../auth/auth-provider.js';
import { Db } from '../db/db.service.js';
import { FounderAlert } from '../email/founder-alert.js';
import {
  items,
  openingHours,
  paymentAccounts,
  platformSettings,
  profiles,
  shopSettings,
  signupLeads,
  storefrontContent,
  supportSessions,
  tenantMembers,
  tenants,
  variantTemplates,
  variantTemplateValues,
} from '../db/generated/schema.js';
import type { CallerUser } from '../auth/caller.js';
import { shopTier } from '../platform/plan-columns.js';
import { TrackWriter } from '../platform/track-writer.js';

const SavedLeadSchema = z.object({ lead_id: z.string(), is_new: z.boolean() });
const OwnerSetupSchema = z.object({ has_name: z.boolean(), has_password: z.boolean() });

/** The visitor's or owner's own request, for Meta (T118 Q2): never the founder's. */
export interface RequestClient {
  ip: string | null;
  ua: string | null;
  // A Super Admin is signed in (the founder trying sign-up): events are kept as skipped (T118 section 4.3).
  adminCaller: boolean;
}

// The browser may report these on /track; Lead and CompleteRegistration come with their own steps.
const TRACKED_BY_BROWSER: readonly BrowserTrackEvent[] = ['PageView', 'Contact'];

/**
 * Shops: their links, sign-up and going live (api.md "Shop" and "Sign-up and going live"). Every method runs
 * inside the request's transaction (ScopeInterceptor), so registerShop's rows all land or none do (X11).
 */
@Injectable()
export class ShopService {
  constructor(
    @Inject(Db) private readonly db: Db,
    @Inject(TrackWriter) private readonly track: TrackWriter,
    @Inject(AUTH_PROVIDER) private readonly auth: AuthProvider,
    @Inject(FounderAlert) private readonly founder: FounderAlert,
  ) {}

  async isSlugFree(slug: string): Promise<boolean> {
    if (!isShopSlug(slug)) return false;
    const result = await this.db.tx.execute<{ free: boolean }>(
      sql`select private.slug_is_free(${slug}) as free`,
    );
    return result.rows[0]?.free === true;
  }

  /** T261: the free trial length set in Super Admin › Setup, for sign-up, the landing page, Plans and Terms. */
  async planOffer(): Promise<PlanOffer> {
    const result = await this.db.tx.execute(
      sql`select trial_days from public.platform_settings limit 1`,
    );
    const row = z.object({ trial_days: z.number() }).array().parse(result.rows)[0];
    if (!row) throw notFound();
    return PlanOfferSchema.parse({ trialDays: row.trial_days });
  }

  /** The signed-in owner's shop or null (sign-up stopped before the shop step). In help mode, the helped shop. */
  async getMyShop(user: CallerUser): Promise<MyShop | null> {
    const shopId = this.db.helping ? this.db.shopId : await this.shopIdOf(user.id);
    if (!shopId) return null;
    await this.db.useShop(shopId);
    const [row] = await this.db.tx
      .select({
        id: tenants.id,
        slug: tenants.slug,
        name: tenants.name,
        kind: tenants.kind,
        stage: tenants.stage,
        isDemo: tenants.isDemo,
      })
      .from(tenants)
      .where(eq(tenants.id, shopId));
    return row ? MyShopSchema.parse({ ...row, plan: await shopTier(this.db, shopId) }) : null;
  }

  /**
   * Sign-up step 2 (T89, T249): saved before any account exists, with Meta's Lead (the browser's event id). One
   * open lead per email (T132): asking again, or starting over later, updates the same lead and sends no second
   * Lead. A corrected email is a new lead row, but the page says its Lead already went (`leadSent`).
   */
  /** Whether this email already owns or works at a shop (sign-up step 1 and the account step, T134). */
  async accountHasShop(email: string): Promise<boolean> {
    const result = await this.db.tx.execute(
      sql`select private.account_has_shop(${email}) as has_shop`,
    );
    return z.array(z.object({ has_shop: z.boolean() })).parse(result.rows)[0]?.has_shop === true;
  }

  async saveSignupLead(input: SignupLeadData, client: RequestClient): Promise<SignupLeadResult> {
    // An owner who already has a shop is told to log in: no new lead, no Meta Lead (audit S2).
    if (await this.accountHasShop(input.email)) throw new ApiFailure('email_taken', 409);
    // A trusted function: the API's role may add a lead but not read one back (RLS).
    const result = await this.db.tx.execute(sql`
      select lead_id, is_new from private.save_signup_lead(
        ${input.fullName}, ${input.email}, ${input.phone}, ${input.termsVersion},
        ${input.source.channel}, ${input.source.campaign}, ${input.fbp}, ${input.fbc},
        ${input.shopName}, ${input.shopKind})`);
    const saved = SavedLeadSchema.array().parse(result.rows)[0];
    if (!saved) throw new ApiFailure('unknown', 500);
    const leadId = saved.lead_id;
    if (!saved.is_new || input.leadSent) return { leadId, isNew: false };
    await this.track.write({
      name: 'Lead',
      eventId: input.eventId,
      via: 'browser_server',
      status: 'queued',
      tenantId: null,
      leadId,
      person: {
        email: input.email,
        phone: input.phone,
        fullName: input.fullName,
        externalId: leadId,
        fbp: input.fbp,
        fbc: input.fbc,
      },
      pageUrl: input.pageUrl,
      actionSource: 'website',
      causedBy: 'visitor',
      client,
      block: { adminCaller: client.adminCaller },
    });
    return { leadId, isNew: true };
  }

  /** The sign-up page's PageView and Contact (T90): kept for the sender, never answered with Meta's reply. */
  async trackBrowser(input: TrackInput, client: RequestClient): Promise<void> {
    if (!TRACKED_BY_BROWSER.includes(input.name)) return;
    await this.track.write({
      name: input.name,
      eventId: input.eventId,
      via: 'browser_server',
      status: 'queued',
      tenantId: null,
      person: { fbp: input.fbp, fbc: input.fbc },
      pageUrl: input.pageUrl,
      actionSource: 'website',
      causedBy: 'visitor',
      client,
      block: { adminCaller: client.adminCaller },
    });
  }

  /**
   * Sign-up step 3, after the email code (X11): the shop, its owner, its settings and look rows, and the
   * lead hand-over, in one transaction. The price comes from platform_settings, never from the browser. The
   * city, the owner's name and a password may all come later (T249): Ask to go live waits for them.
   */
  async registerShop(
    user: CallerUser,
    input: RegisterShopData,
    client: RequestClient,
  ): Promise<OwnerOnboarding> {
    // The Super Admin never gets a shop from sign-up (T135). Demo shop logins do, from `seed:scenarios`
    // only: the sign-up page sends them to their dashboard instead (T133).
    if (user.isAdmin) throw new ApiFailure('not_allowed', 403);
    // A double tap or a second tab waits here, then finds the first one's shop (T135): one answer, not a
    // "link taken" error for a shop that was made.
    await this.db.tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${user.id}, 35))`);
    if (await this.shopIdOf(user.id)) throw new ApiFailure('already_has_shop', 409);
    const [platform] = await this.db.tx
      .select({ priceMonthly: platformSettings.priceMonthly })
      .from(platformSettings)
      .limit(1);
    if (!platform) throw new ApiFailure('unknown', 500);

    const slug = await this.freeSlug(input.shop.shopName, input.shop.city);
    const shopId = randomUUID();
    await this.db.useShop(shopId);

    // The owner's open lead, found by their confirmed email even when the page lost its id (T132).
    const lead = await this.claimLead(input.leadId, user.email);
    await this.db.tx.insert(tenants).values({
      id: shopId,
      slug,
      name: input.shop.shopName,
      kind: input.shop.kind,
      city: input.shop.city,
      facebookPage: input.shop.facebookPage,
      channel: lead?.channel ?? 'direct',
      campaign: lead?.campaign ?? null,
      priceMonthly: platform.priceMonthly,
    });
    await this.db.tx
      .insert(tenantMembers)
      .values({ tenantId: shopId, userId: user.id, role: 'owner' });
    await this.db.tx.insert(shopSettings).values({ tenantId: shopId });
    const content = StorefrontContentSchema.parse(newShopContent(input.shop.brandColor));
    await this.db.tx
      .insert(storefrontContent)
      .values({ tenantId: shopId, draft: content, published: content });
    // The kind's ready-made variants (Size, Cup size...), as a new shop on sample data starts with.
    for (const [i, template] of defaultVariantTemplates(input.shop.kind).entries()) {
      const templateId = randomUUID();
      // The list shows them oldest first; a millisecond apart keeps the kind's own order.
      await this.db.tx.insert(variantTemplates).values({
        id: templateId,
        tenantId: shopId,
        name: template.name,
        createdAt: sql`now() + make_interval(secs => ${i} / 1000.0)`,
      });
      await this.db.tx.insert(variantTemplateValues).values(
        template.options.map((option, sort) => ({
          tenantId: shopId,
          templateId,
          label: option.name,
          sort,
        })),
      );
    }
    if (lead?.phone) {
      await this.db.tx
        .update(profiles)
        .set({ phone: lead.phone, updatedAt: sql`now()` })
        .where(eq(profiles.id, user.id));
    }
    const fromLead = lead ? await this.leadCookies(shopId) : null;
    // A name typed at sign up before T249 reaches the profile only when it has none: never a guess, never
    // over a name the person saved themselves.
    if (fromLead?.fullName) {
      await this.db.tx
        .update(profiles)
        .set({ fullName: fromLead.fullName, updatedAt: sql`now()` })
        .where(and(eq(profiles.id, user.id), isNull(profiles.fullName)));
    }
    // Last, so a refused password undoes the whole shop with the transaction.
    if (input.password) {
      await this.db.tx
        .update(profiles)
        .set({ passwordSetAt: sql`now()` })
        .where(eq(profiles.id, user.id));
      await this.auth.setPassword(user.id, input.password);
    }
    await this.track.write({
      name: 'CompleteRegistration',
      eventId: input.eventId,
      via: 'browser_server',
      status: 'queued',
      tenantId: shopId,
      // The lead really claimed, never the page's id (it may be gone, audit S9).
      leadId: lead?.id ?? null,
      person: {
        email: user.email,
        phone: lead?.phone ?? null,
        fullName: user.fullName ?? fromLead?.fullName ?? null,
        city: input.shop.city || null,
        // One id for the person on every step (review 12-14 #4): the lead's, as Meta first heard it on Lead.
        externalId: lead?.id ?? user.id,
        fbp: input.fbp ?? fromLead?.fbp ?? null,
        fbc: input.fbc ?? fromLead?.fbc ?? null,
      },
      pageUrl: input.pageUrl,
      actionSource: 'website',
      causedBy: 'owner',
      client,
      block: { adminCaller: client.adminCaller || user.isAdmin },
    });
    return this.onboardingOf(shopId);
  }

  async getOnboarding(shopId: string): Promise<OwnerOnboarding> {
    return this.onboardingOf(shopId);
  }

  async askToGoLive(
    shopId: string,
    user: CallerUser,
    client: RequestClient,
  ): Promise<OwnerOnboarding> {
    const current = await this.onboardingOf(shopId);
    if (!canAskToGoLive(current.stage, current.steps, current.ownerSteps))
      throw new ApiFailure('setup_incomplete', 409);
    await this.db.tx
      .update(tenants)
      .set({ stage: 'asked', askedAt: sql`now()`, updatedAt: sql`now()` })
      .where(eq(tenants.id, shopId));
    const [shop] = await this.db.tx
      .select({
        name: tenants.name,
        city: tenants.city,
        isDemo: tenants.isDemo,
        isTest: tenants.isTest,
      })
      .from(tenants)
      .where(eq(tenants.id, shopId));
    const helping = this.db.helping !== null;
    const cookies = await this.leadCookies(shopId);
    const [owner] = await this.db.tx
      .select({ phone: profiles.phone, fullName: profiles.fullName })
      .from(profiles)
      .where(eq(profiles.id, user.id));
    await this.track.write({
      name: 'SubmitApplication',
      eventId: metaEventId('SubmitApplication', shopId),
      via: 'server',
      status: 'queued',
      tenantId: shopId,
      person: {
        email: user.email,
        phone: owner?.phone ?? null,
        // The name on the checklist, not the login's: a short sign up's login has none (T249).
        fullName: owner?.fullName ?? user.fullName,
        city: shop?.city || null,
        externalId: cookies?.id ?? user.id,
        fbp: cookies?.fbp ?? null,
        fbc: cookies?.fbc ?? null,
      },
      actionSource: 'website',
      causedBy: 'owner',
      client,
      block: {
        adminCaller: !helping && client.adminCaller,
        helpMode: helping,
        isDemo: shop?.isDemo === true,
        isTest: shop?.isTest === true,
      },
    });
    // The founder does this step, so they hear about it at once (T253). A shop asks once.
    if (shop && !shop.isDemo && !helping)
      this.founder.tell(
        {
          subject: founderEmailWords.goLiveSubject(shop.name),
          line: founderEmailWords.goLiveLine(shop.name),
          path: `/admin/shops?shop=${shopId}`,
        },
        `smartapp-go-live-${shopId}-${manilaDate(new Date())}`,
      );
    return this.onboardingOf(shopId);
  }

  /** The shop's sign-up lead: Meta's own cookies, so later events match the same person, and the typed name. */
  private async leadCookies(shopId: string): Promise<{
    id: string;
    fbp: string | null;
    fbc: string | null;
    fullName: string | null;
  } | null> {
    const [lead] = await this.db.tx
      .select({
        id: signupLeads.id,
        fbp: signupLeads.fbp,
        fbc: signupLeads.fbc,
        fullName: signupLeads.fullName,
      })
      .from(signupLeads)
      .where(eq(signupLeads.tenantId, shopId))
      .orderBy(desc(signupLeads.createdAt))
      .limit(1);
    return lead ?? null;
  }

  /** The owner's mobile on their profile (a shop the founder makes for a client). */
  async setOwnerPhone(userId: string, phone: string): Promise<void> {
    await this.db.tx
      .update(profiles)
      .set({ phone, updatedAt: sql`now()` })
      .where(eq(profiles.id, userId));
  }

  /** The shop an owner just made; Not found when there is none. */
  async shopOfOwner(userId: string): Promise<string> {
    const shopId = await this.shopIdOf(userId);
    if (!shopId) throw notFound();
    return shopId;
  }

  private async shopIdOf(userId: string): Promise<string | null> {
    const [member] = await this.db.tx
      .select({ tenantId: tenantMembers.tenantId })
      .from(tenantMembers)
      .where(eq(tenantMembers.userId, userId))
      .limit(1);
    return member?.tenantId ?? null;
  }

  /** The first free link for this name; a random ending when the name and its city are all taken. */
  private async freeSlug(name: string, city: string): Promise<string> {
    for (const candidate of slugCandidates(name, city)) {
      if (await this.isSlugFree(candidate)) return candidate;
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      const [first] = slugCandidates(name, city);
      const root = (first ?? 'shop').slice(0, 34).replace(/-+$/, '');
      const candidate = `${root}-${randomUUID().slice(0, 5)}`;
      if (await this.isSlugFree(candidate)) return candidate;
    }
    throw new ApiFailure('slug_taken', 409);
  }

  private async claimLead(
    leadId: string | null,
    email: string,
  ): Promise<{ id: string; channel: string; campaign: string | null; phone: string } | null> {
    const result = await this.db.tx.execute<{
      id: string;
      channel: string;
      campaign: string | null;
      phone: string;
    }>(
      sql`select id, channel, campaign, phone from private.claim_signup_lead(${leadId}::uuid, ${email})`,
    );
    return result.rows[0] ?? null;
  }

  private async onboardingOf(shopId: string): Promise<OwnerOnboarding> {
    const [shop] = await this.db.tx
      .select({
        stage: tenants.stage,
        askedAt: tenants.askedAt,
        liveAt: tenants.liveAt,
        city: tenants.city,
        facebookPage: tenants.facebookPage,
        facebookUrl: shopSettings.facebookUrl,
      })
      .from(tenants)
      .leftJoin(shopSettings, eq(shopSettings.tenantId, tenants.id))
      .where(eq(tenants.id, shopId));
    if (!shop) throw notFound();

    const [activeItems] = await this.db.tx
      .select({ n: count() })
      .from(items)
      .where(and(eq(items.tenantId, shopId), eq(items.status, 'active')));
    const [content] = await this.db.tx
      .select({ published: storefrontContent.published })
      .from(storefrontContent)
      .where(eq(storefrontContent.tenantId, shopId));
    const [hours] = await this.db.tx
      .select({ n: count() })
      .from(openingHours)
      .where(eq(openingHours.tenantId, shopId));
    const [payments] = await this.db.tx
      .select({ n: count() })
      .from(paymentAccounts)
      .where(and(eq(paymentAccounts.tenantId, shopId), isNull(paymentAccounts.removedAt)));
    const [help] = await this.db.tx
      .select({ n: count() })
      .from(supportSessions)
      .where(
        and(
          eq(supportSessions.tenantId, shopId),
          isNull(supportSessions.endedAt),
          gt(supportSessions.endsAt, sql`now()`),
        ),
      );

    // The owner's own two facts through a trusted function: in help mode the signed-in person is the founder.
    const setup = await this.db.tx.execute(
      sql`select has_name, has_password from private.shop_owner_setup()`,
    );
    const owner = OwnerSetupSchema.array().parse(setup.rows)[0];

    const published = StorefrontContentSchema.safeParse(content?.published);
    const steps: OnboardingStep[] = [
      { step: 'items', done: (activeItems?.n ?? 0) >= SETUP_MIN_ITEMS },
      { step: 'look', done: published.success && published.data.logo !== null },
      { step: 'hours', done: (hours?.n ?? 0) > 0 },
      { step: 'payments', done: (payments?.n ?? 0) > 0 },
    ];
    const ownerSteps: OwnerStep[] = [
      { step: 'name', done: owner?.has_name === true },
      { step: 'city', done: shop.city !== '' },
      { step: 'password', done: owner?.has_password === true },
    ];
    return OwnerOnboardingSchema.parse({
      stage: ShopStageEnum.parse(shop.stage),
      askedAt: shop.askedAt ? new Date(shop.askedAt).toISOString() : null,
      liveAt: shop.liveAt ? new Date(shop.liveAt).toISOString() : null,
      steps,
      ownerSteps,
      facebook: Boolean(shop.facebookUrl ?? shop.facebookPage),
      helpedNow: (help?.n ?? 0) > 0,
    });
  }
}
