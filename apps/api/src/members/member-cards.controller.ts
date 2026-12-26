import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import {
  AddMemberInputSchema,
  EditMemberInputSchema,
  PinSettingsSchema,
  type AddMemberInput,
  type EditMemberInput,
  type MemberDetail,
  type PinSettings,
  type StarterPin,
} from '@smartapp/core';
import { Can, NotInHelp } from '../auth/decorators.js';
import { MemberCardsService } from './member-cards.service.js';

/** api.md "Members (owner)": members the shop adds, starter PINs and their settings (T216). */
@Controller('owner')
@Can('members:manage')
export class MemberCardsController {
  constructor(@Inject(MemberCardsService) private readonly cards: MemberCardsService) {}

  @Get('pin-settings')
  getPinSettings(): Promise<PinSettings> {
    return this.cards.getSettings();
  }

  @Put('pin-settings')
  savePinSettings(@Body({ schema: PinSettingsSchema }) body: PinSettings): Promise<PinSettings> {
    return this.cards.saveSettings(body);
  }

  @Post('members')
  @HttpCode(200)
  addMember(@Body({ schema: AddMemberInputSchema }) body: AddMemberInput): Promise<StarterPin> {
    return this.cards.add(body);
  }

  @Put('members/:id/details')
  editMember(
    @Param('id') id: string,
    @Body({ schema: EditMemberInputSchema }) body: EditMemberInput,
  ): Promise<MemberDetail> {
    return this.cards.edit(id, body);
  }

  // A starter PIN opens the card, so the founder's help mode never makes one.
  @Post('members/:id/starter-pin')
  @HttpCode(200)
  @NotInHelp()
  newStarterPin(@Param('id') id: string): Promise<StarterPin> {
    return this.cards.newStarterPin(id);
  }
}
