import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ASSET_SUMMARY_SELECT } from '../assets/assets.service';
import { formatRcaNumber } from '../common/rca-number';
import { Prisma } from '../generated/prisma/client';
import { ActionStatus, FailureCodeType } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { USER_REF_SELECT } from '../users/users.dto';
import { UsersService } from '../users/users.service';
import { CreateRcaDto, RcaQueryDto, UpdateRcaDto } from './dto/rca-input.dto';
import { CapaActionDto, RcaDetailDto, RcaListItemDto } from './dto/rca.dto';
import { EditKind, RcaAccessService } from './rca-access.service';
import { checkReadiness } from './rca-readiness';
import { rcaStartBlocker } from './rca-start';

const FAILURE_CODE_SELECT = {
  id: true,
  type: true,
  code: true,
  label: true,
  description: true,
} as const;

const OPEN_ACTION_STATUSES = [ActionStatus.OPEN, ActionStatus.IN_PROGRESS];

export const RCA_DETAIL_SELECT = {
  id: true,
  sequence: true,
  title: true,
  status: true,
  method: true,
  owner: { select: USER_REF_SELECT },
  workOrder: {
    select: {
      id: true,
      number: true,
      title: true,
      description: true,
      technicianNotes: true,
      reportedAt: true,
      startedAt: true,
      completedAt: true,
      downtimeMinutes: true,
      asset: { select: ASSET_SUMMARY_SELECT },
      technician: { select: USER_REF_SELECT },
    },
  },
  problemWhat: true,
  problemWhere: true,
  occurredAt: true,
  impact: true,
  peopleAffected: true,
  downtimeMinutes: true,
  problemStatement: true,
  rootCause: true,
  rootCauseCategory: true,
  failureModeId: true,
  failureMechanismId: true,
  failureCauseId: true,
  failureMode: { select: FAILURE_CODE_SELECT },
  failureMechanism: { select: FAILURE_CODE_SELECT },
  failureCause: { select: FAILURE_CODE_SELECT },
  verificationCriteria: true,
  verifyBy: true,
  verifiedAt: true,
  verificationResult: true,
  managerSummary: true,
  submittedAt: true,
  approvedAt: true,
  closedAt: true,
  createdAt: true,
  updatedAt: true,
  timelineEvents: {
    select: {
      id: true,
      occurredAt: true,
      description: true,
      source: true,
      attachments: {
        select: { id: true, fileName: true, contentType: true, sizeBytes: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      },
    },
    orderBy: { occurredAt: 'asc' },
  },
  whySteps: {
    select: { id: true, position: true, question: true, answer: true, evidence: true },
    orderBy: { position: 'asc' },
  },
  fishboneCauses: {
    select: { id: true, category: true, description: true, evidence: true, isRootCause: true },
    orderBy: { createdAt: 'asc' },
  },
  faultTreeNodes: {
    select: {
      id: true,
      parentId: true,
      type: true,
      gate: true,
      label: true,
      evidence: true,
      isRootCause: true,
    },
    orderBy: { createdAt: 'asc' },
  },
  actions: {
    select: {
      id: true,
      type: true,
      description: true,
      successCriterion: true,
      owner: { select: USER_REF_SELECT },
      dueDate: true,
      status: true,
      completedAt: true,
    },
    orderBy: [{ type: 'asc' }, { dueDate: 'asc' }],
  },
  reviews: {
    select: {
      id: true,
      reviewer: { select: USER_REF_SELECT },
      decision: true,
      comments: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.RcaSelect;

export type RcaDetailRow = Prisma.RcaGetPayload<{ select: typeof RCA_DETAIL_SELECT }>;

const CONTENT_FIELDS = [
  'title',
  'ownerId',
  'method',
  'problemWhat',
  'problemWhere',
  'occurredAt',
  'impact',
  'peopleAffected',
  'downtimeMinutes',
  'problemStatement',
  'rootCause',
  'rootCauseCategory',
  'failureModeId',
  'failureMechanismId',
  'failureCauseId',
] as const satisfies readonly (keyof UpdateRcaDto)[];

const VERIFICATION_PLAN_FIELDS = [
  'verificationCriteria',
  'verifyBy',
] as const satisfies readonly (keyof UpdateRcaDto)[];

const VERIFICATION_RESULT_FIELDS = [
  'verifiedAt',
  'verificationResult',
] as const satisfies readonly (keyof UpdateRcaDto)[];

@Injectable()
export class RcaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: RcaAccessService,
    private readonly users: UsersService,
  ) {}

  async list(query: RcaQueryDto): Promise<RcaListItemDto[]> {
    const search = query.search?.trim();
    const now = new Date();
    const rows = await this.prisma.rca.findMany({
      where: {
        status: query.status,
        method: query.method,
        ownerId: query.ownerId,
        ...(search && {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { rootCause: { contains: search, mode: 'insensitive' } },
            { workOrder: { number: { contains: search, mode: 'insensitive' } } },
            { workOrder: { asset: { tag: { contains: search, mode: 'insensitive' } } } },
          ],
        }),
      },
      select: {
        id: true,
        sequence: true,
        title: true,
        status: true,
        method: true,
        rootCauseCategory: true,
        createdAt: true,
        updatedAt: true,
        owner: { select: USER_REF_SELECT },
        workOrder: {
          select: { id: true, number: true, asset: { select: { tag: true, name: true } } },
        },
        _count: {
          select: {
            actions: { where: { status: { in: OPEN_ACTION_STATUSES } } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const overdue = await this.prisma.capaAction.groupBy({
      by: ['rcaId'],
      where: {
        rcaId: { in: rows.map((row) => row.id) },
        status: { in: OPEN_ACTION_STATUSES },
        dueDate: { lt: now },
      },
      _count: { _all: true },
    });
    const overdueByRca = new Map(overdue.map((row) => [row.rcaId, row._count._all]));

    return rows.map((row) => ({
      id: row.id,
      number: formatRcaNumber(row.sequence),
      title: row.title,
      status: row.status,
      method: row.method,
      owner: row.owner,
      workOrderId: row.workOrder.id,
      workOrderNumber: row.workOrder.number,
      assetTag: row.workOrder.asset.tag,
      assetName: row.workOrder.asset.name,
      rootCauseCategory: row.rootCauseCategory,
      openActionCount: row._count.actions,
      overdueActionCount: overdueByRca.get(row.id) ?? 0,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));
  }

  /**
   * Starts an RCA from a work order. Known facts are copied from the work
   * order so the user does not type them again.
   */
  async create(dto: CreateRcaDto): Promise<RcaDetailDto> {
    await this.users.requireActor(dto.ownerId);
    const workOrder = await this.prisma.workOrder.findUnique({
      where: { id: dto.workOrderId },
      select: {
        id: true,
        number: true,
        title: true,
        status: true,
        reportedAt: true,
        startedAt: true,
        completedAt: true,
        downtimeMinutes: true,
        asset: { select: { tag: true, location: { select: { building: true, area: true } } } },
        rca: { select: { id: true } },
      },
    });
    if (!workOrder) {
      throw new NotFoundException(`Work order ${dto.workOrderId} not found`);
    }
    if (workOrder.rca) {
      throw new ConflictException(`Work order ${workOrder.number} already has an RCA`);
    }
    const blocker = rcaStartBlocker(workOrder);
    if (blocker) {
      throw new BadRequestException(blocker);
    }

    const source = `Work order ${workOrder.number}`;
    const timeline: Prisma.TimelineEventCreateWithoutRcaInput[] = [
      { occurredAt: workOrder.reportedAt, description: 'Problem reported', source },
    ];
    if (workOrder.startedAt) {
      timeline.push({ occurredAt: workOrder.startedAt, description: 'Work started', source });
    }
    if (workOrder.completedAt) {
      timeline.push({
        occurredAt: workOrder.completedAt,
        description: 'Work completed, asset returned to service',
        source,
      });
    }

    const { location } = workOrder.asset;
    const rca = await this.prisma.rca.create({
      data: {
        title: workOrder.title,
        workOrderId: workOrder.id,
        ownerId: dto.ownerId,
        problemWhere: `${workOrder.asset.tag}, ${location.building}, ${location.area}`,
        occurredAt: workOrder.reportedAt,
        downtimeMinutes: workOrder.downtimeMinutes,
        timelineEvents: { create: timeline },
      },
      select: { id: true },
    });
    return this.get(rca.id);
  }

  async get(id: string): Promise<RcaDetailDto> {
    const row = await this.prisma.rca.findUnique({ where: { id }, select: RCA_DETAIL_SELECT });
    if (!row) {
      throw new NotFoundException(`RCA ${id} not found`);
    }
    return toRcaDetailDto(row);
  }

  async update(id: string, dto: UpdateRcaDto): Promise<RcaDetailDto> {
    const kinds = editKindsFor(dto);
    for (const kind of kinds) {
      await this.access.assertCanEdit(id, kind);
    }
    if (kinds.length === 0) {
      await this.access.assertCanEdit(id, 'summary');
    }
    if (dto.ownerId) {
      await this.users.requireActor(dto.ownerId);
    }
    await this.assertFailureCodesFit(id, dto);

    await this.prisma.rca.update({ where: { id }, data: dto });
    return this.get(id);
  }

  /** Checks that chosen codes have the right type and apply to the asset's class. */
  private async assertFailureCodesFit(rcaId: string, dto: UpdateRcaDto): Promise<void> {
    const requested: [string | null | undefined, FailureCodeType][] = [
      [dto.failureModeId, FailureCodeType.MODE],
      [dto.failureMechanismId, FailureCodeType.MECHANISM],
      [dto.failureCauseId, FailureCodeType.CAUSE],
    ];
    const toCheck = requested.filter((entry): entry is [string, FailureCodeType] => !!entry[0]);
    if (toCheck.length === 0) {
      return;
    }

    const rca = await this.prisma.rca.findUniqueOrThrow({
      where: { id: rcaId },
      select: { workOrder: { select: { asset: { select: { assetClassId: true } } } } },
    });
    const assetClassId = rca.workOrder.asset.assetClassId;
    const codes = await this.prisma.failureCode.findMany({
      where: {
        id: { in: toCheck.map(([codeId]) => codeId) },
        OR: [{ assetClasses: { some: { id: assetClassId } } }, { assetClasses: { none: {} } }],
      },
      select: { id: true, type: true },
    });
    const typeById = new Map(codes.map((code) => [code.id, code.type]));
    for (const [codeId, expectedType] of toCheck) {
      if (typeById.get(codeId) !== expectedType) {
        throw new BadRequestException(
          `Failure code ${codeId} is not a ${expectedType.toLowerCase()} code for this equipment class`,
        );
      }
    }
  }
}

/** Which kinds of change a PATCH contains; each kind is allowed in its own statuses. */
export function editKindsFor(dto: UpdateRcaDto): EditKind[] {
  const has = (fields: readonly (keyof UpdateRcaDto)[]): boolean =>
    fields.some((field) => dto[field] !== undefined);
  const kinds: EditKind[] = [];
  if (has(CONTENT_FIELDS)) kinds.push('content');
  if (has(VERIFICATION_PLAN_FIELDS)) kinds.push('verificationPlan');
  if (has(VERIFICATION_RESULT_FIELDS)) kinds.push('verificationResult');
  if (dto.managerSummary !== undefined) kinds.push('summary');
  return kinds;
}

export function toCapaActionDto(
  action: RcaDetailRow['actions'][number],
  now = new Date(),
): CapaActionDto {
  const isOpen = action.status === ActionStatus.OPEN || action.status === ActionStatus.IN_PROGRESS;
  return { ...action, overdue: isOpen && action.dueDate < now };
}

export function toRcaDetailDto(row: RcaDetailRow): RcaDetailDto {
  const { sequence, failureModeId, failureMechanismId, failureCauseId, ...rest } = row;
  const issues = checkReadiness({
    ...row,
    failureModeId,
    failureMechanismId,
    failureCauseId,
  });
  return {
    ...rest,
    number: formatRcaNumber(sequence),
    actions: row.actions.map((action) => toCapaActionDto(action)),
    readiness: { ready: issues.length === 0, issues },
  };
}
