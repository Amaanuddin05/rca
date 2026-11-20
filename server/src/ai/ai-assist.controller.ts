import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AiAssistService } from './ai-assist.service';
import {
  ActionsResponseDto,
  FailureCodesResponseDto,
  FaultTreeEventsRequestDto,
  FaultTreeEventsResponseDto,
  FieldAssistRequestDto,
  FieldAssistResponseDto,
  FishboneCausesResponseDto,
  ManagerSummaryResponseDto,
  MethodRecommendationResponseDto,
  NextWhyResponseDto,
  ProblemStatementResponseDto,
  QualityCheckResponseDto,
  SimilarCasesResponseDto,
} from './dto/ai.dto';

/**
 * AI suggestions for one RCA. Nothing here changes the RCA: the user edits and
 * accepts a suggestion, and the client saves it through the RCA endpoints.
 */
@ApiTags('ai-assistant')
@Controller('rcas/:id/ai')
export class AiAssistController {
  constructor(private readonly assist: AiAssistService) {}

  @Post('problem-statement')
  @HttpCode(HttpStatus.OK)
  suggestProblemStatement(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ProblemStatementResponseDto> {
    return this.assist.problemStatement(id);
  }

  /** Writes only the requested Problem tab box, using the other boxes as they are on screen */
  @Post('field')
  @HttpCode(HttpStatus.OK)
  suggestFieldText(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FieldAssistRequestDto,
  ): Promise<FieldAssistResponseDto> {
    return this.assist.fieldAssist(id, dto);
  }

  @Post('method')
  @HttpCode(HttpStatus.OK)
  suggestMethod(@Param('id', ParseUUIDPipe) id: string): Promise<MethodRecommendationResponseDto> {
    return this.assist.methodRecommendation(id);
  }

  @Post('next-why')
  @HttpCode(HttpStatus.OK)
  suggestNextWhy(@Param('id', ParseUUIDPipe) id: string): Promise<NextWhyResponseDto> {
    return this.assist.nextWhy(id);
  }

  @Post('fishbone-causes')
  @HttpCode(HttpStatus.OK)
  suggestFishboneCauses(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FishboneCausesResponseDto> {
    return this.assist.fishboneCauses(id);
  }

  @Post('fault-tree-events')
  @HttpCode(HttpStatus.OK)
  suggestFaultTreeEvents(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FaultTreeEventsRequestDto,
  ): Promise<FaultTreeEventsResponseDto> {
    return this.assist.faultTreeEvents(id, dto.parentNodeId);
  }

  @Post('failure-codes')
  @HttpCode(HttpStatus.OK)
  suggestFailureCodes(@Param('id', ParseUUIDPipe) id: string): Promise<FailureCodesResponseDto> {
    return this.assist.failureCodes(id);
  }

  @Post('actions')
  @HttpCode(HttpStatus.OK)
  suggestActions(@Param('id', ParseUUIDPipe) id: string): Promise<ActionsResponseDto> {
    return this.assist.actions(id);
  }

  /** Full-text search for earlier RCAs, then Claude compares the candidates */
  @Post('similar-cases')
  @HttpCode(HttpStatus.OK)
  findSimilarCases(@Param('id', ParseUUIDPipe) id: string): Promise<SimilarCasesResponseDto> {
    return this.assist.similarCases(id);
  }

  /** Independent quality check with the reasoning model */
  @Post('quality-check')
  @HttpCode(HttpStatus.OK)
  runQualityCheck(@Param('id', ParseUUIDPipe) id: string): Promise<QualityCheckResponseDto> {
    return this.assist.qualityCheck(id);
  }

  @Post('summary')
  @HttpCode(HttpStatus.OK)
  suggestManagerSummary(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ManagerSummaryResponseDto> {
    return this.assist.managerSummary(id);
  }
}
