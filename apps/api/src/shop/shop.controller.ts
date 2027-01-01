import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ChangeShopLinkInputSchema,
  RegisterShopInputSchema,
  SignupLeadInputSchema,
  TrackInputSchema,
  type ChangeShopLinkInput,
  type MyShop,
  type OwnerOnboarding,
  type PlanOffer,
  type RegisterShopData,
  type ShopLink,
  type SignupLeadData,
  type SignupLeadResult,
  type TrackInput,
  type Ok,
} from '@smartapp/core';
import type { Request } from 'express';
import type { CallerShop, CallerUser } from '../auth/caller.js';
import {
  Can,
  CurrentShop,
  CurrentUser,
  MaybeUser,
  NoTransaction,
  Public,
} from '../auth/decorators.js';
import { Db } from '../db/db.service.js';
import { userAgentOf } from '../platform/track-writer.js';
import { ShopLinkService } from './shop-link.service.js';
import { ShopService, type RequestClient } from './shop.service.js';

function clientOf(req: Request, user: CallerUser | null): RequestClient {
  return {
    ip: req.ip ?? null,
    ua: userAgentOf(req.headers['user-agent']),
    adminCaller: user?.isAdmin === true,
  };
}

const SIGNUP_LIMIT = { default: { limit: 10, ttl: 60_000 } };
// Changing the shop link (T263): a few corrections are fine, a script trying names is not.
const LINK_LIMIT = { default: { limit: 10, ttl: 60_000 } };

@Controller()
export class ShopController {
  constructor(
    @Inject(ShopService) private readonly shops: ShopService,
    @Inject(ShopLinkService) private readonly links: ShopLinkService,
    @Inject(Db) private readonly db: Db,
  ) {}

  @Get('slugs/:slug')
  @Public()
  async isSlugFree(@Param('slug') slug: string): Promise<{ free: boolean }> {
    return { free: await this.shops.isSlugFree(slug.toLowerCase()) };
  }

  /** T261: the free trial days from Super Admin › Setup. Sign-up, the landing page, Plans and Terms read it. */
  @Get('signup/offer')
  @Public()
  planOffer(): Promise<PlanOffer> {
    return this.shops.planOffer();
  }

  @Get('owner/shop')
  @Can('account')
  async getMyShop(@CurrentUser() user: CallerUser): Promise<{ shop: MyShop | null }> {
    return { shop: await this.shops.getMyShop(user) };
  }

  /** The shop's link, the ones it had before, and when it may change again (T263). */
  @Get('owner/shop/link')
  @Can('settings:manage')
  getShopLink(): Promise<ShopLink> {
    return this.links.read();
  }

  @Put('owner/shop/link')
  @Can('settings:manage')
  @Throttle(LINK_LIMIT)
  changeShopLink(
    @Body({ schema: ChangeShopLinkInputSchema }) body: ChangeShopLinkInput,
  ): Promise<ShopLink> {
    return this.links.change(body.slug);
  }

  @Post('signup/leads')
  @Public()
  @HttpCode(201)
  @Throttle(SIGNUP_LIMIT)
  saveSignupLead(
    @Req() req: Request,
    @MaybeUser() user: CallerUser | null,
    @Body({ schema: SignupLeadInputSchema }) body: SignupLeadData,
  ): Promise<SignupLeadResult> {
    return this.shops.saveSignupLead(body, clientOf(req, user));
  }

  /**
   * The sign-up page's Meta events (T90, T118). Kept in the outbox and answered at once, so the page never
   * waits on Meta; the sender job sends them on to the Conversions API.
   */
  @Post('track')
  @Public()
  @NoTransaction()
  @HttpCode(200)
  @Throttle(SIGNUP_LIMIT)
  async track(
    @Req() req: Request,
    @MaybeUser() user: CallerUser | null,
    @Body({ schema: TrackInputSchema }) body: TrackInput,
  ): Promise<Ok> {
    await this.db.run({ userId: null, shopId: null, role: 'api' }, () =>
      this.shops.trackBrowser(body, clientOf(req, user)),
    );
    return { ok: true };
  }

  @Post('signup/shop')
  @Can('account')
  @HttpCode(201)
  @Throttle(SIGNUP_LIMIT)
  registerShop(
    @CurrentUser() user: CallerUser,
    @Req() req: Request,
    @Body({ schema: RegisterShopInputSchema }) body: RegisterShopData,
  ): Promise<OwnerOnboarding> {
    return this.shops.registerShop(user, body, clientOf(req, user));
  }

  @Get('owner/onboarding')
  @Can('shop:view')
  getOnboarding(@CurrentShop() shop: CallerShop): Promise<OwnerOnboarding> {
    return this.shops.getOnboarding(shop.id);
  }

  @Post('owner/onboarding/ask')
  @Can('settings:manage')
  @HttpCode(200)
  askToGoLive(
    @CurrentShop() shop: CallerShop,
    @CurrentUser() user: CallerUser,
    @Req() req: Request,
  ): Promise<OwnerOnboarding> {
    return this.shops.askToGoLive(shop.id, user, clientOf(req, user));
  }
}
