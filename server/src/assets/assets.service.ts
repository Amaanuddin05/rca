import { Injectable, NotFoundException } from '@nestjs/common';
import { formatRcaNumber } from '../common/rca-number';
import { PrismaService } from '../prisma/prisma.service';
import { AssetDetailDto, AssetListItemDto } from './assets.dto';

export const ASSET_SUMMARY_SELECT = {
  id: true,
  tag: true,
  name: true,
  manufacturer: true,
  model: true,
  assetClass: { select: { id: true, code: true, name: true, description: true } },
  location: { select: { id: true, site: true, building: true, area: true } },
} as const;

@Injectable()
export class AssetsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<AssetListItemDto[]> {
    const [assets, downtime, rcaCounts] = await Promise.all([
      this.prisma.asset.findMany({
        select: { ...ASSET_SUMMARY_SELECT, _count: { select: { workOrders: true } } },
        orderBy: { tag: 'asc' },
      }),
      this.prisma.workOrder.groupBy({ by: ['assetId'], _sum: { downtimeMinutes: true } }),
      this.prisma.$queryRaw<{ assetId: string; count: bigint }[]>`
        SELECT wo."assetId", COUNT(*) AS count
        FROM "Rca" r JOIN "WorkOrder" wo ON wo.id = r."workOrderId"
        GROUP BY wo."assetId"`,
    ]);
    const downtimeByAsset = new Map(downtime.map((row) => [row.assetId, row._sum.downtimeMinutes]));
    const rcasByAsset = new Map(rcaCounts.map((row) => [row.assetId, Number(row.count)]));

    return assets.map(({ _count, ...asset }) => ({
      ...asset,
      workOrderCount: _count.workOrders,
      rcaCount: rcasByAsset.get(asset.id) ?? 0,
      downtimeMinutes: downtimeByAsset.get(asset.id) ?? 0,
    }));
  }

  async get(id: string): Promise<AssetDetailDto> {
    const asset = await this.prisma.asset.findUnique({
      where: { id },
      select: {
        ...ASSET_SUMMARY_SELECT,
        installedAt: true,
        workOrders: {
          orderBy: { reportedAt: 'desc' },
          select: {
            id: true,
            number: true,
            title: true,
            priority: true,
            status: true,
            reportedAt: true,
            downtimeMinutes: true,
            rca: {
              select: { id: true, sequence: true, title: true, status: true, rootCause: true },
            },
          },
        },
      },
    });
    if (!asset) {
      throw new NotFoundException(`Asset ${id} not found`);
    }
    return {
      ...asset,
      workOrders: asset.workOrders.map(({ rca, ...workOrder }) => ({
        ...workOrder,
        rca: rca
          ? {
              id: rca.id,
              number: formatRcaNumber(rca.sequence),
              title: rca.title,
              status: rca.status,
              rootCause: rca.rootCause,
            }
          : null,
      })),
    };
  }
}
