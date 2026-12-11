import { ApiProperty, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsUUID, ValidateNested } from 'class-validator';
import { UpdateRcaDto } from '../../rca/dto/rca-input.dto';
import { ASSIST_FIELDS, type AssistField } from '../prompts/field-assist.prompt';
import {
  ActionType,
  AiOutcome,
  FaultTreeGate,
  FaultTreeNodeType,
  FishboneCategory,
  RcaMethod,
  RcaStatus,
} from '../../generated/prisma/enums';
import { FailureCodeDto } from '../../catalog/catalog.dto';
import { UserRefDto } from '../../users/users.dto';
import { QUALITY_CRITERIA } from '../prompts/quality-check.prompt';
import { AI_SOURCE_KINDS, type AiSourceKind } from '../tools/ai-tool';

const AI_LEVELS = ['LOW', 'MEDIUM', 'HIGH'] as const;
type AiLevel = (typeof AI_LEVELS)[number];
const AI_LEVEL_PROPERTY = { enum: AI_LEVELS, enumName: 'AiLevel' } as const;

export class AiStatusDto {
  /** False when no API key is configured. The app works without AI. */
  enabled!: boolean;
  defaultModel!: string;
  reasoningModel!: string;
}

export class AiDecisionDto {
  @ApiProperty({ enum: [AiOutcome.ACCEPTED, AiOutcome.REJECTED], enumName: 'AiDecisionOutcome' })
  @IsIn([AiOutcome.ACCEPTED, AiOutcome.REJECTED])
  outcome!: 'ACCEPTED' | 'REJECTED';

  /** True when the user changed the suggestion before accepting it */
  @IsBoolean()
  wasEdited!: boolean;

  @IsUUID()
  actorId!: string;
}

export class FaultTreeEventsRequestDto {
  /** Event of the fault tree to develop further */
  @IsUUID()
  parentNodeId!: string;
}

/** The Problem tab as the user currently has it, including edits not saved yet */
export class ProblemDraftDto extends PickType(UpdateRcaDto, [
  'problemWhat',
  'problemWhere',
  'occurredAt',
  'impact',
  'peopleAffected',
  'downtimeMinutes',
  'problemStatement',
] as const) {}

export class FieldAssistRequestDto {
  /** The one text box to write */
  @ApiProperty({ enum: ASSIST_FIELDS, enumName: 'AssistField' })
  @IsIn(ASSIST_FIELDS)
  field!: AssistField;

  @ValidateNested()
  @Type(() => ProblemDraftDto)
  draft!: ProblemDraftDto;
}

export class FieldAssistSuggestionDto {
  /** Text for the requested box only */
  text!: string;
}

export class FieldAssistResponseDto {
  interactionId!: string;
  suggestion!: FieldAssistSuggestionDto;
}

export class ProblemStatementSuggestionDto {
  what!: string;
  where!: string;
  occurredAt!: string | null;
  impact!: string;
  peopleAffected!: number | null;
  downtimeMinutes!: number | null;
  problemStatement!: string;
}

export class ProblemStatementResponseDto {
  interactionId!: string;
  suggestion!: ProblemStatementSuggestionDto;
}

export class MethodRecommendationSuggestionDto {
  @ApiProperty({ enum: RcaMethod, enumName: 'RcaMethod' })
  method!: RcaMethod;
  @ApiProperty(AI_LEVEL_PROPERTY)
  complexity!: AiLevel;
  reason!: string;
  escalationNote!: string | null;
}

export class MethodRecommendationResponseDto {
  interactionId!: string;
  suggestion!: MethodRecommendationSuggestionDto;
}

/** An earlier work order or RCA that Claude looked up and relied on */
export class AiSourceDto {
  @ApiProperty({ enum: AI_SOURCE_KINDS, enumName: 'AiSourceKind' })
  kind!: AiSourceKind;
  id!: string;
  /** WO-1042 or RCA-0001 */
  number!: string;
  title!: string;
  /** Asset of the record; its page lists the full history */
  assetId!: string;
}

export class NextWhySuggestionDto {
  question!: string;
  answerHypothesis!: string;
  evidenceToCheck!: string;
  reachesRootCause!: boolean;
  reasoning!: string;
}

export class NextWhyResponseDto {
  interactionId!: string;
  suggestion!: NextWhySuggestionDto;
  /** Earlier records the suggestion relies on */
  sources!: AiSourceDto[];
}

export class FishboneCauseSuggestionDto {
  @ApiProperty({ enum: FishboneCategory, enumName: 'FishboneCategory' })
  category!: FishboneCategory;
  description!: string;
  evidenceToCheck!: string;
  @ApiProperty(AI_LEVEL_PROPERTY)
  likelihood!: AiLevel;
}

export class FishboneCausesResponseDto {
  interactionId!: string;
  suggestion!: FishboneCauseSuggestionDto[];
  /** Earlier records the suggestion relies on */
  sources!: AiSourceDto[];
}

export class FaultTreeEventSuggestionDto {
  label!: string;
  @ApiProperty({ enum: FaultTreeNodeType, enumName: 'FaultTreeNodeType' })
  type!: FaultTreeNodeType;
  evidenceToCheck!: string;
}

export class FaultTreeEventsSuggestionDto {
  parentNodeId!: string;
  @ApiProperty({ enum: FaultTreeGate, enumName: 'FaultTreeGate' })
  gate!: FaultTreeGate;
  gateReason!: string;
  events!: FaultTreeEventSuggestionDto[];
}

export class FaultTreeEventsResponseDto {
  interactionId!: string;
  suggestion!: FaultTreeEventsSuggestionDto;
  /** Earlier records the suggestion relies on */
  sources!: AiSourceDto[];
}

export class SuggestedFailureCodeDto {
  code!: FailureCodeDto;
  reason!: string;
}

/** Main 6M category of the confirmed root cause */
export class SuggestedCategoryDto {
  @ApiProperty({ enum: FishboneCategory, enumName: 'FishboneCategory' })
  category!: FishboneCategory;
  reason!: string;
}

export class FailureCodesSuggestionDto {
  rootCauseCategory!: SuggestedCategoryDto;
  failureMode!: SuggestedFailureCodeDto;
  failureMechanism!: SuggestedFailureCodeDto;
  failureCause!: SuggestedFailureCodeDto;
  @ApiProperty(AI_LEVEL_PROPERTY)
  confidence!: AiLevel;
}

export class FailureCodesResponseDto {
  interactionId!: string;
  suggestion!: FailureCodesSuggestionDto;
}

export class ActionSuggestionDto {
  @ApiProperty({ enum: ActionType, enumName: 'ActionType' })
  type!: ActionType;
  description!: string;
  successCriterion!: string;
  owner!: UserRefDto;
  dueDate!: Date;
  /** The technician notes show this action is already done */
  alreadyDone!: boolean;
}

export class ActionsResponseDto {
  interactionId!: string;
  suggestion!: ActionSuggestionDto[];
  /** Earlier records the suggestion relies on */
  sources!: AiSourceDto[];
}

export class SimilarCaseDto {
  rcaId!: string;
  number!: string;
  title!: string;
  @ApiProperty({ enum: RcaStatus, enumName: 'RcaStatus' })
  status!: RcaStatus;
  assetTag!: string;
  rootCause!: string | null;
  @ApiProperty(AI_LEVEL_PROPERTY)
  similarity!: AiLevel;
  reason!: string;
  sharedRootCause!: boolean;
  lesson!: string;
}

export class SimilarCasesResponseDto {
  /** Null when the text search found no candidates and Claude was not called */
  interactionId!: string | null;
  /** Number of earlier RCAs found by full-text search and compared */
  candidateCount!: number;
  suggestion!: SimilarCaseDto[];
  /** Earlier records the suggestion relies on */
  sources!: AiSourceDto[];
}

export class QualityCheckItemDto {
  @ApiProperty({ enum: QUALITY_CRITERIA, enumName: 'QualityCriterion' })
  criterion!: (typeof QUALITY_CRITERIA)[number];
  @ApiProperty({ enum: ['PASS', 'WARN', 'FAIL'], enumName: 'QualityResult' })
  result!: 'PASS' | 'WARN' | 'FAIL';
  comment!: string;
}

export class QualityCheckSuggestionDto {
  checks!: QualityCheckItemDto[];
  score!: number;
  @ApiProperty({ enum: ['READY_FOR_APPROVAL', 'NEEDS_WORK'], enumName: 'QualityVerdict' })
  verdict!: 'READY_FOR_APPROVAL' | 'NEEDS_WORK';
  suggestions!: string[];
  model!: string;
}

export class QualityCheckResponseDto {
  interactionId!: string;
  suggestion!: QualityCheckSuggestionDto;
}

export class SavedQualityCheckDto {
  interactionId!: string;
  checkedAt!: Date;
  suggestion!: QualityCheckSuggestionDto;
}

export class LatestQualityCheckDto {
  /** Null when the RCA has not been checked yet */
  @ApiProperty({ type: SavedQualityCheckDto, nullable: true })
  latest!: SavedQualityCheckDto | null;
}

export class ManagerSummarySuggestionDto {
  headline!: string;
  summary!: string;
}

export class ManagerSummaryResponseDto {
  interactionId!: string;
  suggestion!: ManagerSummarySuggestionDto;
}

/** One history lookup Claude made during a request */
export class AiLookupDto {
  /** Tool name, for example get_asset_history */
  tool!: string;
  /** The lookup and its result in one line, for example "Opened RCA-0001" */
  text!: string;
  /** Numbers of the records the tool returned */
  records!: string[];
  /** Error sent back to Claude instead of a result */
  error!: string | null;
}

export class AiInteractionDto {
  id!: string;
  feature!: string;
  promptVersion!: string;
  model!: string;
  @ApiProperty({ enum: AiOutcome, enumName: 'AiOutcome' })
  outcome!: AiOutcome;
  wasEdited!: boolean | null;
  inputTokens!: number | null;
  outputTokens!: number | null;
  cacheReadTokens!: number | null;
  latencyMs!: number | null;
  errorMessage!: string | null;
  createdAt!: Date;
  /** History lookups in the order Claude made them; empty when none */
  lookups!: AiLookupDto[];
}
