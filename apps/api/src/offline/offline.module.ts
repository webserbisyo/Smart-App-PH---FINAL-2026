import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module.js';
import { OfflineController } from './offline.controller.js';
import { OfflineDevicesService } from './offline-devices.service.js';
import { OfflineSalesController } from './offline-sales.controller.js';
import { OfflineSalesService } from './offline-sales.service.js';
import { PackSigner } from './pack-signer.js';

/** Offline New order (blueprint docs/blueprints/offline-pos.md): devices, menu copies, offline uploads. */
@Module({
  imports: [OrdersModule],
  controllers: [OfflineController, OfflineSalesController],
  providers: [PackSigner, OfflineDevicesService, OfflineSalesService],
  exports: [PackSigner, OfflineDevicesService],
})
export class OfflineModule {}
