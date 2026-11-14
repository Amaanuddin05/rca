import { Module } from '@nestjs/common';
import { AiInteractionsService } from './ai-interactions.service';
import { AiKnowledgeService } from './ai-knowledge.service';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { anthropicClientProvider } from './anthropic.provider';

@Module({
  controllers: [AiController],
  providers: [anthropicClientProvider, AiService, AiKnowledgeService, AiInteractionsService],
  exports: [AiService],
})
export class AiModule {}
