import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { RcaModule } from '../rca/rca.module';
import { AiAssistController } from './ai-assist.controller';
import { AiAssistService } from './ai-assist.service';
import { AiInteractionsService } from './ai-interactions.service';
import { AiKnowledgeService } from './ai-knowledge.service';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { anthropicClientProvider } from './anthropic.provider';
import { SimilarCasesService } from './similar-cases.service';

@Module({
  imports: [RcaModule, CatalogModule],
  controllers: [AiController, AiAssistController],
  providers: [
    anthropicClientProvider,
    AiService,
    AiKnowledgeService,
    AiAssistService,
    AiInteractionsService,
    SimilarCasesService,
  ],
  exports: [AiInteractionsService],
})
export class AiModule {}
