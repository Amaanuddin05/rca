import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { FailureCodeType } from '../generated/prisma/enums';

export class AssetClassDto {
  id!: string;
  /** Short code, e.g. AHU */
  code!: string;
  name!: string;
  description!: string;
}

export class FailureCodeDto {
  id!: string;
  @ApiProperty({ enum: FailureCodeType, enumName: 'FailureCodeType' })
  type!: FailureCodeType;
  /** ISO 14224 style code, e.g. BRD or 2.4 */
  code!: string;
  label!: string;
  description!: string;
}

export class FailureCodeQueryDto {
  /** Only return codes that apply to this equipment class */
  @IsOptional()
  @IsUUID()
  assetClassId?: string;
}
