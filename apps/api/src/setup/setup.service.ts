import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type { SetupBody, SetupResponse, SetupStatusResponse } from '@repo/api-contract';
import bcrypt from 'bcryptjs';
import { passwordProblem } from '../auth/password-policy';
import { ApiException } from '../common/api-exception';
import { RateLimiter } from '../common/rate-limiter';
import { ENV, type Env } from '../config/env';
import { SetupRepository } from './setup.repository';
import { SetupToken } from './setup-token';

/** Per-IP limiter of POST /setup: 5 per minute. */
export const SETUP_IP_LIMITER = Symbol('SETUP_IP_LIMITER');
export const setupIpLimiterFactory = () => new RateLimiter(5, 60_000);
/** Global ceiling of POST /setup (every origin together): 30 per 15 minutes. */
export const SETUP_GLOBAL_LIMITER = Symbol('SETUP_GLOBAL_LIMITER');
export const setupGlobalLimiterFactory = () => new RateLimiter(30, 15 * 60_000);

const BCRYPT_COST = 12;

/**
 * First admin (deploy-kit `nestjs-api-baseline`, auth → "Primeiro acesso", password variant). On a fresh
 * deploy nobody can sign in to the admin (no self sign-up), so `POST /setup` creates the first admin, once:
 *
 * - `required` only while `admin_users` is empty and the `admin_setup` mark does not exist;
 * - protected by a single-use token (env or generated and printed once), compared in constant time, an
 *   optional email allowlist (`STAFF_BOOTSTRAP_EMAILS`), a per-IP limit and a global ceiling;
 * - race-free: transaction with `pg_advisory_xact_lock` that re-checks, plus the fixed primary key of
 *   `admin_setup`. Concurrent POSTs create exactly one admin;
 * - closed for good afterwards: 410 SETUP_CLOSED, even with the right token and even if the admins are
 *   deleted from the database (the mark stays).
 */
@Injectable()
export class SetupService implements OnApplicationBootstrap {
  private readonly logger = new Logger('Setup');
  private readonly token: SetupToken;

  constructor(
    private readonly repo: SetupRepository,
    @Inject(ENV) private readonly env: Env,
    @Inject(SETUP_IP_LIMITER) private readonly ipLimiter: RateLimiter,
    @Inject(SETUP_GLOBAL_LIMITER) private readonly globalLimiter: RateLimiter,
  ) {
    this.token = new SetupToken(env.SETUP_TOKEN, (lines) => lines.forEach((line) => this.logger.warn(line)));
  }

  /** At boot, with setup pending and no env token, generate and print the token (once per process). */
  async onApplicationBootstrap(): Promise<void> {
    try {
      if ((await this.repo.state()).required) {
        if (this.token.source === 'env')
          this.logger.warn('First admin setup pending: open /setup in the admin with the SETUP_TOKEN from the .env.');
        else this.token.current();
      }
    } catch (err) {
      // Database down at boot must not take the API down; the token is printed on the first call that needs it.
      this.logger.error(`setup status at boot failed: ${err instanceof Error ? err.constructor.name : 'error'}`);
    }
  }

  status(): Promise<SetupStatusResponse> {
    return this.repo.state();
  }

  async complete(input: SetupBody, ip: string | null): Promise<SetupResponse> {
    for (const [limiter, key] of [
      [this.ipLimiter, `ip:${ip ?? 'unknown'}`],
      [this.globalLimiter, 'all'],
    ] as const) {
      const gate = limiter.hit(key);
      if (!gate.allowed) {
        throw new ApiException(429, 'RATE_LIMITED', `Too many attempts. Try again in ${gate.resetSeconds} s.`);
      }
    }
    // Closed comes before the token: after the first admin, not even the right token reopens setup.
    if (!(await this.repo.state()).required) throw closed();
    if (!this.token.matches(input.token)) {
      throw new ApiException(401, 'SETUP_TOKEN_INVALID', 'Invalid setup token.');
    }
    // The allowlist is checked only after the token: without the token nothing reveals who is on it.
    const allowed = this.env.STAFF_BOOTSTRAP_EMAILS;
    if (allowed.length > 0 && !allowed.includes(input.email)) {
      throw new ApiException(403, 'SETUP_EMAIL_NOT_ALLOWED', 'This email may not become the first admin.');
    }
    const problem = passwordProblem(input.password, input.email);
    if (problem) throw new ApiException(400, 'WEAK_PASSWORD', problem);

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
    let result;
    try {
      result = await this.repo.createFirstAdmin({
        name: input.name,
        email: input.email,
        passwordHash,
        companyName: input.companyName,
        ip,
        tokenSource: this.token.source,
      });
    } catch (err) {
      // Without the lock (another path wrote the mark): the primary key of admin_setup refuses the second one.
      if ((err as { code?: string })?.code === '23505') throw closed();
      throw err;
    }
    if (!result.ok) {
      if (result.reason === 'closed') throw closed();
      throw new ApiException(400, 'BAD_REQUEST', 'companyName: required while no company exists.');
    }
    this.logger.log(`first admin created (${result.adminId}); /setup is closed`);
    return { email: input.email };
  }
}

const closed = () => new ApiException(410, 'SETUP_CLOSED', 'Setup is already complete. Sign in instead.');
