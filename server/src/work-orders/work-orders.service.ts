import { Injectable, NotFoundException } from '@nestjs/common';
import { ASSET_SUMMARY_SELECT } from '../assets/assets.service';
import { formatRcaNumber } from '../common/rca-number';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { USER_REF_SELECT } from '../users/users.dto';
import { WorkOrderDto, WorkOrderQueryDto } from './work-orders.dto';

const WORK_ORDER_SELECT = {
  id: true,
  number: true,
  title: true,
  description: true,
  priority: true,
  status: true,
  technicianNotes: true,
  reportedAt: true,
  startedAt: true,
  completedAt: true,
  downtimeMinutes: true,
  asset: { select: ASSET_SUMMARY_SELECT },
  technician: { select: USER_REF_SELECT },
  rca: { select: { id: true, sequence: true, status: true } },
} satisfies Prisma.WorkOrderSelect;

type WorkOrderRow = Prisma.WorkOrderGetPayload<{ select: typeof WORK_ORDER_SELECT }>;

@Injectable()
export class WorkOrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: WorkOrderQueryDto): Promise<WorkOrderDto[]> {
    const search = query.search?.trim();
    const where: Prisma.WorkOrderWhereInput = {
      status: query.status,
      priority: query.priority,
      ...(search && {
        OR: [
          { number: { contains: search, mode: 'insensitive' } },
          { title: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
          { asset: { tag: { contains: search, mode: 'insensitive' } } },
        ],
      }),
    };
    const rows = await this.prisma.workOrder.findMany({
      where,
      select: WORK_ORDER_SELECT,
      orderBy: { reportedAt: 'desc' },
    });
    return rows.map(toWorkOrderDto);
  }

  async get(id: string): Promise<WorkOrderDto> {
    const row = await this.prisma.workOrder.findUnique({
      where: { id },
      select: WORK_ORDER_SELECT,
    });
    if (!row) {
      throw new NotFoundException(`Work order ${id} not found`);
    }
    return toWorkOrderDto(row);
  }
}

function toWorkOrderDto({ rca, ...row }: WorkOrderRow): WorkOrderDto {
  return {
    ...row,
    rca: rca ? { id: rca.id, number: formatRcaNumber(rca.sequence), status: rca.status } : null,
  };
}
