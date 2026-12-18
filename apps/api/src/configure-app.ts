import type { NestExpressApplication } from '@nestjs/platform-express';
import { ENV, type Env } from './config/env';

/** HTTP settings shared by main.ts and the integration tests, so tests run the app as production does. */
export function configureApp(app: NestExpressApplication): Env {
  const env = app.get<Env>(ENV);
  // Client IP for rate limits and the setup record: trust exactly the proxy hops in front of the API.
  app.set('trust proxy', env.TRUST_PROXY);
  const origins = env.CORS_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  // The phone is not a browser (no CORS); the admin calls the API from its server. Only listed origins get CORS.
  app.enableCors({ origin: origins.length ? origins : false });
  return env;
}
