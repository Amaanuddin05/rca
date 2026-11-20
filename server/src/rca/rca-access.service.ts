import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { RcaStatus } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';

/** Which RCA statuses allow which kind of change. */
export const EDITABLE_STATUSES = {
  /** Problem, analysis, root cause and new actions */
  content: [RcaStatus.DRAFT],
  /** Progress on existing actions */
  actionProgress: [RcaStatus.DRAFT, RcaStatus.APPROVED],
  /** How effectiveness will be checked (criteria, verify-by): part of the draft that is reviewed */
  verificationPlan: [RcaStatus.DRAFT],
  /** What the check found (result, verified on): recorded only after approval */
  verificationResult: [RcaStatus.APPROVED],
  /** Plain-language summary for managers */
  summary: [RcaStatus.DRAFT, RcaStatus.IN_REVIEW, RcaStatus.APPROVED],
} as const satisfies Record<string, readonly RcaStatus[]>;

export type EditKind = keyof typeof EDITABLE_STATUSES;

@Injectable()
export class RcaAccessService {
  constructor(private readonly prisma: PrismaService) {}

  /** Loads the RCA status and throws 409 when the change is not allowed in that status. */
  async assertCanEdit(rcaId: string, kind: EditKind): Promise<{ id: string; status: RcaStatus }> {
    const rca = await this.prisma.rca.findUnique({
      where: { id: rcaId },
      select: { id: true, status: true },
    });
    if (!rca) {
      throw new NotFoundException(`RCA ${rcaId} not found`);
    }
    const allowed: readonly RcaStatus[] = EDITABLE_STATUSES[kind];
    if (!allowed.includes(rca.status)) {
      throw new ConflictException(
        `This RCA is ${rca.status.replace('_', ' ').toLowerCase()} and cannot be changed this way.`,
      );
    }
    return rca;
  }
}
