import { Global, Module } from '@nestjs/common';
import { ENV, parseEnv } from './env';

/** Validated environment, injectable anywhere as `@Inject(ENV) env: Env`. */
@Global()
@Module({ providers: [{ provide: ENV, useFactory: () => parseEnv() }], exports: [ENV] })
export class ConfigModule {}
