import { Body, Controller, Get, Header, HttpCode, Post, Req } from '@nestjs/common';
import { setupBody, type SetupBody, type SetupResponse, type SetupStatusResponse } from '@repo/api-contract';
import type { Request } from 'express';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { SetupService } from './setup.service';

/**
 * First admin, REST (the admin panel asks before any session exists):
 *
 *   GET  /setup/status → { required, needsCompany }
 *   POST /setup        { token, name, email, password, companyName? } → 201 { email }
 *                      400 BAD_REQUEST | WEAK_PASSWORD · 401 SETUP_TOKEN_INVALID · 403 SETUP_EMAIL_NOT_ALLOWED
 *                      410 SETUP_CLOSED · 429 RATE_LIMITED
 *
 * Public on purpose (there is nobody to authenticate yet); the token protects it.
 */
@Controller('setup')
export class SetupController {
  constructor(private readonly setup: SetupService) {}

  @Get('status')
  @Header('Cache-Control', 'no-store')
  status(): Promise<SetupStatusResponse> {
    return this.setup.status();
  }

  @Post()
  @HttpCode(201)
  @Header('Cache-Control', 'no-store')
  create(@Body(new ZodValidationPipe(setupBody)) body: SetupBody, @Req() req: Request): Promise<SetupResponse> {
    // req.ip honours TRUST_PROXY: the real client IP behind nginx or the admin server, the socket otherwise.
    return this.setup.complete(body, req.ip ?? null);
  }
}
