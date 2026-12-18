import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/** Minimum length of a `SETUP_TOKEN` coming from the environment (the generated one has 43 chars, 256 bits). */
export const SETUP_TOKEN_MIN_LENGTH = 32;
/** Longer than this is not even compared: a big body must not turn into CPU. */
const MAX_PROVIDED_LENGTH = 256;

/**
 * Constant-time comparison that does not leak the length either: it compares the sha256 digests (always
 * 32 bytes), not the strings. `timingSafeEqual` on the strings throws on different lengths, and checking
 * the length first would tell an attacker how long the token is.
 */
export function safeEqual(provided: string, expected: string): boolean {
  const a = createHash('sha256').update(provided).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * First-admin token (`POST /setup`). Comes from `SETUP_TOKEN`; without it, it is generated in the process
 * and printed ONCE in the log: the only exception to "no secrets in logs", because whoever reads the
 * server log already operates the server.
 *
 * Single use in practice: setup writes the `admin_setup` mark and closes for good. The generated token lives
 * only in memory: restarting the API generates another one (and prints it again). With more than one
 * replica each process would have its own: set `SETUP_TOKEN` in the environment.
 */
export class SetupToken {
  private generated: string | null = null;

  constructor(
    private readonly fromEnv: string | undefined,
    private readonly announce: (lines: string[]) => void,
  ) {}

  get source(): 'env' | 'generated' {
    return this.fromEnv ? 'env' : 'generated';
  }

  /** The current token. Without the env var it is generated on the first call and announced then, only then. */
  current(): string {
    if (this.fromEnv) return this.fromEnv;
    if (!this.generated) {
      this.generated = randomBytes(32).toString('base64url');
      this.announce([
        '================ FIRST ADMIN SETUP ================',
        'No admin yet. Open https://<admin-host>/setup and use:',
        `SETUP_TOKEN=${this.generated}`,
        'Valid until the first admin is created or the API restarts.',
        'To pin the token (or with more than one replica), set SETUP_TOKEN in the .env.',
        '===================================================',
      ]);
    }
    return this.generated;
  }

  matches(provided: unknown): boolean {
    if (typeof provided !== 'string' || provided.length === 0 || provided.length > MAX_PROVIDED_LENGTH) return false;
    return safeEqual(provided, this.current());
  }
}
