import 'reflect-metadata';
import { loadDevEnv } from './config/load-env';
loadDevEnv();

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ENV, type Env } from './config/env';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const env = app.get<Env>(ENV);
  const origins = env.CORS_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  // The phone is not a browser (no CORS); the admin calls the API from its server. Only listed origins get CORS.
  app.enableCors({ origin: origins.length ? origins : false });
  app.enableShutdownHooks();
  await app.listen(env.PORT, '0.0.0.0');
  console.log(`API listening on :${env.PORT}`);
}

void bootstrap();
