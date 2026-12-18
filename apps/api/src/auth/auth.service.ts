import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { LoginBody, LoginResponse } from '@repo/api-contract';
import bcrypt from 'bcryptjs';
import { ApiException } from '../common/api-exception';
import { ENV, type Env } from '../config/env';
import { AdminUsersRepository } from './admin-users.repository';
import type { AdminTokenPayload } from './token-payloads';

// Compared against when the email does not exist, so both failure paths take about the same time.
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= bcrypt.hash('not-a-real-password', 12));

@Injectable()
export class AuthService {
  constructor(
    private readonly admins: AdminUsersRepository,
    private readonly jwt: JwtService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async login(body: LoginBody): Promise<LoginResponse> {
    const found = await this.admins.findByEmailWithHash(body.email);
    const ok = await bcrypt.compare(body.password, found?.passwordHash ?? (await getDummyHash()));
    if (!found || !ok || !found.active) {
      throw new ApiException(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }
    await this.admins.touchLastLogin(found.admin.id);
    const payload: AdminTokenPayload = { typ: 'admin', sub: found.admin.id, cid: found.admin.companyId };
    const accessToken = await this.jwt.signAsync(payload, { expiresIn: this.env.ADMIN_TOKEN_TTL });
    return { accessToken, expiresIn: this.env.ADMIN_TOKEN_TTL, admin: found.admin };
  }
}
