import { Body, Controller, Get, Headers, HttpCode, Inject, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { pushWords } from '@smartapp/core';
import { z } from 'zod';
import { ApiFailure, notSignedIn } from '../common/api-failure.js';
import type { CallerStaff, CallerUser } from '../auth/caller.js';
import { Can, MaybeStaff, MaybeUser, NoTransaction, Public } from '../auth/decorators.js';
import { platformOf, PushSubscriptionInputSchema } from './push-endpoints.js';
import { pushMessage } from './push-messages.js';
import { PushSender } from './push-sender.js';
import { PushSubscriptions, type AlertHolder } from './push-subscriptions.service.js';

const OwnerSubscribeSchema = z.object({ subscription: PushSubscriptionInputSchema }).strict();
type OwnerSubscribe = z.infer<typeof OwnerSubscribeSchema>;
const EndpointSchema = z.object({ endpoint: z.string().min(10).max(1000) }).strict();
type EndpointInput = z.infer<typeof EndpointSchema>;
// Send a test alert (T153): a few taps a minute is plenty; it never reaches anyone but the owner's own device.
const TEST_LIMIT = { default: { limit: 3, ttl: 60_000 } };
// A test alert that can't arrive within a minute is no use as a test.
const TEST_TTL_SECONDS = 60;

/** A PIN login's alerts belong to the phone, never to whoever's email login is also in the browser. */
function holderOf(user: CallerUser | null, staff: CallerStaff | null): AlertHolder {
  if (staff) return { deviceId: staff.deviceId };
  if (user) return { userId: user.id };
  throw notSignedIn();
}

/**
 * Push keys and the owner's own devices (launch phase 5, section 5 and Q2): the public key every browser
 * subscribes with, and "Turn on new-order alerts" in Settings › Notifications. A manager's own phone uses the same
 * routes for the big-money questions, the only alert it gets (T246).
 */
@Controller()
export class PushController {
  private readonly dashboardUrl: string;

  constructor(
    @Inject(PushSender) private readonly sender: PushSender,
    @Inject(PushSubscriptions) private readonly subscriptions: PushSubscriptions,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.dashboardUrl = (config.get<string>('DASHBOARD_URL') ?? 'http://localhost:5173').replace(
      /\/+$/,
      '',
    );
  }

  /** The platform's public key (Q5); null on a laptop without keys, where pushes are only recorded. */
  @Get('push/key')
  @Public()
  @NoTransaction()
  key(): { key: string | null } {
    return { key: this.sender.publicKey };
  }

  @Post('owner/push')
  @HttpCode(200)
  @Can('asks:answer')
  async subscribe(
    @MaybeUser() user: CallerUser | null,
    @MaybeStaff() staff: CallerStaff | null,
    @Body({ schema: OwnerSubscribeSchema }) body: OwnerSubscribe,
    @Headers('user-agent') userAgent: string | undefined,
  ): Promise<{ on: boolean }> {
    const holder = holderOf(user, staff);
    if ('deviceId' in holder && !(await this.subscriptions.isOwnPhone(holder.deviceId))) {
      throw new ApiFailure('not_allowed', 403);
    }
    await this.subscriptions.save(body.subscription, platformOf(userAgent), holder);
    return { on: true };
  }

  @Post('owner/push/check')
  @HttpCode(200)
  @Can('asks:answer')
  async check(
    @MaybeUser() user: CallerUser | null,
    @MaybeStaff() staff: CallerStaff | null,
    @Body({ schema: EndpointSchema }) body: EndpointInput,
  ): Promise<{ on: boolean }> {
    const device = await this.subscriptions.deviceOf(body.endpoint, holderOf(user, staff));
    return { on: device !== null };
  }

  @Post('owner/push/off')
  @HttpCode(200)
  @Can('asks:answer')
  async off(
    @MaybeUser() user: CallerUser | null,
    @MaybeStaff() staff: CallerStaff | null,
    @Body({ schema: EndpointSchema }) body: EndpointInput,
  ): Promise<{ on: boolean }> {
    await this.subscriptions.removeDevice(body.endpoint, holderOf(user, staff));
    return { on: false };
  }

  /**
   * Send a test alert (T153): one real push to this device, so the owner sees alerts work before an order
   * needs one. Only a device this login turned on in this shop; a phone that dropped its address is removed.
   */
  @Post('owner/push/test')
  @HttpCode(200)
  @Can('asks:answer')
  @Throttle(TEST_LIMIT)
  async test(
    @MaybeUser() user: CallerUser | null,
    @MaybeStaff() staff: CallerStaff | null,
    @Body({ schema: EndpointSchema }) body: EndpointInput,
  ): Promise<{ sent: boolean }> {
    const holder = holderOf(user, staff);
    const device = await this.subscriptions.deviceOf(body.endpoint, holder);
    if (!device) throw new ApiFailure('push_not_reached', 409);
    const message = pushMessage({
      title: pushWords.owner.testTitle,
      body: pushWords.owner.testBody,
      // A manager has no Settings.
      navigate: `${this.dashboardUrl}/${staff ? '' : 'settings/notifications'}`,
      tag: 'owner-test',
    });
    const sent = await this.sender.send(device, JSON.stringify(message), {
      ttl: TEST_TTL_SECONDS,
      urgency: 'high',
      topic: null,
    });
    if (sent === 'gone') await this.subscriptions.removeDevice(body.endpoint, holder);
    if (sent !== 'sent') throw new ApiFailure('push_not_reached', 409);
    return { sent: true };
  }
}
