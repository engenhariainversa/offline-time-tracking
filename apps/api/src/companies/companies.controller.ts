import { Controller, Get, UseGuards } from '@nestjs/common';
import type { Admin, Company } from '@repo/api-contract';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { CurrentAdmin } from '../auth/current-admin.decorator';
import { notFound } from '../common/api-exception';
import { CompaniesRepository } from './companies.repository';

@Controller('company')
@UseGuards(AdminAuthGuard)
export class CompaniesController {
  constructor(private readonly companies: CompaniesRepository) {}

  /** The company of the signed-in admin. */
  @Get()
  async get(@CurrentAdmin() admin: Admin): Promise<Company> {
    const company = await this.companies.findById(admin.companyId);
    if (!company) throw notFound('Company not found.');
    return company;
  }
}
