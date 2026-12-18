import { z } from 'zod';

/** Empty string (an empty line in the .env or `${VAR:-}` in compose) counts as unset. */
const optionalString = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().optional(),
);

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
  /**
   * First-admin setup (/setup): single-use token. Unset = the API generates one at boot while setup is
   * pending and prints it ONCE in its log. Set it with more than one API replica.
   */
  SETUP_TOKEN: optionalString.pipe(
    z.string().min(32, 'SETUP_TOKEN must have at least 32 characters (openssl rand -hex 32)').optional(),
  ),
  /** Optional: only these emails (comma-separated) may become the first admin. Empty = any email. */
  STAFF_BOOTSTRAP_EMAILS: z
    .string()
    .default('')
    .transform((v) =>
      v
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  /**
   * Number of reverse-proxy hops to trust for the client IP (Express `trust proxy`). 0 in dev; 1 in
   * production, where every request reaches the API through exactly one hop (nginx, or the admin server).
   */
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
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
