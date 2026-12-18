import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Admin } from '@repo/api-contract';
import type { Request } from 'express';
import { unauthorized } from '../common/api-exception';
import { AdminUsersRepository } from './admin-users.repository';
import { bearerToken, type AdminTokenPayload } from './token-payloads';

export type AdminRequest = Request & { admin: Admin };

/** Requires a valid admin JWT for an admin that still exists and is active. */
@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly admins: AdminUsersRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AdminRequest>();
    const token = bearerToken(req.headers.authorization);
    if (!token) throw unauthorized();
    let payload: AdminTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AdminTokenPayload>(token);
    } catch {
      throw unauthorized('Session expired. Sign in again.');
    }
    if (payload.typ !== 'admin') throw unauthorized();
    const admin = await this.admins.findActiveById(payload.sub);
    if (!admin) throw unauthorized();
    req.admin = admin;
    return true;
  }
}
