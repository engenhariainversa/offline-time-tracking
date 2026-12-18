import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import {
  assignDeviceBody,
  type Admin,
  type AssignDeviceBody,
  type AssignDeviceResponse,
  type DeviceEmployeesResponse,
  type DeviceListResponse,
} from '@repo/api-contract';
import { AdminAuthGuard } from '../auth/admin-auth.guard';
import { CurrentAdmin } from '../auth/current-admin.decorator';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { DeviceAuthGuard, type DeviceRequest } from './device-auth.guard';
import { DevicesService } from './devices.service';

@Controller()
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  /** Admin assigns this phone to a support point; returns the device token. */
  @Post('devices')
  @HttpCode(200)
  @UseGuards(AdminAuthGuard)
  assign(
    @CurrentAdmin() admin: Admin,
    @Body(new ZodValidationPipe(assignDeviceBody)) body: AssignDeviceBody,
  ): Promise<AssignDeviceResponse> {
    return this.devices.assign(admin, body);
  }

  @Get('devices')
  @UseGuards(AdminAuthGuard)
  async list(@CurrentAdmin() admin: Admin): Promise<DeviceListResponse> {
    return { devices: await this.devices.list(admin.companyId) };
  }

  /** The phone downloads the employees of its support point (device token). */
  @Get('device/employees')
  @UseGuards(DeviceAuthGuard)
  employees(@Req() req: DeviceRequest): Promise<DeviceEmployeesResponse> {
    return this.devices.employeesFor(req.device);
  }
}
