import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4050),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must have at least 16 characters'),
  /** Admin session length, in seconds. */
  ADMIN_TOKEN_TTL: z.coerce
    .number()
    .int()
    .positive()
    .default(8 * 60 * 60),
  /** Comma-separated origins allowed by CORS (the admin panel calls the API server-side, so this is mostly for tooling). */
  CORS_ORIGINS: z.string().default(''),
  GIT_SHA: z.string().default('dev'),
});

export type Env = z.infer<typeof schema>;

export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${issues}`);
  }
  if (parsed.data.NODE_ENV === 'production' && parsed.data.JWT_SECRET.length < 32) {
    throw new Error('Invalid environment: JWT_SECRET must have at least 32 characters in production');
  }
  return parsed.data;
}

export const ENV = Symbol('ENV');
