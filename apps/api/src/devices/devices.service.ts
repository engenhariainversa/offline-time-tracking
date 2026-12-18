import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Admin, AssignDeviceBody, AssignDeviceResponse, DeviceEmployeesResponse } from '@repo/api-contract';
import { notFound } from '../common/api-exception';
import { EmployeesRepository } from '../employees/employees.repository';
import { SupportPointsRepository } from '../support-points/support-points.repository';
import type { DeviceTokenPayload } from '../auth/token-payloads';
import { DevicesRepository, type DeviceRecord } from './devices.repository';

@Injectable()
export class DevicesService {
  constructor(
    private readonly devices: DevicesRepository,
    private readonly supportPoints: SupportPointsRepository,
    private readonly employees: EmployeesRepository,
    private readonly jwt: JwtService,
  ) {}

  async assign(admin: Admin, body: AssignDeviceBody): Promise<AssignDeviceResponse> {
    const supportPoint = await this.supportPoints.findInCompany(body.supportPointId, admin.companyId);
    if (!supportPoint || !supportPoint.active) throw notFound('Support point not found.');

    let record: DeviceRecord;
    const existing = body.deviceId ? await this.devices.findById(body.deviceId) : null;
    if (existing && existing.companyId === admin.companyId) {
      record = await this.devices.reassign({
        id: existing.device.id,
        supportPointId: supportPoint.id,
        name: body.name,
        assignedBy: admin.id,
      });
    } else {
      // Unknown id (or one from another company): register a new device instead of trusting it.
      record = await this.devices.create({
        companyId: admin.companyId,
        supportPointId: supportPoint.id,
        name: body.name,
        assignedBy: admin.id,
      });
    }

    const payload: DeviceTokenPayload = { typ: 'device', sub: record.device.id, ver: record.tokenVersion };
    const deviceToken = await this.jwt.signAsync(payload); // no expiry: revoked by bumping token_version
    return { device: record.device, supportPoint, deviceToken };
  }

  async revoke(admin: Admin, id: string) {
    const record = await this.devices.revoke(id, admin.companyId, admin.id);
    if (!record) throw notFound('Device not found.');
    return record.device;
  }

  list(companyId: string) {
    return this.devices.listByCompany(companyId);
  }

  async employeesFor(record: DeviceRecord): Promise<DeviceEmployeesResponse> {
    const supportPoint = await this.supportPoints.findById(record.device.supportPointId);
    if (!supportPoint) throw notFound('Support point not found.');
    const employees = await this.employees.listActiveByCompany(record.companyId);
    await this.devices.touchLastSeen(record.device.id);
    return { supportPoint, employees, generatedAt: new Date().toISOString() };
  }
}
