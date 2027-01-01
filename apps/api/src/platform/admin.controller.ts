import { randomUUID } from 'node:crypto';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Logger,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AdminPaymentViewEnum,
  AdminShopFilterEnum,
  BillingNoteInputSchema,
  ChangeShopLinkInputSchema,
  CloseShopInputSchema,
  CreateClientInputSchema,
  DeleteShopInputSchema,
  ExtendDaysInputSchema,
  NotYetInputSchema,
  PlatformSetupSchema,
  SetupQrConfirmInputSchema,
  SetupQrUploadInputSchema,
  RecordPlanPaymentInputSchema,
  SetShopPlanInputSchema,
  ReviewPlanPaymentInputSchema,
  SetTrackingInputSchema,
  StartSupportInputSchema,
  VoidPlanPaymentInputSchema,
  type AdminLead,
  type AdminPaymentList,
  type AdminInbox,
  type AdminShopDetail,
  type AdminShopList,
  type AdminToday,
  type CreateClientInput,
  type Ok,
  type ConfirmUploadResult,
  type PlatformSetup,
  type SetupQrConfirmInput,
  type SetupQrUploadInput,
  type UploadResult,
  type SetTrackingInput,
  type StartSupportInput,
  type SupportSession,
  type TrackingSummary,
  type SupportEnd,
  type AdminOfflineDevices,
} from '@smartapp/core';
import type { ChangeShopLinkInput } from '@smartapp/core';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AUTH_PROVIDER, type AuthProvider } from '../auth/auth-provider.js';
import type { CallerUser } from '../auth/caller.js';
import { Can, CurrentUser, NoTransaction } from '../auth/decorators.js';
import { clearSupportCookie, setSupportCookie } from '../auth/session-cookies.js';
import { clientInfo } from '../auth/session.service.js';
import { ApiFailure, notFound } from '../common/api-failure.js';
import { Db } from '../db/db.service.js';
import { secondStepRequired, type ApiEnv } from '../env.js';
import { ShopService } from '../shop/shop.service.js';
import { AdminReader } from './admin-reader.js';
import { AdminService } from './admin.service.js';
import { PlanReader } from './plan-reader.js';

const ReviewBodySchema = z.discriminatedUnion('verdict', [
  z.object({
    verdict: z.literal('approve'),
    amount: z.number().int().min(0).nullable(),
    amountReason: z.string().trim().max(120).nullable(),
  }),
  z.object({
    verdict: z.literal('reject'),
    reason: z.enum(['amount_short', 'unreadable', 'reference_not_found', 'wrong_account']),
  }),
]);
type ReviewBody = z.infer<typeof ReviewBodySchema>;
const RecordBodySchema = RecordPlanPaymentInputSchema.omit({ shopId: true });
type RecordBody = z.infer<typeof RecordBodySchema>;
const ExtendBodySchema = ExtendDaysInputSchema.omit({ shopId: true });
type ExtendBody = z.infer<typeof ExtendBodySchema>;
const NoteBodySchema = BillingNoteInputSchema.omit({ shopId: true });
type NoteBody = z.infer<typeof NoteBodySchema>;
const CloseBodySchema = CloseShopInputSchema.omit({ shopId: true });
type CloseBody = z.infer<typeof CloseBodySchema>;
const DeleteBodySchema = DeleteShopInputSchema.omit({ shopId: true });
type DeleteBody = z.infer<typeof DeleteBodySchema>;
const VoidBodySchema = VoidPlanPaymentInputSchema.omit({ shopId: true, paymentId: true });
type VoidBody = z.infer<typeof VoidBodySchema>;
const NotYetBodySchema = NotYetInputSchema.omit({ shopId: true });
type NotYetBody = z.infer<typeof NotYetBodySchema>;
const TestBodySchema = z.object({ isTest: z.boolean() });
const OfflineBodySchema = z.object({ on: z.boolean() }).strict();
const PlanBodySchema = SetShopPlanInputSchema.omit({ shopId: true });
type PlanBody = z.infer<typeof PlanBodySchema>;
type OfflineBody = z.infer<typeof OfflineBodySchema>;
type TestBody = z.infer<typeof TestBodySchema>;

// Any uuid: the demo shops' seeded ids are not all version 4.
const UUID = new ParseUUIDPipe();

/**
 * api.md "Super Admin" (T88 to T92, T118). Every route is `platform:admin`: ScopeInterceptor runs it as
 * app_admin and answers Not found to anyone without the admin flag (rule 12).
 */
@Controller('admin')
export class AdminController {
  private readonly logger = new Logger('Admin');
  private readonly env: ApiEnv;
  private readonly secondStep: boolean;

  constructor(
    @Inject(AdminReader) private readonly reader: AdminReader,
    @Inject(AdminService) private readonly admin: AdminService,
    @Inject(PlanReader) private readonly plans: PlanReader,
    @Inject(ShopService) private readonly shops: ShopService,
    @Inject(Db) private readonly db: Db,
    @Inject(AUTH_PROVIDER) private readonly auth: AuthProvider,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.env = config.get<ApiEnv>('APP_ENV') ?? 'development';
    this.secondStep = secondStepRequired(this.env, config.get<'on' | 'off'>('ADMIN_SECOND_STEP'));
  }

  @Get('today')
  @Can('platform:admin')
  today(): Promise<AdminToday> {
    return this.reader.today();
  }

  @Get('shops')
  @Can('platform:admin')
  shopList(
    @Query('filter') filter: string,
    @Query('q') q: string | undefined,
    @Query('test') test: string | undefined,
  ): Promise<AdminShopList> {
    return this.reader.list(
      AdminShopFilterEnum.catch('all').parse(filter),
      (q ?? '').slice(0, 60),
      test === '1',
    );
  }

  /**
   * A shop for a client (T88): their account, then the shop through sign-up's own steps as that owner, so it
   * is made exactly like any other. Three short transactions, so the founder's check runs here.
   */
  @Post('shops')
  @Can('platform:admin')
  @NoTransaction()
  @HttpCode(201)
  async createClient(
    @CurrentUser() user: CallerUser,
    @Req() req: Request,
    @Body({ schema: CreateClientInputSchema }) body: CreateClientInput,
  ): Promise<AdminShopDetail> {
    if (!user.isAdmin) throw notFound();
    // No transaction here, so the scope interceptor's second-step check is done by hand (T118 Q16).
    if (this.secondStep && user.aal2 !== true) throw new ApiFailure('second_step_needed', 403);
    const ownerId = await this.auth.createOwnerAccount(body.email, body.fullName);
    const owner: CallerUser = {
      id: ownerId,
      email: body.email,
      fullName: body.fullName,
      isAdmin: false,
    };
    // The account and the shop are made together (S10): if the shop step fails, the new account goes too,
    // so trying again never stops at "email taken" with no shop.
    try {
      await this.db.run({ userId: ownerId, shopId: null, role: 'api' }, async () => {
        await this.shops.setOwnerPhone(ownerId, body.phone);
        await this.shops.registerShop(
          owner,
          {
            leadId: null,
            shop: {
              shopName: body.shopName,
              kind: body.kind,
              city: body.city,
              facebookPage: null,
              brandColor: null,
            },
            password: null,
            eventId: `admin:${randomUUID()}`,
            fbp: null,
            fbc: null,
            pageUrl: 'https://webserbisyo.com/admin',
          },
          { ip: null, ua: null, adminCaller: true },
        );
      });
    } catch (err) {
      await this.auth
        .deleteAccount(ownerId)
        .catch((cleanup: unknown) =>
          this.logger.error(`Could not remove the half-made account: ${String(cleanup)}`),
        );
      throw err;
    }
    const detail = await this.db.run({ userId: user.id, shopId: null, role: 'admin' }, async () => {
      const shopId = await this.shops.shopOfOwner(ownerId);
      return this.admin.markCreatedByAdmin(shopId);
    });
    // The owner sets a password with a 6-digit code (the same email as Forgot password). A failed email
    // leaves the shop made; the founder sends the code again from the shop panel (S10).
    await this.auth
      .sendRecoveryCode(body.email, clientInfo(req))
      .catch((err: unknown) => this.logger.warn(`Set-password code not sent: ${String(err)}`));
    return detail;
  }

  /** Sends the owner's set-password code again (S10), e.g. when the first email never came. */
  @Post('shops/:id/owner-code')
  @Can('platform:admin')
  @HttpCode(200)
  async sendOwnerCode(
    @Param('id', UUID) id: string,
    @Req() req: Request,
  ): Promise<AdminShopDetail> {
    const email = await this.reader.ownerLoginEmail(id);
    if (!email) throw notFound();
    await this.auth.sendRecoveryCode(email, clientInfo(req));
    // A code that lets someone set the owner's password is in the log (audit S13).
    await this.admin.audit(id, 'shop.owner_code', id);
    return this.reader.detail(id);
  }

  @Get('shops/:id')
  @Can('platform:admin')
  shop(@Param('id', UUID) id: string): Promise<AdminShopDetail> {
    return this.reader.detail(id);
  }

  /** Messages (T253): every shop's Billing chat, newest first. */
  @Get('messages')
  @Can('platform:admin')
  messages(): Promise<AdminInbox> {
    return this.reader.inbox();
  }

  @Post('shops/:id/seen')
  @Can('platform:admin')
  @HttpCode(200)
  seen(@Param('id', UUID) id: string): Promise<{ ok: true }> {
    return this.reader.seen(id);
  }

  @Delete('shops/:id')
  @Can('platform:admin')
  @HttpCode(200)
  remove(
    @Param('id', UUID) id: string,
    @Body({ schema: DeleteBodySchema }) body: DeleteBody,
  ): Promise<Ok> {
    return this.admin.remove(id, body.confirmName);
  }

  @Post('shops/:id/approve')
  @Can('platform:admin')
  @HttpCode(200)
  approve(@Param('id', UUID) id: string): Promise<AdminShopDetail> {
    return this.admin.approveGoLive(id);
  }

  @Post('shops/:id/payments/:paymentId/review')
  @Can('platform:admin')
  @HttpCode(200)
  review(
    @Param('id', UUID) id: string,
    @Param('paymentId', UUID) paymentId: string,
    @Body({ schema: ReviewBodySchema }) body: ReviewBody,
  ): Promise<AdminShopDetail> {
    return this.admin.reviewPayment(
      ReviewPlanPaymentInputSchema.parse({ ...body, shopId: id, paymentId }),
    );
  }

  @Post('shops/:id/not-yet')
  @Can('platform:admin')
  @HttpCode(200)
  notYet(
    @Param('id', UUID) id: string,
    @Body({ schema: NotYetBodySchema }) body: NotYetBody,
  ): Promise<AdminShopDetail> {
    return this.admin.notYet({ ...body, shopId: id });
  }

  @Post('shops/:id/payments/:paymentId/void')
  @Can('platform:admin')
  @HttpCode(200)
  voidPayment(
    @Param('id', UUID) id: string,
    @Param('paymentId', UUID) paymentId: string,
    @Body({ schema: VoidBodySchema }) body: VoidBody,
  ): Promise<AdminShopDetail> {
    return this.admin.voidPayment({ ...body, shopId: id, paymentId });
  }

  @Post('shops/:id/payments/:paymentId/undo')
  @Can('platform:admin')
  @HttpCode(200)
  undo(
    @Param('id', UUID) id: string,
    @Param('paymentId', UUID) paymentId: string,
  ): Promise<AdminShopDetail> {
    return this.admin.undoApproval(id, paymentId);
  }

  @Put('shops/:id/test')
  @Can('platform:admin')
  setTest(
    @Param('id', UUID) id: string,
    @Body({ schema: TestBodySchema }) body: TestBody,
  ): Promise<AdminShopDetail> {
    return this.admin.setTestShop(id, body.isTest);
  }

  @Put('shops/:id/offline')
  @Can('platform:admin')
  setOffline(
    @Param('id', UUID) id: string,
    @Body({ schema: OfflineBodySchema }) body: OfflineBody,
  ): Promise<AdminShopDetail> {
    return this.admin.setOfflineSales(id, body.on);
  }

  /** The shop's link, for an owner who asks (T263): no 30-day wait, and the old one keeps working. */
  @Put('shops/:id/link')
  @Can('platform:admin')
  setLink(
    @Param('id', UUID) id: string,
    @Body({ schema: ChangeShopLinkInputSchema }) body: ChangeShopLinkInput,
  ): Promise<AdminShopDetail> {
    return this.admin.setLink(id, body.slug);
  }

  /** To Pro or back to Starter now, without a payment (T225). */
  @Put('shops/:id/plan')
  @Can('platform:admin')
  setPlan(
    @Param('id', UUID) id: string,
    @Body({ schema: PlanBodySchema }) body: PlanBody,
  ): Promise<AdminShopDetail> {
    return this.admin.setPlan(id, body.tier);
  }

  @Post('shops/:id/payments')
  @Can('platform:admin')
  @HttpCode(201)
  record(
    @Param('id', UUID) id: string,
    @Body({ schema: RecordBodySchema }) body: RecordBody,
  ): Promise<AdminShopDetail> {
    return this.admin.recordPayment({ ...body, shopId: id });
  }

  @Post('shops/:id/extra-days')
  @Can('platform:admin')
  @HttpCode(200)
  extend(
    @Param('id', UUID) id: string,
    @Body({ schema: ExtendBodySchema }) body: ExtendBody,
  ): Promise<AdminShopDetail> {
    return this.admin.extend({ ...body, shopId: id });
  }

  @Post('shops/:id/reminder')
  @Can('platform:admin')
  @HttpCode(200)
  remind(@Param('id', UUID) id: string): Promise<AdminShopDetail> {
    return this.admin.remind(id);
  }

  @Post('shops/:id/notes')
  @Can('platform:admin')
  @HttpCode(201)
  note(
    @Param('id', UUID) id: string,
    @Body({ schema: NoteBodySchema }) body: NoteBody,
  ): Promise<AdminShopDetail> {
    return this.admin.note({ ...body, shopId: id });
  }

  @Post('shops/:id/close')
  @Can('platform:admin')
  @HttpCode(200)
  close(
    @Param('id', UUID) id: string,
    @Body({ schema: CloseBodySchema }) body: CloseBody,
  ): Promise<AdminShopDetail> {
    return this.admin.close({ ...body, shopId: id });
  }

  @Post('shops/:id/reopen')
  @Can('platform:admin')
  @HttpCode(200)
  reopen(@Param('id', UUID) id: string): Promise<AdminShopDetail> {
    return this.admin.reopen(id);
  }

  @Get('leads')
  @Can('platform:admin')
  leads(): Promise<AdminLead[]> {
    return this.reader.leads();
  }

  @Post('leads/:id/contacted')
  @Can('platform:admin')
  @HttpCode(200)
  contacted(@Param('id', UUID) id: string): Promise<AdminLead> {
    return this.admin.markLeadContacted(id);
  }

  @Get('payments')
  @Can('platform:admin')
  payments(@Query('view') view: string): Promise<AdminPaymentList> {
    return this.reader.paymentList(AdminPaymentViewEnum.catch('to_check').parse(view));
  }

  /** Help mode (T91): an hour as the shop's owner, logged, with money and account steps locked. */
  @Post('support')
  @Can('platform:admin')
  @HttpCode(201)
  async startSupport(
    @Res({ passthrough: true }) res: Response,
    @Body({ schema: StartSupportInputSchema }) body: StartSupportInput,
  ): Promise<SupportSession> {
    const session = await this.admin.startSupport(body);
    setSupportCookie(res, this.env, session.id, new Date(session.endsAt).getTime() - Date.now());
    return session;
  }

  @Post('support/end')
  @Can('platform:admin')
  @HttpCode(200)
  async endSupport(@Res({ passthrough: true }) res: Response): Promise<SupportEnd> {
    clearSupportCookie(res, this.env);
    return this.admin.endSupport();
  }

  @Get('offline/devices')
  @Can('platform:admin')
  offlineDevices(): Promise<AdminOfflineDevices> {
    return this.reader.offlineDevices();
  }

  @Get('tracking')
  @Can('platform:admin')
  tracking(): Promise<TrackingSummary> {
    return this.reader.tracking();
  }

  @Put('tracking')
  @Can('platform:admin')
  setTracking(
    @Body({ schema: SetTrackingInputSchema }) body: SetTrackingInput,
  ): Promise<TrackingSummary> {
    return this.admin.setTracking(body);
  }

  @Post('tracking/retry')
  @Can('platform:admin')
  @HttpCode(200)
  retry(): Promise<TrackingSummary> {
    return this.admin.retryTracking();
  }

  @Post('tracking/test')
  @Can('platform:admin')
  @HttpCode(200)
  testEvent(): Promise<TrackingSummary> {
    return this.admin.sendTestEvent();
  }

  @Get('setup')
  @Can('platform:admin')
  setup(): Promise<PlatformSetup> {
    return this.plans.setup();
  }

  @Put('setup')
  @Can('platform:admin')
  saveSetup(@Body({ schema: PlatformSetupSchema }) body: PlatformSetup): Promise<PlatformSetup> {
    return this.admin.saveSetup(body);
  }

  // T156: the founder's GCash or Maya QR for Setup, in the same two steps as an owner's upload.
  @Post('setup/qr')
  @Can('platform:admin')
  @HttpCode(201)
  createSetupQr(
    @Body({ schema: SetupQrUploadInputSchema }) body: SetupQrUploadInput,
  ): Promise<UploadResult> {
    return this.admin.createSetupQrUpload(body);
  }

  @Post('setup/qr/confirm')
  @Can('platform:admin')
  @HttpCode(200)
  confirmSetupQr(
    @Body({ schema: SetupQrConfirmInputSchema }) body: SetupQrConfirmInput,
  ): Promise<ConfirmUploadResult> {
    return this.admin.confirmSetupQr(body);
  }
}
