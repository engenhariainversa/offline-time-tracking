import { Controller, Get, Inject } from '@nestjs/common';
import type { HealthResponse } from '@repo/api-contract';
import { ENV, type Env } from '../config/env';
import { DatabaseService } from '../database/database.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly db: DatabaseService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Used by the container healthcheck: fails when the database is unreachable. */
  @Get()
  async health(): Promise<HealthResponse> {
    await this.db.ping();
    return { status: 'ok', version: this.env.GIT_SHA };
  }
}
