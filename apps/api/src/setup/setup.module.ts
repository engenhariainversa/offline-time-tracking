import { Module } from '@nestjs/common';
import { SetupController } from './setup.controller';
import { SetupRepository } from './setup.repository';
import {
  SETUP_GLOBAL_LIMITER,
  SETUP_IP_LIMITER,
  SetupService,
  setupGlobalLimiterFactory,
  setupIpLimiterFactory,
} from './setup.service';

/** First admin (/setup). */
@Module({
  controllers: [SetupController],
  providers: [
    SetupService,
    SetupRepository,
    { provide: SETUP_IP_LIMITER, useFactory: setupIpLimiterFactory },
    { provide: SETUP_GLOBAL_LIMITER, useFactory: setupGlobalLimiterFactory },
  ],
})
export class SetupModule {}
