import { Injectable, NotFoundException } from '@nestjs/common';
import { ActionStatus } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { CreateCapaActionDto, UpdateCapaActionDto } from './dto/rca-input.dto';
import { RcaDetailDto } from './dto/rca.dto';
import { RcaAccessService } from './rca-access.service';
import { RcaService } from './rca.service';

/** Corrective and preventive actions (CAPA). */
@Injectable()
export class RcaActionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: RcaAccessService,
    private readonly users: UsersService,
    private readonly rcaService: RcaService,
  ) {}

  async add(rcaId: string, dto: CreateCapaActionDto): Promise<RcaDetailDto> {
    await this.access.assertCanEdit(rcaId, 'content');
    await this.users.requireActor(dto.ownerId);
    const { completedAt, ...data } = dto;
    const status = data.status ?? ActionStatus.OPEN;
    await this.prisma.capaAction.create({
      data: {
        ...data,
        status,
        completedAt: status === ActionStatus.DONE ? (completedAt ?? new Date()) : null,
        rcaId,
      },
    });
    return this.rcaService.get(rcaId);
  }

  /**
   * While the RCA is a draft every field can change. After approval only the
   * progress (status) of an action can be tracked.
   */
  async update(rcaId: string, actionId: string, dto: UpdateCapaActionDto): Promise<RcaDetailDto> {
    const { status: progress, ...content } = dto;
    if (Object.values(content).some((value) => value !== undefined)) {
      await this.access.assertCanEdit(rcaId, 'content');
    } else {
      await this.access.assertCanEdit(rcaId, 'actionProgress');
    }
    if (content.ownerId) {
      await this.users.requireActor(content.ownerId);
    }
    const { count } = await this.prisma.capaAction.updateMany({
      where: { id: actionId, rcaId },
      data: {
        ...content,
        ...(progress && { status: progress, completedAt: completedAtFor(progress) }),
      },
    });
    if (count === 0) {
      throw new NotFoundException('Action not found');
    }
    return this.rcaService.get(rcaId);
  }

  async delete(rcaId: string, actionId: string): Promise<RcaDetailDto> {
    await this.access.assertCanEdit(rcaId, 'content');
    const { count } = await this.prisma.capaAction.deleteMany({ where: { id: actionId, rcaId } });
    if (count === 0) {
      throw new NotFoundException('Action not found');
    }
    return this.rcaService.get(rcaId);
  }
}

function completedAtFor(status: ActionStatus): Date | null {
  return status === ActionStatus.DONE ? new Date() : null;
}
