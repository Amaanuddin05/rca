import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { AiFeature, AiOutcome } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { AiDecisionDto, AiInteractionDto, LatestQualityCheckDto } from './dto/ai.dto';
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

  listForRca(rcaId: string): Promise<AiInteractionDto[]> {
    return this.prisma.aiInteraction.findMany({
      where: { rcaId },
      select: {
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
  }
}
