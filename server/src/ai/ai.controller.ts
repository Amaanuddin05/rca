import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { AiInteractionsService } from './ai-interactions.service';
import { AiService } from './ai.service';
import { AiDecisionDto, AiInteractionDto, AiStatusDto, LatestQualityCheckDto } from './dto/ai.dto';

@ApiTags('ai')
@Controller('ai')
export class AiController {
  constructor(
    private readonly ai: AiService,
    private readonly interactions: AiInteractionsService,
    private readonly config: ConfigService,
  ) {}

  /** Tells the UI whether AI buttons should be shown */
  @Get('status')
  status(): AiStatusDto {
    return {
      enabled: this.ai.enabled,
      defaultModel: this.config.getOrThrow<string>('AI_MODEL_DEFAULT'),
      reasoningModel: this.config.getOrThrow<string>('AI_MODEL_REASONING'),
    };
  }

  /** Records whether the user accepted (possibly edited) or rejected a suggestion */
  @Post('interactions/:interactionId/decision')
  @HttpCode(HttpStatus.NO_CONTENT)
  decide(
    @Param('interactionId', ParseUUIDPipe) interactionId: string,
    @Body() dto: AiDecisionDto,
  ): Promise<void> {
    return this.interactions.decide(interactionId, dto);
  }

  /** AI audit trail of one RCA */
  @Get('rcas/:id/interactions')
  listInteractions(@Param('id', ParseUUIDPipe) id: string): Promise<AiInteractionDto[]> {
    return this.interactions.listForRca(id);
  }

  /** The most recent AI quality check of an RCA, so it can be shown again without a new call */
  @Get('rcas/:id/quality-check/latest')
  latestQualityCheck(@Param('id', ParseUUIDPipe) id: string): Promise<LatestQualityCheckDto> {
    return this.interactions.latestQualityCheck(id);
  }
}
