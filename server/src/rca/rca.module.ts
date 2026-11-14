import { Module } from '@nestjs/common';
import { RcaAccessService } from './rca-access.service';
import { RcaActionsController } from './rca-actions.controller';
import { RcaActionsService } from './rca-actions.service';
import { RcaAnalysisController } from './rca-analysis.controller';
import { RcaAnalysisService } from './rca-analysis.service';
import { RcaWorkflowController } from './rca-workflow.controller';
import { RcaWorkflowService } from './rca-workflow.service';
import { RcaController } from './rca.controller';
import { RcaService } from './rca.service';

@Module({
  controllers: [RcaController, RcaAnalysisController, RcaActionsController, RcaWorkflowController],
  providers: [
    RcaService,
    RcaAccessService,
    RcaAnalysisService,
    RcaActionsService,
    RcaWorkflowService,
  ],
  exports: [RcaService],
})
export class RcaModule {}
