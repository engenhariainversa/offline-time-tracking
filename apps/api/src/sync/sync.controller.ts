import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import {
  syncBatchBody,
  syncBatchListQuery,
  type Admin,
  type SyncBatchBody,
  type SyncBatchDetailResponse,
  type SyncBatchListQuery,
  type SyncBatchListResponse,
  type SyncBatchResponse,
} from '@repo/api-contract';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { CurrentAdmin } from '../auth/current-admin.decorator';
import { notFound } from '../common/api-exception';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { DeviceAuthGuard, type DeviceRequest } from '../devices/device-auth.guard';
import { SyncService } from './sync.service';

const uuidOr404 = (what: string) => new ParseUUIDPipe({ exceptionFactory: () => notFound(`${what} not found.`) });

@Controller()
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  /** The phone uploads a batch (device token). Same id again → stored result, `replayed: true`. */
  @Post('device/sync-batches')
  @HttpCode(200)
  @UseGuards(DeviceAuthGuard)
  upload(
    @Req() req: DeviceRequest,
    @Body(new ZodValidationPipe(syncBatchBody)) body: SyncBatchBody,
  ): Promise<SyncBatchResponse> {
    const v = req.headers['x-app-version'];
    return this.sync.upload(req.device, body, typeof v === 'string' ? v.slice(0, 64) : null);
  }

  /** Admin: the syncs of one device, newest first (keyset pagination on receivedAt). */
  @Get('devices/:id/sync-batches')
  @UseGuards(AdminAuthGuard)
  list(
    @CurrentAdmin() admin: Admin,
    @Param('id', uuidOr404('Device')) id: string,
    @Query(new ZodValidationPipe(syncBatchListQuery)) query: SyncBatchListQuery,
  ): Promise<SyncBatchListResponse> {
    return this.sync.listByDevice(admin.companyId, id, query);
  }

  /** Admin: what came in one sync, entry by entry. */
  @Get('sync-batches/:id')
  @UseGuards(AdminAuthGuard)
  detail(
    @CurrentAdmin() admin: Admin,
    @Param('id', uuidOr404('Sync batch')) id: string,
  ): Promise<SyncBatchDetailResponse> {
    return this.sync.detail(admin.companyId, id);
  }
}
