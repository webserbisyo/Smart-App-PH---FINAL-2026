import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ArmDeviceInputSchema,
  OfflineHeartbeatInputSchema,
  type ArmDeviceInput,
  type ArmedDevice,
  type OfflineDevices,
  type OfflineHeartbeatInput,
  type OfflinePack,
} from '@smartapp/core';
import { z } from 'zod';
import { Can, CurrentUser, NotInHelp } from '../auth/decorators.js';
import type { CallerUser } from '../auth/caller.js';
import { notFound } from '../common/api-failure.js';
import { OfflineDevicesService } from './offline-devices.service.js';

const PackQuerySchema = z.object({ deviceId: z.uuid() });
type PackQuery = z.infer<typeof PackQuerySchema>;

/** A phone asks for a menu copy at start and every 15 minutes; a few more than that is plenty. */
const PACK_LIMIT = { default: { limit: 30, ttl: 60_000 } };

/** Settings › Devices and the offline menu copy (api.md "Offline New order", T177). */
@Controller('owner/offline')
export class OfflineController {
  constructor(@Inject(OfflineDevicesService) private readonly devices: OfflineDevicesService) {}

  @Get('devices')
  @Can('orders:manage')
  list(@CurrentUser() user: CallerUser): Promise<OfflineDevices> {
    return this.devices.list(user.id);
  }

  // Help mode can't turn on a phone (decision 17A).
  @Post('devices')
  @HttpCode(200)
  @Can('orders:manage')
  @NotInHelp()
  arm(
    @CurrentUser() user: CallerUser,
    @Body({ schema: ArmDeviceInputSchema }) body: ArmDeviceInput,
  ): Promise<ArmedDevice> {
    return this.devices.arm(user.id, body);
  }

  @Post('devices/:id/revoke')
  @HttpCode(200)
  @Can('orders:manage')
  async revoke(@Param('id') id: string): Promise<{ revokedAt: string | null }> {
    // Not a device id at all: the same Not found as another shop's phone (rule 12).
    if (!z.uuid().safeParse(id).success) throw notFound();
    return { revokedAt: await this.devices.revoke(id) };
  }

  @Get('pack')
  @Can('orders:manage')
  @NotInHelp()
  @Throttle(PACK_LIMIT)
  pack(
    @CurrentUser() user: CallerUser,
    @Query({ schema: PackQuerySchema }) query: PackQuery,
  ): Promise<OfflinePack> {
    return this.devices.pack(user.id, query.deviceId);
  }

  @Post('heartbeat')
  @HttpCode(204)
  @Can('orders:manage')
  heartbeat(
    @CurrentUser() user: CallerUser,
    @Body({ schema: OfflineHeartbeatInputSchema }) body: OfflineHeartbeatInput,
  ): Promise<void> {
    return this.devices.heartbeat(user.id, body);
  }
}
