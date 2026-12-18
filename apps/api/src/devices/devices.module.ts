import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees/employees.module';
import { SupportPointsModule } from '../support-points/support-points.module';
import { DeviceAuthGuard } from './device-auth.guard';
import { DevicesController } from './devices.controller';
import { DevicesRepository } from './devices.repository';
import { DevicesService } from './devices.service';

@Module({
  imports: [SupportPointsModule, EmployeesModule],
  controllers: [DevicesController],
  providers: [DevicesRepository, DevicesService, DeviceAuthGuard],
})
export class DevicesModule {}
