import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ENV, type Env } from '../config/env';
import { CompaniesModule } from '../companies/companies.module';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminUsersRepository } from './admin-users.repository';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

/** Global so any domain module can use AdminAuthGuard (and JwtService) without re-importing. */
@Global()
@Module({
  imports: [
    CompaniesModule,
    JwtModule.registerAsync({
      global: true,
      inject: [ENV],
      useFactory: (env: Env) => ({ secret: env.JWT_SECRET }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AdminUsersRepository, AdminAuthGuard],
  exports: [AdminUsersRepository, AdminAuthGuard],
})
export class AuthModule {}
