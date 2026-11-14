import { Module } from '@nestjs/common';
import { RcaAccessService } from './rca-access.service';
import { RcaAnalysisController } from './rca-analysis.controller';
import { RcaAnalysisService } from './rca-analysis.service';
import { RcaController } from './rca.controller';
import { RcaService } from './rca.service';

@Module({
  controllers: [RcaController, RcaAnalysisController],
  providers: [RcaService, RcaAccessService, RcaAnalysisService],
  exports: [RcaService],
})
export class RcaModule {}
