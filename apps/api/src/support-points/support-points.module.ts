import { Module } from '@nestjs/common';
import { SupportPointsController } from './support-points.controller';
import { SupportPointsRepository } from './support-points.repository';

@Module({
  controllers: [SupportPointsController],
  providers: [SupportPointsRepository],
  exports: [SupportPointsRepository],
})
export class SupportPointsModule {}
