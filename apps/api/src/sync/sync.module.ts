import { Module } from '@nestjs/common';
import { DevicesModule } from '../devices/devices.module';
import { EmployeesModule } from '../employees/employees.module';
import { SupportPointsModule } from '../support-points/support-points.module';
import { SyncController } from './sync.controller';
import { SyncRepository } from './sync.repository';
import { SyncService } from './sync.service';

@Module({
  imports: [DevicesModule, EmployeesModule, SupportPointsModule],
  controllers: [SyncController],
  providers: [SyncRepository, SyncService],
})
export class SyncModule {}
