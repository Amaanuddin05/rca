import { Injectable } from '@nestjs/common';
import { formatRcaNumber } from '../common/rca-number';
import { ActionStatus, AiOutcome } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { USER_REF_SELECT } from '../users/users.dto';
import { AffectedAssetDto, AiUsageDto, FailureCauseCountDto, InsightsDto } from './insights.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
const TOP_ASSETS = 5;

/** Learning across RCAs: recurring causes, problem assets and overdue actions. */
@Injectable()
export class InsightsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<InsightsDto> {
    const now = new Date();
    const [statusCounts, categories, failureCauses, mostAffectedAssets, overdue, aiUsage] =
      await Promise.all([
        this.prisma.rca.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.rca.groupBy({
          by: ['rootCauseCategory'],
          where: { rootCauseCategory: { not: null } },
          _count: { _all: true },
        }),
        this.failureCauseCounts(),
        this.mostAffectedAssets(),
        this.prisma.capaAction.findMany({
          where: {
            status: { in: [ActionStatus.OPEN, ActionStatus.IN_PROGRESS] },
            dueDate: { lt: now },
          },
          select: {
            id: true,
            description: true,
            dueDate: true,
            owner: { select: USER_REF_SELECT },
            rca: {
              select: {
                id: true,
                sequence: true,
                workOrder: { select: { asset: { select: { tag: true } } } },
              },
            },
          },
          orderBy: { dueDate: 'asc' },
        }),
        this.aiUsage(),
      ]);

    return {
      statusCounts: statusCounts.map((row) => ({ status: row.status, count: row._count._all })),
      rootCauseCategories: categories
        .flatMap((row) =>
          row.rootCauseCategory
            ? [{ category: row.rootCauseCategory, count: row._count._all }]
            : [],
        )
        .sort((a, b) => b.count - a.count),
      failureCauses,
      mostAffectedAssets,
      overdueActions: overdue.map((action) => ({
        actionId: action.id,
        rcaId: action.rca.id,
        rcaNumber: formatRcaNumber(action.rca.sequence),
        assetTag: action.rca.workOrder.asset.tag,
        description: action.description,
        owner: action.owner,
        dueDate: action.dueDate,
        daysOverdue: Math.floor((now.getTime() - action.dueDate.getTime()) / DAY_MS),
      })),
      aiUsage,
    };
  }

  private async failureCauseCounts(): Promise<FailureCauseCountDto[]> {
    const rows = await this.prisma.$queryRaw<{ code: string; label: string; count: bigint }[]>`
      SELECT fc.code, fc.label, COUNT(*) AS count
      FROM "Rca" r JOIN "FailureCode" fc ON fc.id = r."failureCauseId"
      GROUP BY fc.code, fc.label
      ORDER BY count DESC, fc.code`;
    return rows.map((row) => ({ ...row, count: Number(row.count) }));
  }

  /** Assets ranked by number of work orders, then by total downtime. */
  private async mostAffectedAssets(): Promise<AffectedAssetDto[]> {
    const rows = await this.prisma.$queryRaw<
      {
        assetId: string;
        tag: string;
        name: string;
        workOrderCount: bigint;
        downtimeMinutes: bigint;
      }[]
    >`
      SELECT a.id AS "assetId", a.tag, a.name,
             COUNT(wo.id) AS "workOrderCount",
             COALESCE(SUM(wo."downtimeMinutes"), 0) AS "downtimeMinutes"
      FROM "Asset" a JOIN "WorkOrder" wo ON wo."assetId" = a.id
      GROUP BY a.id, a.tag, a.name
      ORDER BY "workOrderCount" DESC, "downtimeMinutes" DESC
      LIMIT ${TOP_ASSETS}`;
    return rows.map((row) => ({
      ...row,
      workOrderCount: Number(row.workOrderCount),
      downtimeMinutes: Number(row.downtimeMinutes),
    }));
  }

  private async aiUsage(): Promise<AiUsageDto> {
    const [byOutcome, edited, tokens] = await Promise.all([
      this.prisma.aiInteraction.groupBy({ by: ['outcome'], _count: { _all: true } }),
      this.prisma.aiInteraction.count({
        where: { outcome: AiOutcome.ACCEPTED, wasEdited: true },
      }),
      this.prisma.aiInteraction.aggregate({
        _sum: { inputTokens: true, outputTokens: true, cacheReadTokens: true },
      }),
    ]);
    const count = (outcome: AiOutcome) =>
      byOutcome.find((row) => row.outcome === outcome)?._count._all ?? 0;
    return {
      suggestions: count(AiOutcome.PENDING) + count(AiOutcome.ACCEPTED) + count(AiOutcome.REJECTED),
      accepted: count(AiOutcome.ACCEPTED),
      acceptedWithEdits: edited,
      rejected: count(AiOutcome.REJECTED),
      failed: count(AiOutcome.FAILED),
      inputTokens: tokens._sum.inputTokens ?? 0,
      outputTokens: tokens._sum.outputTokens ?? 0,
      cacheReadTokens: tokens._sum.cacheReadTokens ?? 0,
    };
  }
}
