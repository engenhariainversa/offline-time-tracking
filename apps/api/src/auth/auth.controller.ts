import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { loginBody, type Admin, type LoginBody, type LoginResponse, type MeResponse } from '@repo/api-contract';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { notFound } from '../common/api-exception';
import { CompaniesRepository } from '../companies/companies.repository';
import { AdminAuthGuard } from './admin-auth.guard';
import { AuthService } from './auth.service';
import { CurrentAdmin } from './current-admin.decorator';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly companies: CompaniesRepository,
  ) {}

  @Post('login')
  @HttpCode(200)
  login(@Body(new ZodValidationPipe(loginBody)) body: LoginBody): Promise<LoginResponse> {
    return this.auth.login(body);
  }

  @Get('me')
  @UseGuards(AdminAuthGuard)
  async me(@CurrentAdmin() admin: Admin): Promise<MeResponse> {
    const company = await this.companies.findById(admin.companyId);
    if (!company) throw notFound('Company not found.');
    return { admin, company };
  }
}
