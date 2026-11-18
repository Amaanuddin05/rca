import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RcaStatus, ReviewDecision, UserRole } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { CloseRcaDto, CreateReviewDto, SubmitRcaDto } from './dto/rca-input.dto';
import { RcaDetailDto } from './dto/rca.dto';
import { RcaService } from './rca.service';

const REVIEWER_ROLES = [UserRole.REVIEWER, UserRole.MANAGER];

/**
 * Status flow: DRAFT -> IN_REVIEW -> APPROVED -> CLOSED.
 * A reviewer can send an RCA back from IN_REVIEW to DRAFT with comments.
 */
@Injectable()
export class RcaWorkflowService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly rcaService: RcaService,
  ) {}

  async submit(rcaId: string, dto: SubmitRcaDto): Promise<RcaDetailDto> {
    await this.users.requireActor(dto.actorId);
    const rca = await this.rcaService.get(rcaId);
    this.assertStatus(rca, RcaStatus.DRAFT, 'submitted');
    if (!rca.readiness.ready) {
      throw new BadRequestException({
        message: 'The RCA is not complete yet',
        issues: rca.readiness.issues.map((issue) => issue.message),
      });
    }
    await this.transition(rcaId, RcaStatus.DRAFT, {
      status: RcaStatus.IN_REVIEW,
      submittedAt: new Date(),
    });
    return this.rcaService.get(rcaId);
  }

  /** Records an independent review. The owner cannot approve their own RCA. */
  async review(rcaId: string, dto: CreateReviewDto): Promise<RcaDetailDto> {
    await this.users.requireActor(dto.reviewerId, REVIEWER_ROLES);
    const rca = await this.rcaService.get(rcaId);
    this.assertStatus(rca, RcaStatus.IN_REVIEW, 'reviewed');
    if (rca.owner.id === dto.reviewerId) {
      throw new ForbiddenException('The RCA owner cannot review their own RCA');
    }

    const approved = dto.decision === ReviewDecision.APPROVED;
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.rca.updateMany({
        where: { id: rcaId, status: RcaStatus.IN_REVIEW },
        data: approved
          ? { status: RcaStatus.APPROVED, approvedAt: new Date() }
          : { status: RcaStatus.DRAFT, submittedAt: null },
      });
      if (count === 0) {
        throw new ConflictException('The RCA status changed in the meantime');
      }
      await tx.rcaReview.create({
        data: {
          rcaId,
          reviewerId: dto.reviewerId,
          decision: dto.decision,
          comments: dto.comments ?? null,
        },
      });
    });
    return this.rcaService.get(rcaId);
  }

  /** Closes the RCA once the effectiveness of the actions has been verified. */
  async close(rcaId: string, dto: CloseRcaDto): Promise<RcaDetailDto> {
    await this.users.requireActor(dto.actorId, REVIEWER_ROLES);
    const rca = await this.rcaService.get(rcaId);
    this.assertStatus(rca, RcaStatus.APPROVED, 'closed');
    if (!rca.verifiedAt || !rca.verificationResult?.trim()) {
      throw new BadRequestException(
        'Record the verification date and result before closing the RCA',
      );
    }
    const open = rca.actions.filter(
      (action) => action.status === 'OPEN' || action.status === 'IN_PROGRESS',
    );
    if (open.length > 0) {
      throw new BadRequestException(`${open.length} action(s) are still open`);
    }
    await this.transition(rcaId, RcaStatus.APPROVED, {
      status: RcaStatus.CLOSED,
      closedAt: new Date(),
    });
    return this.rcaService.get(rcaId);
  }

  private assertStatus(rca: RcaDetailDto, expected: RcaStatus, verb: string): void {
    if (rca.status !== expected) {
      throw new ConflictException(
        `Only ${expected.replace('_', ' ').toLowerCase()} RCAs can be ${verb}`,
      );
    }
  }

  /** Conditional update so two users cannot move the same RCA at once. */
  private async transition(
    rcaId: string,
    from: RcaStatus,
    data: { status: RcaStatus; submittedAt?: Date; closedAt?: Date },
  ): Promise<void> {
    const { count } = await this.prisma.rca.updateMany({
      where: { id: rcaId, status: from },
      data,
    });
    if (count === 0) {
      throw new NotFoundException('RCA not found or its status changed in the meantime');
    }
  }
}
