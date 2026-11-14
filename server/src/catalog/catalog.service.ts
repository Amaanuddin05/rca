import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AssetClassDto, FailureCodeDto } from './catalog.dto';

const FAILURE_CODE_SELECT = {
  id: true,
  type: true,
  code: true,
  label: true,
  description: true,
} as const;

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  listAssetClasses(): Promise<AssetClassDto[]> {
    return this.prisma.assetClass.findMany({
      select: { id: true, code: true, name: true, description: true },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Failure codes for one equipment class: codes linked to that class plus
   * generic codes that are linked to no class at all.
   */
  listFailureCodes(assetClassId?: string): Promise<FailureCodeDto[]> {
    return this.prisma.failureCode.findMany({
      where: assetClassId
        ? {
            OR: [{ assetClasses: { some: { id: assetClassId } } }, { assetClasses: { none: {} } }],
          }
        : undefined,
      select: FAILURE_CODE_SELECT,
      orderBy: [{ type: 'asc' }, { code: 'asc' }],
    });
  }
}
