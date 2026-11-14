import { ApiProperty } from '@nestjs/swagger';
import { RcaStatus, WorkOrderPriority, WorkOrderStatus } from '../generated/prisma/enums';
import { AssetClassDto } from '../catalog/catalog.dto';

export class LocationDto {
  id!: string;
  site!: string;
  building!: string;
  area!: string;
}

/** Asset with its equipment class and location */
export class AssetSummaryDto {
  id!: string;
  tag!: string;
  name!: string;
  manufacturer!: string;
  model!: string;
  assetClass!: AssetClassDto;
  location!: LocationDto;
}

export class AssetListItemDto extends AssetSummaryDto {
  workOrderCount!: number;
  rcaCount!: number;
  /** Total downtime recorded on this asset's work orders, in minutes */
  downtimeMinutes!: number;
}

export class AssetWorkOrderDto {
  id!: string;
  number!: string;
  title!: string;
  @ApiProperty({ enum: WorkOrderPriority, enumName: 'WorkOrderPriority' })
  priority!: WorkOrderPriority;
  @ApiProperty({ enum: WorkOrderStatus, enumName: 'WorkOrderStatus' })
  status!: WorkOrderStatus;
  reportedAt!: Date;
  downtimeMinutes!: number | null;
  rca!: AssetRcaRefDto | null;
}

export class AssetRcaRefDto {
  id!: string;
  number!: string;
  title!: string;
  @ApiProperty({ enum: RcaStatus, enumName: 'RcaStatus' })
  status!: RcaStatus;
  rootCause!: string | null;
}

export class AssetDetailDto extends AssetSummaryDto {
  installedAt!: Date | null;
  workOrders!: AssetWorkOrderDto[];
}
