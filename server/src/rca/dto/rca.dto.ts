import { ApiProperty } from '@nestjs/swagger';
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
import { AssetSummaryDto } from '../../assets/assets.dto';
import { RcaStep } from '../rca-readiness';
import { FailureCodeDto } from '../../catalog/catalog.dto';
import { UserRefDto } from '../../users/users.dto';

export class RcaWorkOrderDto {
  id!: string;
  number!: string;
  title!: string;
  description!: string;
  technicianNotes!: string | null;
  reportedAt!: Date;
  startedAt!: Date | null;
  completedAt!: Date | null;
  downtimeMinutes!: number | null;
  asset!: AssetSummaryDto;
  technician!: UserRefDto | null;
}

/** Evidence file on a timeline event. Open it through GET /attachments/{id}/content. */
export class AttachmentDto {
  id!: string;
  fileName!: string;
  contentType!: string;
  sizeBytes!: number;
  createdAt!: Date;
}

export class TimelineEventDto {
  id!: string;
  occurredAt!: Date;
  description!: string;
  source!: string | null;
  attachments!: AttachmentDto[];
}

export class AttachmentStatusDto {
  /** False when Cloudflare R2 is not configured. Timeline events still work without files. */
  enabled!: boolean;
  maxBytes!: number;
  maxPerEvent!: number;
  allowedTypes!: string[];
}

export class WhyStepDto {
  id!: string;
  position!: number;
  question!: string;
  answer!: string;
  evidence!: string | null;
}

export class FishboneCauseDto {
  id!: string;
  @ApiProperty({ enum: FishboneCategory, enumName: 'FishboneCategory' })
  category!: FishboneCategory;
  description!: string;
  evidence!: string | null;
  isRootCause!: boolean;
}

export class FaultTreeNodeDto {
  id!: string;
  parentId!: string | null;
  @ApiProperty({ enum: FaultTreeNodeType, enumName: 'FaultTreeNodeType' })
  type!: FaultTreeNodeType;
  @ApiProperty({ enum: FaultTreeGate, enumName: 'FaultTreeGate', nullable: true })
  gate!: FaultTreeGate | null;
  label!: string;
  evidence!: string | null;
  isRootCause!: boolean;
}

export class CapaActionDto {
  id!: string;
  @ApiProperty({ enum: ActionType, enumName: 'ActionType' })
  type!: ActionType;
  description!: string;
  successCriterion!: string | null;
  owner!: UserRefDto;
  dueDate!: Date;
  @ApiProperty({ enum: ActionStatus, enumName: 'ActionStatus' })
  status!: ActionStatus;
  completedAt!: Date | null;
  /** True when the due date has passed and the action is not done or cancelled */
  overdue!: boolean;
}

export class RcaReviewDto {
  id!: string;
  reviewer!: UserRefDto;
  @ApiProperty({ enum: ReviewDecision, enumName: 'ReviewDecision' })
  decision!: ReviewDecision;
  comments!: string | null;
  createdAt!: Date;
}

/** Result of the submit checks. The RCA can go to review when `ready` is true. */
export class ReadinessIssueDto {
  /** Workspace step where the item is completed */
  @ApiProperty({ enum: RcaStep, enumName: 'RcaStep' })
  step!: RcaStep;
  message!: string;
}

export class RcaReadinessDto {
  ready!: boolean;
  /** What is still missing, in step order. Only the chosen analysis method is checked. */
  issues!: ReadinessIssueDto[];
}

export class RcaListItemDto {
  id!: string;
  number!: string;
  title!: string;
  @ApiProperty({ enum: RcaStatus, enumName: 'RcaStatus' })
  status!: RcaStatus;
  @ApiProperty({ enum: RcaMethod, enumName: 'RcaMethod' })
  method!: RcaMethod;
  owner!: UserRefDto;
  workOrderId!: string;
  workOrderNumber!: string;
  assetTag!: string;
  assetName!: string;
  @ApiProperty({ enum: FishboneCategory, enumName: 'FishboneCategory', nullable: true })
  rootCauseCategory!: FishboneCategory | null;
  openActionCount!: number;
  overdueActionCount!: number;
  createdAt!: Date;
  updatedAt!: Date;
}

export class RcaDetailDto {
  id!: string;
  number!: string;
  title!: string;
  @ApiProperty({ enum: RcaStatus, enumName: 'RcaStatus' })
  status!: RcaStatus;
  @ApiProperty({ enum: RcaMethod, enumName: 'RcaMethod' })
  method!: RcaMethod;
  owner!: UserRefDto;
  workOrder!: RcaWorkOrderDto;

  problemWhat!: string | null;
  problemWhere!: string | null;
  occurredAt!: Date | null;
  impact!: string | null;
  peopleAffected!: number | null;
  downtimeMinutes!: number | null;
  problemStatement!: string | null;

  rootCause!: string | null;
  @ApiProperty({ enum: FishboneCategory, enumName: 'FishboneCategory', nullable: true })
  rootCauseCategory!: FishboneCategory | null;
  failureMode!: FailureCodeDto | null;
  failureMechanism!: FailureCodeDto | null;
  failureCause!: FailureCodeDto | null;

  verificationCriteria!: string | null;
  verifyBy!: Date | null;
  verifiedAt!: Date | null;
  verificationResult!: string | null;

  managerSummary!: string | null;
  submittedAt!: Date | null;
  approvedAt!: Date | null;
  closedAt!: Date | null;
  createdAt!: Date;
  updatedAt!: Date;

  timelineEvents!: TimelineEventDto[];
  whySteps!: WhyStepDto[];
  fishboneCauses!: FishboneCauseDto[];
  faultTreeNodes!: FaultTreeNodeDto[];
  actions!: CapaActionDto[];
  reviews!: RcaReviewDto[];
  readiness!: RcaReadinessDto;
}
