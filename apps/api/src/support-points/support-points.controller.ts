import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import {
  createSupportPointBody,
  updateSupportPointBody,
  type Admin,
  type CreateSupportPointBody,
  type SupportPointListResponse,
  type SupportPointResponse,
  type UpdateSupportPointBody,
} from '@repo/api-contract';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { CurrentAdmin } from '../auth/current-admin.decorator';
import { notFound } from '../common/api-exception';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { SupportPointsRepository } from './support-points.repository';

@Controller('support-points')
@UseGuards(AdminAuthGuard)
export class SupportPointsController {
  constructor(private readonly supportPoints: SupportPointsRepository) {}

  @Get()
  async list(@CurrentAdmin() admin: Admin): Promise<SupportPointListResponse> {
    return { supportPoints: await this.supportPoints.listByCompany(admin.companyId) };
  }

  @Post()
  async create(
    @CurrentAdmin() admin: Admin,
    @Body(new ZodValidationPipe(createSupportPointBody)) body: CreateSupportPointBody,
  ): Promise<SupportPointResponse> {
    return { supportPoint: await this.supportPoints.create(admin.companyId, body) };
  }

  @Patch(':id')
  async update(
    @CurrentAdmin() admin: Admin,
    @Param('id', new ParseUUIDPipe({ exceptionFactory: () => notFound('Support point not found.') })) id: string,
    @Body(new ZodValidationPipe(updateSupportPointBody)) body: UpdateSupportPointBody,
  ): Promise<SupportPointResponse> {
    const supportPoint = await this.supportPoints.update(id, admin.companyId, body);
    if (!supportPoint) throw notFound('Support point not found.');
    return { supportPoint };
  }
}
