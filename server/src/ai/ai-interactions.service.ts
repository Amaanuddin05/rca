import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AiOutcome } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { AiDecisionDto, AiInteractionDto } from './dto/ai.dto';

/** Records what the user did with a suggestion. This feeds prompt improvement. */
@Injectable()
export class AiInteractionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
  ) {}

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
