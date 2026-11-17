import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { RcaAccessService } from './rca-access.service';
import { RcaActionsController } from './rca-actions.controller';
import { RcaActionsService } from './rca-actions.service';
import { RcaAnalysisController } from './rca-analysis.controller';
import { RcaAnalysisService } from './rca-analysis.service';
import { RcaAttachmentsController } from './rca-attachments.controller';
import { RcaAttachmentsService } from './rca-attachments.service';
import { RcaWorkflowController } from './rca-workflow.controller';
import { RcaWorkflowService } from './rca-workflow.service';
import { RcaController } from './rca.controller';
import { RcaService } from './rca.service';

@Module({
  imports: [StorageModule],
  controllers: [
    RcaController,
    RcaAnalysisController,
    RcaAttachmentsController,
    RcaActionsController,
    RcaWorkflowController,
  ],
  providers: [
    RcaService,
    RcaAccessService,
    RcaAnalysisService,
    RcaAttachmentsService,
    RcaActionsService,
    RcaWorkflowService,
  ],
  exports: [RcaService],
})
export class RcaModule {}
