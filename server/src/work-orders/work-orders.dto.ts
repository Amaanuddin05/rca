import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { RcaStatus, WorkOrderPriority, WorkOrderStatus } from '../generated/prisma/enums';
import { AssetSummaryDto } from '../assets/assets.dto';
import { UserRefDto } from '../users/users.dto';

export class WorkOrderQueryDto {
  /** Matches number, title, description or asset tag */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: WorkOrderStatus, enumName: 'WorkOrderStatus' })
  @IsOptional()
  @IsEnum(WorkOrderStatus)
  status?: WorkOrderStatus;

  @ApiPropertyOptional({ enum: WorkOrderPriority, enumName: 'WorkOrderPriority' })
  @IsOptional()
  @IsEnum(WorkOrderPriority)
  priority?: WorkOrderPriority;
}

export class WorkOrderRcaRefDto {
  id!: string;
  number!: string;
  @ApiProperty({ enum: RcaStatus, enumName: 'RcaStatus' })
  status!: RcaStatus;
}

export class WorkOrderDto {
  id!: string;
  number!: string;
  title!: string;
  description!: string;
  @ApiProperty({ enum: WorkOrderPriority, enumName: 'WorkOrderPriority' })
  priority!: WorkOrderPriority;
  @ApiProperty({ enum: WorkOrderStatus, enumName: 'WorkOrderStatus' })
  status!: WorkOrderStatus;
  technicianNotes!: string | null;
  reportedAt!: Date;
  startedAt!: Date | null;
  completedAt!: Date | null;
  downtimeMinutes!: number | null;
  asset!: AssetSummaryDto;
  technician!: UserRefDto | null;
  rca!: WorkOrderRcaRefDto | null;
}
