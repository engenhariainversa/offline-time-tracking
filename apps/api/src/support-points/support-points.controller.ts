import { Controller, Get, UseGuards } from '@nestjs/common';
import type { Admin, SupportPointListResponse } from '@repo/api-contract';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { CurrentAdmin } from '../auth/current-admin.decorator';
import { SupportPointsRepository } from './support-points.repository';

@Controller('support-points')
@UseGuards(AdminAuthGuard)
export class SupportPointsController {
  constructor(private readonly supportPoints: SupportPointsRepository) {}

  @Get()
  async list(@CurrentAdmin() admin: Admin): Promise<SupportPointListResponse> {
    return { supportPoints: await this.supportPoints.listByCompany(admin.companyId) };
  }
}
