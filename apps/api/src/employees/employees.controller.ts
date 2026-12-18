import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { employeeListQuery, type Admin, type EmployeeListQuery, type EmployeeListResponse } from '@repo/api-contract';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { CurrentAdmin } from '../auth/current-admin.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { EmployeesRepository } from './employees.repository';

@Controller('employees')
@UseGuards(AdminAuthGuard)
export class EmployeesController {
  constructor(private readonly employees: EmployeesRepository) {}

  @Get()
  async list(
    @CurrentAdmin() admin: Admin,
    @Query(new ZodValidationPipe(employeeListQuery)) query: EmployeeListQuery,
  ): Promise<EmployeeListResponse> {
    return { employees: await this.employees.listByCompany(admin.companyId, query.supportPointId) };
  }
}
