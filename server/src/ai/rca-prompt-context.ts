import { RcaDetailDto } from '../rca/dto/rca.dto';

export interface PromptContextOptions {
  /** IANA time zone of the site, so times match the technician notes */
  timeZone: string;
  analysis?: boolean;
  rootCause?: boolean;
  actions?: boolean;
}

/** Formats a date in the site's local time with its UTC offset, e.g. 2026-03-04 10:15 GMT+05:30. */
export function formatSiteTime(date: Date | string | null, timeZone: string): string {
  if (!date) {
    return 'unknown';
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'longOffset',
  }).formatToParts(new Date(date));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')} ${part('timeZoneName')}`;
}
const text = (value: string | null | undefined): string => value?.trim() || '(not filled in)';

/**
 * Renders the facts of one RCA as tagged text for the user message. This is
 * the volatile part of every prompt and is never cached.
 */
export function formatRcaContext(rca: RcaDetailDto, include: PromptContextOptions): string {
  const iso = (date: Date | string | null) => formatSiteTime(date, include.timeZone);
  const { workOrder } = rca;
  const { asset } = workOrder;
  const parts: string[] = [
    `<work_order>
Number: ${workOrder.number}
Title: ${workOrder.title}
Description: ${workOrder.description}
Asset: ${asset.tag} (${asset.name}), class ${asset.assetClass.name}, ${asset.manufacturer} ${asset.model}
Location: ${asset.location.site}, ${asset.location.building}, ${asset.location.area}
Reported: ${iso(workOrder.reportedAt)}; started: ${iso(workOrder.startedAt)}; completed: ${iso(workOrder.completedAt)}
Downtime minutes: ${workOrder.downtimeMinutes ?? 'unknown'}
Technician notes: ${text(workOrder.technicianNotes)}
</work_order>`,
    `<timeline>
${rca.timelineEvents.map((event) => `- ${iso(event.occurredAt)}: ${event.description}${event.source ? ` [source: ${event.source}]` : ''}${event.attachments.length > 0 ? ` [files: ${event.attachments.map((file) => file.fileName).join(', ')}]` : ''}`).join('\n') || '(empty)'}
</timeline>`,
    `<problem>
What: ${text(rca.problemWhat)}
Where: ${text(rca.problemWhere)}
When: ${iso(rca.occurredAt)}
Impact: ${text(rca.impact)}
People affected: ${rca.peopleAffected ?? 'unknown'}; downtime minutes: ${rca.downtimeMinutes ?? 'unknown'}
Problem statement: ${text(rca.problemStatement)}
</problem>`,
  ];

  if (include.analysis) {
    parts.push(`<analysis method="${rca.method}">
${formatAnalysis(rca)}
</analysis>`);
  }
  if (include.rootCause) {
    const code = (value: RcaDetailDto['failureMode']) =>
      value ? `${value.code} ${value.label}` : '(not selected)';
    parts.push(`<root_cause>
Root cause: ${text(rca.rootCause)}
6M category: ${rca.rootCauseCategory ?? '(not selected)'}
Failure mode: ${code(rca.failureMode)}; mechanism: ${code(rca.failureMechanism)}; cause: ${code(rca.failureCause)}
</root_cause>`);
  }
  if (include.actions) {
    const actions = rca.actions.map(
      (action) =>
        `- ${action.type}: ${action.description} | success: ${text(action.successCriterion)} | owner: ${action.owner.name} (${action.owner.jobTitle}) | due: ${iso(action.dueDate)} | status: ${action.status}`,
    );
    parts.push(`<actions>
${actions.join('\n') || '(none)'}
</actions>
<verification>
Criteria: ${text(rca.verificationCriteria)}; verify by: ${iso(rca.verifyBy)}
</verification>`);
  }
  return parts.join('\n\n');
}

function formatAnalysis(rca: RcaDetailDto): string {
  switch (rca.method) {
    case 'FIVE_WHYS':
      return (
        rca.whySteps
          .map(
            (step) =>
              `Why ${step.position}: ${step.question}\nAnswer: ${text(step.answer)}\nEvidence: ${text(step.evidence)}`,
          )
          .join('\n') || '(no whys yet)'
      );
    case 'FISHBONE':
      return (
        rca.fishboneCauses
          .map(
            (cause) =>
              `- [${cause.category}] ${cause.description} | evidence: ${text(cause.evidence)}${cause.isRootCause ? ' | CONFIRMED ROOT CAUSE' : ''}`,
          )
          .join('\n') || '(no causes yet)'
      );
    case 'FAULT_TREE':
      return formatFaultTree(rca) || '(empty fault tree)';
  }
}

export function formatFaultTree(rca: RcaDetailDto): string {
  const childrenOf = (parentId: string | null) =>
    rca.faultTreeNodes.filter((node) => node.parentId === parentId);
  const lines: string[] = [];
  const walk = (parentId: string | null, depth: number): void => {
    for (const node of childrenOf(parentId)) {
      const gate = node.gate ? ` gate=${node.gate}` : '';
      const root = node.isRootCause ? ' CONFIRMED ROOT CAUSE' : '';
      const evidence = node.evidence ? ` | evidence: ${node.evidence}` : '';
      lines.push(`${'  '.repeat(depth)}- [${node.type}${gate}] ${node.label}${evidence}${root}`);
      walk(node.id, depth + 1);
    }
  };
  walk(null, 0);
  return lines.join('\n');
}
