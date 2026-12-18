import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AuthModule } from './auth/auth.module';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { CompaniesModule } from './companies/companies.module';
import { ConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { DevicesModule } from './devices/devices.module';
import { EmployeesModule } from './employees/employees.module';
import { HealthController } from './health/health.controller';
import { SetupModule } from './setup/setup.module';
import { SupportPointsModule } from './support-points/support-points.module';
import { SyncModule } from './sync/sync.module';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    AuthModule,
    CompaniesModule,
    SupportPointsModule,
    EmployeesModule,
    DevicesModule,
    SetupModule,
    SyncModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: HttpExceptionFilter }],
})
export class AppModule {}
