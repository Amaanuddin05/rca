import { ApiProperty } from '@nestjs/swagger';
import { FishboneCategory, RcaStatus } from '../generated/prisma/enums';
import { UserRefDto } from '../users/users.dto';

export class CategoryCountDto {
  @ApiProperty({ enum: FishboneCategory, enumName: 'FishboneCategory' })
  category!: FishboneCategory;
  count!: number;
}

export class FailureCauseCountDto {
  code!: string;
  label!: string;
  count!: number;
}

export class StatusCountDto {
  @ApiProperty({ enum: RcaStatus, enumName: 'RcaStatus' })
  status!: RcaStatus;
  count!: number;
}

export class AffectedAssetDto {
  assetId!: string;
  tag!: string;
  name!: string;
  workOrderCount!: number;
  downtimeMinutes!: number;
}

export class OverdueActionDto {
  actionId!: string;
  rcaId!: string;
  rcaNumber!: string;
  assetTag!: string;
  description!: string;
  owner!: UserRefDto;
  dueDate!: Date;
  daysOverdue!: number;
}

export class AiUsageDto {
  /** Suggestions that reached a decision or are still pending */
  suggestions!: number;
  accepted!: number;
  acceptedWithEdits!: number;
  rejected!: number;
  failed!: number;
  inputTokens!: number;
  outputTokens!: number;
  cacheReadTokens!: number;
}

export class InsightsDto {
  statusCounts!: StatusCountDto[];
  rootCauseCategories!: CategoryCountDto[];
  failureCauses!: FailureCauseCountDto[];
  mostAffectedAssets!: AffectedAssetDto[];
  overdueActions!: OverdueActionDto[];
  aiUsage!: AiUsageDto;
}
