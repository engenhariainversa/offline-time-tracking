import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { ApiException, unauthorized } from '../common/api-exception';
import { bearerToken, type DeviceTokenPayload } from '../auth/token-payloads';
import { DevicesRepository, type DeviceRecord } from './devices.repository';

export type DeviceRequest = Request & { device: DeviceRecord };

/**
 * Requires a device token whose version still matches the database. A reassigned or revoked
 * device gets 401 DEVICE_REVOKED, telling the app to go back to setup.
 */
@Injectable()
export class DeviceAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly devices: DevicesRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<DeviceRequest>();
    const token = bearerToken(req.headers.authorization);
    if (!token) throw unauthorized();
    let payload: DeviceTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<DeviceTokenPayload>(token);
    } catch {
      throw unauthorized('Invalid device token.');
    }
    if (payload.typ !== 'device') throw unauthorized();
    const record = await this.devices.findById(payload.sub);
    if (!record || record.revoked || record.tokenVersion !== payload.ver) {
      throw new ApiException(
        401,
        'DEVICE_REVOKED',
        'This device is no longer assigned. Ask an admin to set it up again.',
      );
    }
    req.device = record;
    return true;
  }
}
