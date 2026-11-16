import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDate,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ActionStatus,
  ActionType,
  FaultTreeGate,
  FaultTreeNodeType,
  FishboneCategory,
  RcaMethod,
  RcaStatus,
  ReviewDecision,
} from '../../generated/prisma/enums';

const SHORT_TEXT = 300;
const LONG_TEXT = 4000;

export class RcaQueryDto {
  /** Matches RCA title, work order number or asset tag */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: RcaStatus, enumName: 'RcaStatus' })
  @IsOptional()
  @IsEnum(RcaStatus)
  status?: RcaStatus;

  @ApiPropertyOptional({ enum: RcaMethod, enumName: 'RcaMethod' })
  @IsOptional()
  @IsEnum(RcaMethod)
  method?: RcaMethod;

  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export class CreateRcaDto {
  @IsUUID()
  workOrderId!: string;

  /** User who owns and leads the analysis */
  @IsUUID()
  ownerId!: string;
}

/** Fields of the RCA itself. Send only what changed; null clears a field. */
export class UpdateRcaDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(SHORT_TEXT)
  title?: string;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @ApiPropertyOptional({ enum: RcaMethod, enumName: 'RcaMethod' })
  @IsOptional()
  @IsEnum(RcaMethod)
  method?: RcaMethod;

  @IsOptional()
  @IsString()
  @MaxLength(LONG_TEXT)
  problemWhat?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(SHORT_TEXT)
  problemWhere?: string | null;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  occurredAt?: Date | null;

  @IsOptional()
  @IsString()
  @MaxLength(LONG_TEXT)
  impact?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  peopleAffected?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  downtimeMinutes?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(LONG_TEXT)
  problemStatement?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(LONG_TEXT)
  rootCause?: string | null;

  @ApiPropertyOptional({ enum: FishboneCategory, enumName: 'FishboneCategory', nullable: true })
  @IsOptional()
  @IsEnum(FishboneCategory)
  rootCauseCategory?: FishboneCategory | null;

  @IsOptional()
  @IsUUID()
  failureModeId?: string | null;

  @IsOptional()
  @IsUUID()
  failureMechanismId?: string | null;

  @IsOptional()
  @IsUUID()
  failureCauseId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(LONG_TEXT)
  verificationCriteria?: string | null;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  verifyBy?: Date | null;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  verifiedAt?: Date | null;

  @IsOptional()
  @IsString()
  @MaxLength(LONG_TEXT)
  verificationResult?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(LONG_TEXT)
  managerSummary?: string | null;
}

export class CreateTimelineEventDto {
  @Type(() => Date)
  @IsDate()
  occurredAt!: Date;

  @IsString()
  @IsNotEmpty()
  @MaxLength(LONG_TEXT)
  description!: string;

  /** Where the information comes from, e.g. BMS alarm log */
  @IsOptional()
  @IsString()
  @MaxLength(SHORT_TEXT)
  source?: string | null;
}

export class UpdateTimelineEventDto extends PartialType(CreateTimelineEventDto) {}

export class WhyStepInputDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(LONG_TEXT)
  question!: string;

  @IsString()
  @MaxLength(LONG_TEXT)
  answer!: string;

  @IsOptional()
  @IsString()
  @MaxLength(LONG_TEXT)
  evidence?: string | null;
}

/** The full ordered 5 Whys chain. It replaces the stored chain. */
export class ReplaceWhyStepsDto {
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => WhyStepInputDto)
  steps!: WhyStepInputDto[];
}

export class CreateFishboneCauseDto {
  @ApiProperty({ enum: FishboneCategory, enumName: 'FishboneCategory' })
  @IsEnum(FishboneCategory)
  category!: FishboneCategory;

  @IsString()
  @IsNotEmpty()
  @MaxLength(LONG_TEXT)
  description!: string;

  @IsOptional()
  @IsString()
  @MaxLength(LONG_TEXT)
  evidence?: string | null;

  @IsOptional()
  @IsBoolean()
  isRootCause?: boolean;
}

export class UpdateFishboneCauseDto extends PartialType(CreateFishboneCauseDto) {}

export class CreateFaultTreeNodeDto {
  /** Parent event. Leave empty only for the top event. */
  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @ApiProperty({ enum: FaultTreeNodeType, enumName: 'FaultTreeNodeType' })
  @IsEnum(FaultTreeNodeType)
  type!: FaultTreeNodeType;

  /** Gate that combines this event's children. Not used on basic events. */
  @ApiPropertyOptional({ enum: FaultTreeGate, enumName: 'FaultTreeGate', nullable: true })
  @ValidateIf((_, value) => value !== null)
  @IsOptional()
  @IsEnum(FaultTreeGate)
  gate?: FaultTreeGate | null;

  @IsString()
  @IsNotEmpty()
  @MaxLength(SHORT_TEXT)
  label!: string;

  @IsOptional()
  @IsString()
  @MaxLength(LONG_TEXT)
  evidence?: string | null;

  @IsOptional()
  @IsBoolean()
  isRootCause?: boolean;
}

export class UpdateFaultTreeNodeDto extends PartialType(CreateFaultTreeNodeDto) {}

export class CreateCapaActionDto {
  @ApiProperty({ enum: ActionType, enumName: 'ActionType' })
  @IsEnum(ActionType)
  type!: ActionType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(LONG_TEXT)
  description!: string;

  /** How we will know the action worked */
  @IsOptional()
  @IsString()
  @MaxLength(LONG_TEXT)
  successCriterion?: string | null;

  @IsUUID()
  ownerId!: string;

  @Type(() => Date)
  @IsDate()
  dueDate!: Date;

  @ApiPropertyOptional({ enum: ActionStatus, enumName: 'ActionStatus' })
  @IsOptional()
  @IsEnum(ActionStatus)
  status?: ActionStatus;

  /** When the action was done, for actions recorded as DONE after the fact. Defaults to now. */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  completedAt?: Date | null;
}

export class UpdateCapaActionDto extends PartialType(
  OmitType(CreateCapaActionDto, ['completedAt'] as const),
) {}

export class SubmitRcaDto {
  /** User who submits the RCA for review */
  @IsUUID()
  actorId!: string;
}

export class CreateReviewDto {
  @IsUUID()
  reviewerId!: string;

  @ApiProperty({ enum: ReviewDecision, enumName: 'ReviewDecision' })
  @IsEnum(ReviewDecision)
  decision!: ReviewDecision;

  /** Required when changes are requested */
  @ValidateIf((dto: CreateReviewDto) => dto.decision === ReviewDecision.CHANGES_REQUESTED)
  @IsString()
  @IsNotEmpty()
  @MaxLength(LONG_TEXT)
  comments?: string;
}

export class CloseRcaDto {
  /** Reviewer or manager who confirms the actions worked */
  @IsUUID()
  actorId!: string;
}
