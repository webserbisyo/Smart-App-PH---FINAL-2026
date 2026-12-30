import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Query } from '@nestjs/common';
import {
  AdjustStampsInputSchema,
  MemberNoteInputSchema,
  ClaimCancelReasonEnum,
  CustomerFilterEnum,
  MemberSortEnum,
  PointsDraftSchema,
  StampCardSettingsSchema,
  StampCardStatusEnum,
  type AdjustStampsInput,
  type CounterChange,
  type CustomerPage,
  type FoundMember,
  type MemberDetail,
  type MemberNoteInput,
  type MembersOverview,
  type OwnerClaim,
  type PointsDraft,
  type StampCardImpact,
  type StampCardSettings,
} from '@smartapp/core';
import { z } from 'zod';
import { Can, NeedsPro, NotInHelp } from '../auth/decorators.js';
import { OwnerMembersService } from './owner-members.service.js';

const ListQuerySchema = z.object({
  filter: CustomerFilterEnum,
  q: z.string().max(80).default(''),
  sort: MemberSortEnum,
  cursor: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  stamps: z.coerce.number().int().min(0).max(50).optional(),
});
type ListQuery = z.infer<typeof ListQuerySchema>;

const FindQuerySchema = z.object({ code: z.string().min(1).max(300) });
type FindQuery = z.infer<typeof FindQuerySchema>;

const StatusInputSchema = z.object({ status: StampCardStatusEnum }).strict();
type StatusInput = z.infer<typeof StatusInputSchema>;

const TapInputSchema = z
  .object({
    clientKey: z.string().min(8).max(64),
    confirmRecent: z.boolean().default(false),
    // Which points prize (T240), for "Use reward" only.
    prizeId: z.string().min(1).max(64).nullish(),
  })
  .strict();
type TapInput = z.infer<typeof TapInputSchema>;

const UndoInputSchema = z.object({ entryId: z.string().min(1).max(64) }).strict();
type UndoInput = z.infer<typeof UndoInputSchema>;

const AdjustBodySchema = AdjustStampsInputSchema.omit({ customerId: true });
type AdjustBody = Omit<AdjustStampsInput, 'customerId'>;

const CancelInputSchema = z.object({ reason: ClaimCancelReasonEnum }).strict();
type CancelInput = z.infer<typeof CancelInputSchema>;

/** api.md "Members (owner)": what the counter does needs `members:serve`, the card itself `members:manage` (T227). */
@Controller('owner')
export class OwnerMembersController {
  constructor(@Inject(OwnerMembersService) private readonly members: OwnerMembersService) {}

  @Get('stamp-card')
  @Can('members:serve')
  getStampCard(): Promise<StampCardSettings> {
    return this.members.getStampCard();
  }

  @Post('stamp-card/preview')
  @HttpCode(200)
  @Can('members:manage')
  previewStampCardChange(
    @Body({ schema: StampCardSettingsSchema }) body: StampCardSettings,
  ): Promise<StampCardImpact> {
    return this.members.previewStampCardChange(body);
  }

  @Put('stamp-card')
  @Can('members:manage')
  saveStampCard(
    @Body({ schema: StampCardSettingsSchema }) body: StampCardSettings,
  ): Promise<StampCardSettings> {
    return this.members.saveStampCard(body);
  }

  @Put('stamp-card/points')
  @Can('members:manage')
  @NeedsPro()
  savePoints(@Body({ schema: PointsDraftSchema }) body: PointsDraft): Promise<StampCardSettings> {
    return this.members.savePoints(body);
  }

  @Post('stamp-card/back-to-stamps')
  @HttpCode(200)
  @Can('members:manage')
  backToStamps(): Promise<StampCardSettings> {
    return this.members.backToStamps();
  }

  @Post('stamp-card/status')
  @HttpCode(200)
  @Can('members:manage')
  setStampCardStatus(
    @Body({ schema: StatusInputSchema }) body: StatusInput,
  ): Promise<StampCardSettings> {
    return this.members.setStampCardStatus(body.status);
  }

  @Get('members/overview')
  @Can('members:serve')
  getMembersOverview(): Promise<MembersOverview> {
    return this.members.getMembersOverview();
  }

  @Get('members/find')
  @Can('members:serve')
  findMember(@Query({ schema: FindQuerySchema }) query: FindQuery): Promise<FoundMember> {
    return this.members.findMember(query.code);
  }

  @Get('members')
  @Can('members:serve')
  listCustomers(@Query({ schema: ListQuerySchema }) query: ListQuery): Promise<CustomerPage> {
    return this.members.listCustomers({ ...query, stamps: query.stamps ?? null });
  }

  @Get('members/:id')
  @Can('members:serve')
  getMember(@Param('id') id: string): Promise<MemberDetail> {
    return this.members.getMember(id);
  }

  @Post('members/:id/stamp')
  @HttpCode(200)
  @Can('members:serve')
  giveStamp(
    @Param('id') id: string,
    @Body({ schema: TapInputSchema }) body: TapInput,
  ): Promise<CounterChange> {
    return this.members.giveStamp(id, body.clientKey, body.confirmRecent);
  }

  @Post('members/:id/undo')
  @HttpCode(200)
  @Can('members:serve')
  undoChange(
    @Param('id') id: string,
    @Body({ schema: UndoInputSchema }) body: UndoInput,
  ): Promise<MemberDetail> {
    return this.members.undoChange(id, body.entryId);
  }

  @Post('members/:id/adjust')
  @HttpCode(200)
  @Can('members:serve')
  adjustStamps(
    @Param('id') id: string,
    @Body({ schema: AdjustBodySchema }) body: AdjustBody,
  ): Promise<MemberDetail> {
    return this.members.adjustStamps({ ...body, customerId: id });
  }

  @Post('members/:id/use-reward')
  @HttpCode(200)
  @Can('members:serve')
  useReward(
    @Param('id') id: string,
    @Body({ schema: TapInputSchema }) body: TapInput,
  ): Promise<CounterChange> {
    return this.members.useReward(id, body.clientKey, body.prizeId ?? null);
  }

  @Put('members/:id/note')
  @Can('members:serve')
  saveMemberNote(
    @Param('id') id: string,
    @Body({ schema: MemberNoteInputSchema }) body: MemberNoteInput,
  ): Promise<MemberDetail> {
    return this.members.saveMemberNote(id, body.note);
  }

  @Post('members/:id/remove')
  @HttpCode(200)
  @Can('members:manage')
  @NotInHelp()
  removeMember(@Param('id') id: string): Promise<{ ok: true }> {
    return this.members.removeMember(id);
  }

  @Get('claims')
  @Can('members:serve')
  listRewardClaims(): Promise<OwnerClaim[]> {
    return this.members.listRewardClaims();
  }

  @Post('claims/:id/give')
  @HttpCode(200)
  @Can('members:serve')
  giveClaim(@Param('id') id: string): Promise<OwnerClaim> {
    return this.members.giveClaim(id);
  }

  @Post('claims/:id/cancel')
  @HttpCode(200)
  @Can('members:serve')
  cancelClaim(
    @Param('id') id: string,
    @Body({ schema: CancelInputSchema }) body: CancelInput,
  ): Promise<OwnerClaim> {
    return this.members.cancelClaim(id, body.reason);
  }
}
