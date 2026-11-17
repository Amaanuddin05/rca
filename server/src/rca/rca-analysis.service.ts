import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { FaultTreeNodeType } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import {
  CreateFaultTreeNodeDto,
  CreateFishboneCauseDto,
  CreateTimelineEventDto,
  ReplaceWhyStepsDto,
  UpdateFaultTreeNodeDto,
  UpdateFishboneCauseDto,
  UpdateTimelineEventDto,
} from './dto/rca-input.dto';
import { RcaDetailDto } from './dto/rca.dto';
import { RcaAccessService } from './rca-access.service';
import { RcaService } from './rca.service';

/** Timeline of events and the cause analysis methods (5 Whys, fishbone, fault tree). */
@Injectable()
export class RcaAnalysisService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: RcaAccessService,
    private readonly rcaService: RcaService,
    private readonly storage: StorageService,
  ) {}

  async addTimelineEvent(rcaId: string, dto: CreateTimelineEventDto): Promise<RcaDetailDto> {
    await this.access.assertCanEdit(rcaId, 'content');
    await this.prisma.timelineEvent.create({ data: { ...dto, rcaId } });
    return this.rcaService.get(rcaId);
  }

  async updateTimelineEvent(
    rcaId: string,
    eventId: string,
    dto: UpdateTimelineEventDto,
  ): Promise<RcaDetailDto> {
    await this.access.assertCanEdit(rcaId, 'content');
    await this.assertUpdated(
      this.prisma.timelineEvent.updateMany({ where: { id: eventId, rcaId }, data: dto }),
      'Timeline event',
    );
    return this.rcaService.get(rcaId);
  }

  /** Deleting an event also removes its files from storage (rows go by cascade). */
  async deleteTimelineEvent(rcaId: string, eventId: string): Promise<RcaDetailDto> {
    await this.access.assertCanEdit(rcaId, 'content');
    const files = await this.prisma.attachment.findMany({
      where: { timelineEventId: eventId, timelineEvent: { rcaId } },
      select: { storageKey: true },
    });
    await this.assertUpdated(
      this.prisma.timelineEvent.deleteMany({ where: { id: eventId, rcaId } }),
      'Timeline event',
    );
    await this.storage.deleteQuietly(files.map((file) => file.storageKey));
    return this.rcaService.get(rcaId);
  }

  /** Replaces the whole 5 Whys chain in one transaction so positions stay consistent. */
  async replaceWhySteps(rcaId: string, dto: ReplaceWhyStepsDto): Promise<RcaDetailDto> {
    await this.access.assertCanEdit(rcaId, 'content');
    await this.prisma.$transaction([
      this.prisma.whyStep.deleteMany({ where: { rcaId } }),
      this.prisma.whyStep.createMany({
        data: dto.steps.map((step, index) => ({ ...step, rcaId, position: index + 1 })),
      }),
    ]);
    return this.rcaService.get(rcaId);
  }

  async addFishboneCause(rcaId: string, dto: CreateFishboneCauseDto): Promise<RcaDetailDto> {
    await this.access.assertCanEdit(rcaId, 'content');
    await this.prisma.fishboneCause.create({ data: { ...dto, rcaId } });
    return this.rcaService.get(rcaId);
  }

  async updateFishboneCause(
    rcaId: string,
    causeId: string,
    dto: UpdateFishboneCauseDto,
  ): Promise<RcaDetailDto> {
    await this.access.assertCanEdit(rcaId, 'content');
    await this.assertUpdated(
      this.prisma.fishboneCause.updateMany({ where: { id: causeId, rcaId }, data: dto }),
      'Fishbone cause',
    );
    return this.rcaService.get(rcaId);
  }

  async deleteFishboneCause(rcaId: string, causeId: string): Promise<RcaDetailDto> {
    await this.access.assertCanEdit(rcaId, 'content');
    await this.assertUpdated(
      this.prisma.fishboneCause.deleteMany({ where: { id: causeId, rcaId } }),
      'Fishbone cause',
    );
    return this.rcaService.get(rcaId);
  }

  async addFaultTreeNode(rcaId: string, dto: CreateFaultTreeNodeDto): Promise<RcaDetailDto> {
    await this.access.assertCanEdit(rcaId, 'content');
    await this.assertValidTreePosition(rcaId, dto.type, dto.parentId ?? null);
    await this.prisma.faultTreeNode.create({
      data: { ...dto, gate: dto.type === FaultTreeNodeType.BASIC ? null : dto.gate, rcaId },
    });
    return this.rcaService.get(rcaId);
  }

  async updateFaultTreeNode(
    rcaId: string,
    nodeId: string,
    dto: UpdateFaultTreeNodeDto,
  ): Promise<RcaDetailDto> {
    await this.access.assertCanEdit(rcaId, 'content');
    const node = await this.prisma.faultTreeNode.findFirst({
      where: { id: nodeId, rcaId },
      select: { type: true, parentId: true },
    });
    if (!node) {
      throw new NotFoundException('Fault tree node not found');
    }
    const type = dto.type ?? node.type;
    const parentId = dto.parentId === undefined ? node.parentId : dto.parentId;
    if (parentId === nodeId) {
      throw new BadRequestException('A fault tree event cannot be its own parent');
    }
    await this.assertValidTreePosition(rcaId, type, parentId, nodeId);
    await this.prisma.faultTreeNode.update({
      where: { id: nodeId },
      data: { ...dto, ...(type === FaultTreeNodeType.BASIC && { gate: null }) },
    });
    return this.rcaService.get(rcaId);
  }

  /** Deletes the event and, through the cascade, everything below it. */
  async deleteFaultTreeNode(rcaId: string, nodeId: string): Promise<RcaDetailDto> {
    await this.access.assertCanEdit(rcaId, 'content');
    await this.assertUpdated(
      this.prisma.faultTreeNode.deleteMany({ where: { id: nodeId, rcaId } }),
      'Fault tree node',
    );
    return this.rcaService.get(rcaId);
  }

  /**
   * A tree has exactly one top event without a parent. Other events hang
   * below an event of the same RCA that is not a basic event.
   */
  private async assertValidTreePosition(
    rcaId: string,
    type: FaultTreeNodeType,
    parentId: string | null,
    nodeId?: string,
  ): Promise<void> {
    if (type === FaultTreeNodeType.TOP_EVENT) {
      if (parentId) {
        throw new BadRequestException('The top event cannot have a parent');
      }
      const otherTop = await this.prisma.faultTreeNode.count({
        where: { rcaId, type: FaultTreeNodeType.TOP_EVENT, NOT: nodeId ? { id: nodeId } : {} },
      });
      if (otherTop > 0) {
        throw new BadRequestException('This fault tree already has a top event');
      }
      return;
    }
    if (!parentId) {
      throw new BadRequestException('Intermediate and basic events need a parent event');
    }
    const parent = await this.prisma.faultTreeNode.findFirst({
      where: { id: parentId, rcaId },
      select: { type: true },
    });
    if (!parent) {
      throw new BadRequestException('Parent event not found in this fault tree');
    }
    if (parent.type === FaultTreeNodeType.BASIC) {
      throw new BadRequestException('Basic events cannot have child events');
    }
  }

  private async assertUpdated(operation: Promise<{ count: number }>, what: string): Promise<void> {
    const { count } = await operation;
    if (count === 0) {
      throw new NotFoundException(`${what} not found`);
    }
  }
}
