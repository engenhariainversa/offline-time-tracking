import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import {
  createEmployeeBody,
  employeeListQuery,
  updateEmployeeBody,
  type Admin,
  type CreateEmployeeBody,
  type EmployeeListQuery,
  type EmployeeListResponse,
  type EmployeeResponse,
  type NextEmployeeCodeResponse,
  type UpdateEmployeeBody,
} from '@repo/api-contract';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { CurrentAdmin } from '../auth/current-admin.decorator';
import { notFound } from '../common/api-exception';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { SupportPointsRepository } from '../support-points/support-points.repository';
import { EmployeesRepository } from './employees.repository';

const employeeId = new ParseUUIDPipe({ exceptionFactory: () => notFound('Employee not found.') });

@Controller('employees')
@UseGuards(AdminAuthGuard)
export class EmployeesController {
  constructor(
    private readonly employees: EmployeesRepository,
    private readonly supportPoints: SupportPointsRepository,
  ) {}

  @Get()
  async list(
    @CurrentAdmin() admin: Admin,
    @Query(new ZodValidationPipe(employeeListQuery)) query: EmployeeListQuery,
  ): Promise<EmployeeListResponse> {
    return { employees: await this.employees.listByCompany(admin.companyId, query) };
  }

  @Get('next-code')
  async nextCode(@CurrentAdmin() admin: Admin): Promise<NextEmployeeCodeResponse> {
    return { code: await this.employees.nextFreeCode(admin.companyId) };
  }

  @Post()
  async create(
    @CurrentAdmin() admin: Admin,
    @Body(new ZodValidationPipe(createEmployeeBody)) body: CreateEmployeeBody,
  ): Promise<EmployeeResponse> {
    await this.assertPoint(body.supportPointId, admin.companyId);
    return { employee: await this.employees.create(admin.companyId, body) };
  }

  @Patch(':id')
  async update(
    @CurrentAdmin() admin: Admin,
    @Param('id', employeeId) id: string,
    @Body(new ZodValidationPipe(updateEmployeeBody)) body: UpdateEmployeeBody,
  ): Promise<EmployeeResponse> {
    if (body.supportPointId) await this.assertPoint(body.supportPointId, admin.companyId);
    const employee = await this.employees.update(id, admin.companyId, body);
    if (!employee) throw notFound('Employee not found.');
    return { employee };
  }

  private async assertPoint(id: string, companyId: string) {
    if (!(await this.supportPoints.findInCompany(id, companyId))) throw notFound('Support point not found.');
  }
}
