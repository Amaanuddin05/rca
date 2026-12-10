import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CatalogService } from '../catalog/catalog.service';
import { formatRcaNumber, parseRcaNumber } from '../common/rca-number';
import { FailureCodeType, FaultTreeNodeType } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { RcaDetailDto } from '../rca/dto/rca.dto';
import { RcaService } from '../rca/rca.service';
import { USER_REF_SELECT } from '../users/users.dto';
import { AiService } from './ai.service';
import {
  ActionsResponseDto,
  FailureCodesResponseDto,
  FaultTreeEventsResponseDto,
  FieldAssistRequestDto,
  FieldAssistResponseDto,
  FishboneCausesResponseDto,
  ManagerSummaryResponseDto,
  MethodRecommendationResponseDto,
  NextWhyResponseDto,
  ProblemStatementResponseDto,
  QualityCheckResponseDto,
  SimilarCasesResponseDto,
} from './dto/ai.dto';
import { FIELD_PROPERTY, fieldAssistBlock, withProblemDraft } from './field-assist';
import { fieldAssistPrompt, fieldAssistSchema } from './prompts/field-assist.prompt';
import { actionsPrompt, buildActionsSchema } from './prompts/actions.prompt';
import { buildFailureCodesSchema, failureCodesPrompt } from './prompts/failure-codes.prompt';
import {
  faultTreeEventsPrompt,
  faultTreeEventsSchema,
  fishboneCausesPrompt,
  fishboneCausesSchema,
  nextWhyPrompt,
  nextWhySchema,
} from './prompts/guided-analysis.prompt';
import { managerSummaryPrompt, managerSummarySchema } from './prompts/manager-summary.prompt';
import {
  methodRecommendationPrompt,
  methodRecommendationSchema,
} from './prompts/method-recommendation.prompt';
import { problemStatementPrompt, problemStatementSchema } from './prompts/problem-statement.prompt';
import { qualityCheckPrompt, qualityCheckSchema } from './prompts/quality-check.prompt';
import { similarCasesPrompt, similarCasesSchema } from './prompts/similar-cases.prompt';
import {
  PromptContextOptions,
  formatFaultTree,
  formatRcaContext,
  formatSiteTime,
} from './rca-prompt-context';
import { SimilarCasesService } from './similar-cases.service';
import { AiToolset } from './ai.service';
import { RcaHistoryToolsService } from './tools/rca-history-tools.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/** One method per assistant feature: gather context, call Claude, map the answer. */
@Injectable()
export class AiAssistService {
  constructor(
    private readonly ai: AiService,
    private readonly rcaService: RcaService,
    private readonly catalog: CatalogService,
    private readonly similarCaseFinder: SimilarCasesService,
    private readonly prisma: PrismaService,
    private readonly historyTools: RcaHistoryToolsService,
    config: ConfigService,
  ) {
    this.timeZone = config.getOrThrow<string>('SITE_TIME_ZONE');
  }

  private readonly timeZone: string;

  private context(include: Omit<PromptContextOptions, 'timeZone'> = {}): PromptContextOptions {
    return { ...include, timeZone: this.timeZone };
  }

  /** Read-only lookups into earlier work orders and RCAs, never returning this RCA */
  private historyToolset(rca: RcaDetailDto): AiToolset {
    return {
      tools: this.historyTools.tools,
      context: {
        rcaId: rca.id,
        workOrderId: rca.workOrder.id,
        assetClassId: rca.workOrder.asset.assetClass.id,
      },
    };
  }

  private fullContext(rca: RcaDetailDto): string {
    return formatRcaContext(rca, this.context({ analysis: true, rootCause: true, actions: true }));
  }

  async problemStatement(rcaId: string): Promise<ProblemStatementResponseDto> {
    const rca = await this.rcaService.get(rcaId);
    const { interactionId, output } = await this.ai.run({
      prompt: problemStatementPrompt,
      schema: problemStatementSchema,
      userMessage: formatRcaContext(rca, this.context()),
      rcaId,
    });
    return { interactionId, suggestion: output };
  }

  /** Writes one Problem tab box from the other boxes, including values not saved yet. */
  async fieldAssist(rcaId: string, dto: FieldAssistRequestDto): Promise<FieldAssistResponseDto> {
    const rca = withProblemDraft(await this.rcaService.get(rcaId), dto.draft);
    const { interactionId, output } = await this.ai.run({
      prompt: fieldAssistPrompt,
      schema: fieldAssistSchema,
      userMessage: `${formatRcaContext(rca, this.context())}\n\n${fieldAssistBlock(dto.field, rca[FIELD_PROPERTY[dto.field]])}`,
      rcaId,
    });
    return { interactionId, suggestion: { text: output.text.trim() } };
  }

  async methodRecommendation(rcaId: string): Promise<MethodRecommendationResponseDto> {
    const rca = await this.rcaService.get(rcaId);
    const recurrences = await this.prisma.workOrder.count({
      where: { assetId: rca.workOrder.asset.id, id: { not: rca.workOrder.id } },
    });
    const { interactionId, output } = await this.ai.run({
      prompt: methodRecommendationPrompt,
      schema: methodRecommendationSchema,
      userMessage: `${formatRcaContext(rca, this.context())}\n\n<history>\nOther work orders on this asset: ${recurrences}\n</history>`,
      rcaId,
    });
    return { interactionId, suggestion: output };
  }

  async nextWhy(rcaId: string): Promise<NextWhyResponseDto> {
    const rca = await this.rcaService.get(rcaId);
    const { interactionId, output, sources } = await this.ai.run({
      prompt: nextWhyPrompt,
      schema: nextWhySchema,
      userMessage: formatRcaContext(
        { ...rca, method: 'FIVE_WHYS' },
        this.context({ analysis: true }),
      ),
      rcaId,
      tools: this.historyToolset(rca),
    });
    return { interactionId, suggestion: output, sources };
  }

  async fishboneCauses(rcaId: string): Promise<FishboneCausesResponseDto> {
    const rca = await this.rcaService.get(rcaId);
    const { interactionId, output, sources } = await this.ai.run({
      prompt: fishboneCausesPrompt,
      schema: fishboneCausesSchema,
      userMessage: formatRcaContext(
        { ...rca, method: 'FISHBONE' },
        this.context({ analysis: true }),
      ),
      rcaId,
      tools: this.historyToolset(rca),
    });
    return { interactionId, suggestion: output.causes, sources };
  }

  async faultTreeEvents(rcaId: string, parentNodeId: string): Promise<FaultTreeEventsResponseDto> {
    const rca = await this.rcaService.get(rcaId);
    const target = rca.faultTreeNodes.find((node) => node.id === parentNodeId);
    if (!target) {
      throw new NotFoundException('Fault tree event not found in this RCA');
    }
    if (target.type === FaultTreeNodeType.BASIC) {
      throw new BadRequestException('Basic events are not developed further');
    }
    const { interactionId, output, sources } = await this.ai.run({
      prompt: faultTreeEventsPrompt,
      schema: faultTreeEventsSchema,
      userMessage: `${formatRcaContext(rca, this.context())}\n\n<fault_tree>\n${formatFaultTree(rca) || '(empty)'}\n</fault_tree>\n\n${describeTargetEvent(rca, target)}`,
      rcaId,
      tools: this.historyToolset(rca),
    });
    return { interactionId, suggestion: { parentNodeId, ...output }, sources };
  }

  async failureCodes(rcaId: string): Promise<FailureCodesResponseDto> {
    const rca = await this.rcaService.get(rcaId);
    const assetClass = rca.workOrder.asset.assetClass;
    const codes = await this.catalog.listFailureCodes(assetClass.id);
    const byType = (type: FailureCodeType) => codes.filter((code) => code.type === type);
    const schema = buildFailureCodesSchema({
      modes: nonEmpty(byType(FailureCodeType.MODE).map((code) => code.code)),
      mechanisms: nonEmpty(byType(FailureCodeType.MECHANISM).map((code) => code.code)),
      causes: nonEmpty(byType(FailureCodeType.CAUSE).map((code) => code.code)),
    });
    const allowed = codes.map((code) => `- ${code.type} ${code.code}: ${code.label}`).join('\n');

    const { interactionId, output } = await this.ai.run({
      prompt: failureCodesPrompt,
      schema,
      userMessage: `${formatRcaContext(rca, this.context({ analysis: true, rootCause: true }))}\n\n<allowed_codes class="${assetClass.code}">\n${allowed}\n</allowed_codes>`,
      rcaId,
    });
    const find = (type: FailureCodeType, code: string) => {
      const match = codes.find((candidate) => candidate.type === type && candidate.code === code);
      if (!match) {
        throw new BadRequestException(`Unknown ${type} code ${code}`);
      }
      return match;
    };
    return {
      interactionId,
      suggestion: {
        rootCauseCategory: {
          category: output.rootCauseCategory,
          reason: output.rootCauseCategoryReason,
        },
        failureMode: {
          code: find(FailureCodeType.MODE, output.failureModeCode),
          reason: output.failureModeReason,
        },
        failureMechanism: {
          code: find(FailureCodeType.MECHANISM, output.failureMechanismCode),
          reason: output.failureMechanismReason,
        },
        failureCause: {
          code: find(FailureCodeType.CAUSE, output.failureCauseCode),
          reason: output.failureCauseReason,
        },
        confidence: output.confidence,
      },
    };
  }

  async actions(rcaId: string): Promise<ActionsResponseDto> {
    const rca = await this.rcaService.get(rcaId);
    const [people, sameClassAssets] = await Promise.all([
      this.prisma.user.findMany({ select: USER_REF_SELECT, orderBy: { name: 'asc' } }),
      this.prisma.asset.count({ where: { assetClassId: rca.workOrder.asset.assetClass.id } }),
    ]);
    const today = new Date();
    const { interactionId, output, sources } = await this.ai.run({
      prompt: actionsPrompt,
      schema: buildActionsSchema(nonEmpty(people.map((person) => person.id))),
      userMessage: [
        this.fullContext(rca),
        `<site>\nAssets of class ${rca.workOrder.asset.assetClass.name} on site: ${sameClassAssets}\nToday: ${formatSiteTime(today, this.timeZone).slice(0, 10)}\n</site>`,
        `<people>\n${people.map((person) => `- ${person.id}: ${person.name}, ${person.jobTitle}`).join('\n')}\n</people>`,
      ].join('\n\n'),
      rcaId,
      tools: this.historyToolset(rca),
    });
    const peopleById = new Map(people.map((person) => [person.id, person]));
    return {
      interactionId,
      suggestion: output.actions.map(({ ownerUserId, dueInDays, ...action }) => ({
        ...action,
        owner: peopleById.get(ownerUserId)!,
        dueDate: suggestedDueDate(action.alreadyDone, dueInDays, today, rca.workOrder.completedAt),
      })),
      sources,
    };
  }

  async similarCases(rcaId: string): Promise<SimilarCasesResponseDto> {
    const rca = await this.rcaService.get(rcaId);
    const candidates = await this.similarCaseFinder.findCandidates(rca);
    if (candidates.length === 0) {
      return { interactionId: null, candidateCount: 0, suggestion: [], sources: [] };
    }
    const candidateText = candidates
      .map(
        (candidate) =>
          `<candidate number="${formatRcaNumber(candidate.sequence)}" asset="${candidate.assetTag}" class="${candidate.assetClass}" status="${candidate.status}">\nTitle: ${candidate.title}\nProblem: ${candidate.problemStatement ?? '(none)'}\nRoot cause: ${candidate.rootCause ?? '(not confirmed)'}\n</candidate>`,
      )
      .join('\n');
    const { interactionId, output, sources, consulted } = await this.ai.run({
      prompt: similarCasesPrompt,
      schema: similarCasesSchema,
      userMessage: `${formatRcaContext(rca, this.context({ rootCause: true }))}\n\n<candidates>\n${candidateText}\n</candidates>`,
      rcaId,
      tools: this.historyToolset(rca),
    });

    // A match must be a candidate or an RCA a tool returned; anything else is dropped.
    const shown = new Set(candidates.map((candidate) => candidate.sequence));
    for (const source of consulted) {
      const sequence = source.kind === 'RCA' ? parseRcaNumber(source.number) : null;
      if (sequence !== null) {
        shown.add(sequence);
      }
    }
    const matches = allowedMatches(output.matches, shown);
    const rows = await this.prisma.rca.findMany({
      where: { sequence: { in: [...matches.keys()] }, id: { not: rcaId } },
      select: {
        id: true,
        sequence: true,
        title: true,
        status: true,
        rootCause: true,
        workOrder: { select: { asset: { select: { tag: true } } } },
      },
    });
    const bySequence = new Map(rows.map((row) => [row.sequence, row]));
    return {
      interactionId,
      candidateCount: candidates.length,
      suggestion: [...matches].flatMap(([sequence, match]) => {
        const row = bySequence.get(sequence);
        if (!row) {
          return [];
        }
        return [
          {
            rcaId: row.id,
            number: formatRcaNumber(row.sequence),
            title: row.title,
            status: row.status,
            assetTag: row.workOrder.asset.tag,
            rootCause: row.rootCause,
            similarity: match.similarity,
            reason: match.reason,
            sharedRootCause: match.sharedRootCause,
            lesson: match.lesson,
          },
        ];
      }),
      sources,
    };
  }

  async qualityCheck(rcaId: string): Promise<QualityCheckResponseDto> {
    const rca = await this.rcaService.get(rcaId);
    const { interactionId, output } = await this.ai.run({
      prompt: qualityCheckPrompt,
      schema: qualityCheckSchema,
      userMessage: this.fullContext(rca),
      rcaId,
    });
    return {
      interactionId,
      suggestion: { ...output, model: this.ai.modelFor(qualityCheckPrompt) },
    };
  }

  async managerSummary(rcaId: string): Promise<ManagerSummaryResponseDto> {
    const rca = await this.rcaService.get(rcaId);
    const { interactionId, output } = await this.ai.run({
      prompt: managerSummaryPrompt,
      schema: managerSummarySchema,
      userMessage: this.fullContext(rca),
      rcaId,
    });
    return { interactionId, suggestion: output };
  }
}

/**
 * Due date for a suggested action. An action the technician already did is
 * dated when the work order was completed, not counted forward from today.
 */
export function suggestedDueDate(
  alreadyDone: boolean,
  dueInDays: number,
  today: Date,
  workOrderCompletedAt: Date | string | null,
): Date {
  if (alreadyDone) {
    return workOrderCompletedAt ? new Date(workOrderCompletedAt) : today;
  }
  return new Date(today.getTime() + Math.max(dueInDays, 0) * DAY_MS);
}

/** The event to develop, with its current gate and how many events are already below it. */
export function describeTargetEvent(
  rca: RcaDetailDto,
  target: RcaDetailDto['faultTreeNodes'][number],
): string {
  const children = rca.faultTreeNodes.filter((node) => node.parentId === target.id).length;
  const gate = children > 0 && target.gate ? ` existing_gate="${target.gate}"` : '';
  return `<target_event existing_children="${children}"${gate}>${target.label}</target_event>`;
}

/**
 * Keeps one match per RCA, in Claude's order, and only for RCAs Claude was
 * shown (a candidate or a tool result).
 */
export function allowedMatches<M extends { rcaNumber: string }>(
  matches: M[],
  shown: Set<number>,
): Map<number, M> {
  const kept = new Map<number, M>();
  for (const match of matches) {
    const sequence = parseRcaNumber(match.rcaNumber);
    if (sequence !== null && shown.has(sequence) && !kept.has(sequence)) {
      kept.set(sequence, match);
    }
  }
  return kept;
}

/** z.enum needs at least one value; an empty list is a data error. */
function nonEmpty(values: string[]): [string, ...string[]] {
  if (values.length === 0) {
    throw new BadRequestException('No options available for this AI request');
  }
  return values as [string, ...string[]];
}
