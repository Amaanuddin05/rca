import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { RcaModule } from '../rca/rca.module';
import { GotenbergService } from './gotenberg.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({
  imports: [RcaModule, AiModule],
  controllers: [ReportsController],
  providers: [GotenbergService, ReportsService],
})
export class ReportsModule {}
