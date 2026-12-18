import { Module } from '@nestjs/common';
import { SupportPointsModule } from '../support-points/support-points.module';
import { EmployeesController } from './employees.controller';
import { EmployeesRepository } from './employees.repository';

@Module({
  imports: [SupportPointsModule],
  controllers: [EmployeesController],
  providers: [EmployeesRepository],
  exports: [EmployeesRepository],
})
export class EmployeesModule {}
