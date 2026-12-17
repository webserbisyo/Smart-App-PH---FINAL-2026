import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module.js';
import { OfflineController } from './offline.controller.js';
import { OfflineDevicesService } from './offline-devices.service.js';
import { PackSigner } from './pack-signer.js';

/** Offline New order (blueprint docs/blueprints/offline-pos.md): devices, menu copies, offline uploads. */
@Module({
  imports: [OrdersModule],
  controllers: [OfflineController],
  providers: [PackSigner, OfflineDevicesService],
  exports: [PackSigner, OfflineDevicesService],
})
export class OfflineModule {}
