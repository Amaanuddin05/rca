import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { Prisma } from '../generated/prisma/client';
import { AiFeature, AiOutcome } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { AiDecisionDto, AiInteractionDto, AiLookupDto, LatestQualityCheckDto } from './dto/ai.dto';
import { qualityCheckSchema } from './prompts/quality-check.prompt';

/** Records what the user did with a suggestion. This feeds prompt improvement. */
@Injectable()
export class AiInteractionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
  ) {}

  /**
   * Last successful quality check of an RCA, read back from the AI log. The stored
   * output is checked against the schema again, so an old or damaged row is skipped.
   */
  async latestQualityCheck(rcaId: string): Promise<LatestQualityCheckDto> {
    const row = await this.prisma.aiInteraction.findFirst({
      where: {
        rcaId,
        feature: AiFeature.QUALITY_CHECK,
        outcome: { not: AiOutcome.FAILED },
        response: { not: Prisma.DbNull },
      },
      select: { id: true, model: true, response: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    const parsed = row ? qualityCheckSchema.safeParse(row.response) : null;
    if (!row || !parsed?.success) {
      return { latest: null };
    }
    return {
      latest: {
        interactionId: row.id,
        checkedAt: row.createdAt,
        suggestion: { ...parsed.data, model: row.model },
      },
    };
  }

  async decide(interactionId: string, dto: AiDecisionDto): Promise<void> {
    await this.users.requireActor(dto.actorId);
    const { count } = await this.prisma.aiInteraction.updateMany({
      where: { id: interactionId, outcome: AiOutcome.PENDING },
      data: {
        outcome: dto.outcome,
        wasEdited: dto.outcome === AiOutcome.ACCEPTED ? dto.wasEdited : null,
        decidedById: dto.actorId,
        decidedAt: new Date(),
      },
    });
    if (count === 0) {
      const exists = await this.prisma.aiInteraction.count({ where: { id: interactionId } });
      if (!exists) {
        throw new NotFoundException('AI interaction not found');
      }
      throw new ConflictException('This suggestion was already decided');
    }
  }

  async listForRca(rcaId: string): Promise<AiInteractionDto[]> {
    const rows = await this.prisma.aiInteraction.findMany({
      where: { rcaId },
      select: {
        request: true,
        id: true,
        feature: true,
        promptVersion: true,
        model: true,
        outcome: true,
        wasEdited: true,
        inputTokens: true,
        outputTokens: true,
        cacheReadTokens: true,
        latencyMs: true,
        errorMessage: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(({ request, ...row }) => ({ ...row, lookups: storedLookups(request) }));
  }
}

const storedLookupsSchema = z.object({
  lookups: z.array(
    z.object({
      tool: z.string(),
      input: z.record(z.string(), z.unknown()),
      records: z.array(z.string()).optional(),
      error: z.string().optional(),
    }),
  ),
});

/** Lookups from a stored request; requests without tools or older rows have none. */
export function storedLookups(request: Prisma.JsonValue): AiLookupDto[] {
  const parsed = storedLookupsSchema.safeParse(request);
  if (!parsed.success) {
    return [];
  }
  return parsed.data.lookups.map((lookup) => {
    const records = lookup.records ?? [];
    const error = lookup.error ?? null;
    return {
      tool: lookup.tool,
      text: describeLookup(lookup.tool, lookup.input, records, error),
      records,
      error,
    };
  });
}

/** One readable line per lookup for the AI log: what was looked up, then what came back. */
function describeLookup(
  tool: string,
  input: Record<string, unknown>,
  records: string[],
  error: string | null,
): string {
  const value = (key: string) => {
    const raw = input[key];
    return typeof raw === 'string' || typeof raw === 'number' ? String(raw) : '';
  };
  const found = records.length > 0 ? records.join(', ') : 'nothing found';
  let action: string;
  let result: string | null = found;
  switch (tool) {
    case 'get_asset_history':
      action = `Work orders on ${value('assetTag')}`;
      break;
    case 'search_past_rcas':
      action = `Searched RCAs for "${value('query')}"${input.sameAssetClassOnly === true ? ' (same equipment class)' : ''}`;
      break;
    case 'get_rca':
    case 'get_work_order':
      action = `Opened ${value('number')}`;
      result = null;
      break;
    default:
      action = tool;
  }
  const outcome = error ?? result;
  return outcome ? `${action}: ${outcome}` : action;
}
