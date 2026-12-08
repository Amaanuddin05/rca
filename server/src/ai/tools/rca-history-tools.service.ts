import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { formatRcaNumber } from '../../common/rca-number';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RcaService } from '../../rca/rca.service';
import { formatRcaContext, formatSiteTime } from '../rca-prompt-context';
import { SimilarCasesService } from '../similar-cases.service';
import { AiSource, AiTool, AiToolError, defineTool } from './ai-tool';

const MAX_ROWS = 10;

const WORK_ORDER_SELECT = {
  id: true,
  number: true,
  title: true,
  description: true,
  priority: true,
  status: true,
  technicianNotes: true,
  reportedAt: true,
  completedAt: true,
  downtimeMinutes: true,
  assetId: true,
  rca: { select: { sequence: true, status: true, rootCause: true } },
} satisfies Prisma.WorkOrderSelect;

type WorkOrderRow = Prisma.WorkOrderGetPayload<{ select: typeof WORK_ORDER_SELECT }>;

/**
 * Read-only lookups into the maintenance history for Claude: earlier work
 * orders on an asset, single work orders and earlier RCAs. The RCA being
 * analysed is never returned; its facts are already in the prompt.
 */
@Injectable()
export class RcaHistoryToolsService {
  private readonly timeZone: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly similarCases: SimilarCasesService,
    private readonly rcaService: RcaService,
    config: ConfigService,
  ) {
    this.timeZone = config.getOrThrow<string>('SITE_TIME_ZONE');
  }

  readonly tools: AiTool[] = [
    defineTool({
      name: 'get_asset_history',
      description:
        'Lists earlier work orders on one asset, newest first, with the technician notes and the linked RCA if there is one. Use it to find repeat failures on the asset in the input or on a similar asset.',
      input: z.strictObject({
        assetTag: z.string().describe('Asset tag, for example AHU-03'),
        limit: z.number().int().describe(`How many work orders to return, 1 to ${MAX_ROWS}`),
      }),
      run: async ({ assetTag, limit }, context) => {
        const asset = await this.prisma.asset.findUnique({
          where: { tag: assetTag.trim().toUpperCase() },
          select: {
            tag: true,
            name: true,
            manufacturer: true,
            model: true,
            installedAt: true,
            assetClass: { select: { name: true } },
            location: { select: { building: true, area: true } },
            workOrders: {
              where: { id: { not: context.workOrderId } },
              orderBy: { reportedAt: 'desc' },
              take: clamp(limit),
              select: WORK_ORDER_SELECT,
            },
          },
        });
        if (!asset) {
          throw new AiToolError(`No asset with tag ${assetTag}`);
        }
        const { workOrders, ...details } = asset;
        return {
          data: {
            asset: {
              ...details,
              assetClass: details.assetClass.name,
              installedAt: this.time(details.installedAt),
            },
            earlierWorkOrders: workOrders.map((row) => this.workOrderData(row)),
          },
          sources: workOrders.map(workOrderSource),
        };
      },
    }),
    defineTool({
      name: 'get_work_order',
      description:
        'Returns one earlier work order in full, by number. Use it when a number is mentioned in a note or another record.',
      input: z.strictObject({
        number: z.string().describe('Work order number, for example WO-1042'),
      }),
      run: async ({ number }, context) => {
        const row = await this.prisma.workOrder.findUnique({
          where: { number: number.trim().toUpperCase() },
          select: {
            ...WORK_ORDER_SELECT,
            startedAt: true,
            asset: { select: { tag: true, name: true, assetClass: { select: { name: true } } } },
          },
        });
        if (!row) {
          throw new AiToolError(`No work order with number ${number}`);
        }
        if (row.id === context.workOrderId) {
          throw new AiToolError(`${row.number} is the work order of this RCA; it is in the input.`);
        }
        return {
          data: {
            ...this.workOrderData(row),
            startedAt: this.time(row.startedAt),
            asset: `${row.asset.tag} (${row.asset.name}), class ${row.asset.assetClass.name}`,
          },
          sources: [workOrderSource(row)],
        };
      },
    }),
    defineTool({
      name: 'search_past_rcas',
      description:
        'Searches earlier RCAs by words (failure, component, cause), best matches first. RCAs on the same equipment class as this RCA rank higher. Returns the problem statement and confirmed root cause of each; open one with get_rca for its actions and whether they worked.',
      input: z.strictObject({
        query: z.string().describe('Words to search for, for example "belt tension fan trip"'),
        sameAssetClassOnly: z
          .boolean()
          .describe('true to return only RCAs on the same equipment class as this RCA'),
      }),
      run: async ({ query, sameAssetClassOnly }, context) => {
        const rows = await this.similarCases.search(query, {
          excludeRcaId: context.rcaId,
          assetClassId: context.assetClassId,
          sameClassOnly: sameAssetClassOnly,
          limit: MAX_ROWS,
        });
        return {
          data: rows.map((row) => ({
            number: formatRcaNumber(row.sequence),
            title: row.title,
            status: row.status,
            asset: `${row.assetTag} (${row.assetClass})`,
            problemStatement: row.problemStatement,
            rootCause: row.rootCause,
          })),
          sources: rows.map((row) => ({
            kind: 'RCA' as const,
            id: row.id,
            number: formatRcaNumber(row.sequence),
            title: row.title,
            assetId: row.assetId,
          })),
        };
      },
    }),
    defineTool({
      name: 'get_rca',
      description:
        'Returns one earlier RCA in full, by number: problem, analysis, root cause, failure codes, corrective and preventive actions with their status, and the verification result that shows whether the actions worked.',
      input: z.strictObject({
        number: z.string().describe('RCA number, for example RCA-0001'),
      }),
      run: async ({ number }, context) => {
        const sequence = /^RCA-(\d+)$/i.exec(number.trim())?.[1];
        const found = sequence
          ? await this.prisma.rca.findUnique({
              where: { sequence: Number(sequence) },
              select: { id: true },
            })
          : null;
        if (!found) {
          throw new AiToolError(`No RCA with number ${number}`);
        }
        if (found.id === context.rcaId) {
          throw new AiToolError(`${number} is the RCA being analysed; it is in the input.`);
        }
        const rca = await this.rcaService.get(found.id);
        const outcome = `<outcome>
Status: ${rca.status}
Verified: ${formatSiteTime(rca.verifiedAt, this.timeZone)}
Verification result: ${rca.verificationResult?.trim() || '(not recorded)'}
</outcome>`;
        return {
          data: `<rca number="${rca.number}" title="${rca.title}">
${formatRcaContext(rca, { analysis: true, rootCause: true, actions: true, timeZone: this.timeZone })}

${outcome}
</rca>`,
          sources: [
            {
              kind: 'RCA',
              id: rca.id,
              number: rca.number,
              title: rca.title,
              assetId: rca.workOrder.asset.id,
            },
          ],
        };
      },
    }),
  ];

  private time(value: Date | null): string | null {
    return value ? formatSiteTime(value, this.timeZone) : null;
  }

  private workOrderData(row: WorkOrderRow) {
    return {
      number: row.number,
      title: row.title,
      description: row.description,
      priority: row.priority,
      status: row.status,
      reportedAt: this.time(row.reportedAt),
      completedAt: this.time(row.completedAt),
      downtimeMinutes: row.downtimeMinutes,
      technicianNotes: row.technicianNotes,
      rca: row.rca
        ? {
            number: formatRcaNumber(row.rca.sequence),
            status: row.rca.status,
            rootCause: row.rca.rootCause,
          }
        : null,
    };
  }
}

function workOrderSource(row: WorkOrderRow): AiSource {
  return {
    kind: 'WORK_ORDER',
    id: row.id,
    number: row.number,
    title: row.title,
    assetId: row.assetId,
  };
}

function clamp(limit: number): number {
  return Math.min(Math.max(limit, 1), MAX_ROWS);
}
