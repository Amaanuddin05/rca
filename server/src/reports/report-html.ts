import {
  ActionStatus,
  ActionType,
  FaultTreeNodeType,
  FishboneCategory,
  RcaMethod,
  RcaStatus,
} from '../generated/prisma/enums';
import { QualityCheckSuggestionDto } from '../ai/dto/ai.dto';
import { RcaDetailDto } from '../rca/dto/rca.dto';

/** The latest AI quality check, printed as a marked appendix */
export interface ReportAiCheck {
  checkedAt: Date;
  suggestion: QualityCheckSuggestionDto;
}

const STATUS: Record<RcaStatus, string> = {
  DRAFT: 'Draft',
  IN_REVIEW: 'In review',
  APPROVED: 'Approved',
  CLOSED: 'Closed',
};
const METHOD: Record<RcaMethod, string> = {
  FIVE_WHYS: '5 Whys',
  FISHBONE: 'Fishbone (6M)',
  FAULT_TREE: 'Fault tree',
};
const CATEGORY: Record<FishboneCategory, string> = {
  MAN: 'Man (people)',
  MACHINE: 'Machine',
  METHOD: 'Method',
  MATERIAL: 'Material',
  MEASUREMENT: 'Measurement',
  ENVIRONMENT: 'Mother Nature',
};
const NODE_TYPE: Record<FaultTreeNodeType, string> = {
  TOP_EVENT: 'Top event',
  INTERMEDIATE: 'Intermediate',
  BASIC: 'Basic event',
};
const ACTION_TYPE: Record<ActionType, string> = {
  CORRECTIVE: 'Corrective',
  PREVENTIVE: 'Preventive',
};
const ACTION_STATUS: Record<ActionStatus, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In progress',
  DONE: 'Done',
  CANCELLED: 'Cancelled',
};
const CRITERION: Record<QualityCheckSuggestionDto['checks'][number]['criterion'], string> = {
  PROBLEM_DEFINED: 'Problem clearly defined',
  EVIDENCE_BACKED: 'Causes backed by evidence',
  CAUSAL_LOGIC: 'Analysis follows the method',
  PROCESS_NOT_PERSON: 'Root cause is a process, not a person',
  CODES_CONSISTENT: 'Failure codes match the evidence',
  PREVENTIVE_PER_ROOT_CAUSE: 'Preventive action for each root cause',
  ACTIONS_SMART: 'Actions specific, owned and dated',
  VERIFICATION_DEFINED: 'Effectiveness check defined',
};

/** Escapes text for HTML element content and attribute values. */
export function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Escaped value, or a dash when it is empty */
const text = (value: string | number | null | undefined, empty = '–'): string =>
  value === null || value === undefined || value === '' ? empty : escapeHtml(value);

function dateFormatter(
  timeZone: string,
  withTime: boolean,
): (value: Date | string | null) => string {
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {}),
  });
  return (value) => (value ? format.format(new Date(value)) : '–');
}

/**
 * The fault tree as nested boxes joined by connector lines. Each event shows its
 * type, and parent events show how their children combine (AND/OR gate).
 */
function faultTree(rca: RcaDetailDto): string {
  const branch = (parentId: string | null): string => {
    const children = rca.faultTreeNodes.filter((node) => node.parentId === parentId);
    if (!children.length) {
      return '';
    }
    return `<ul>${children
      .map((node) => {
        const gate = node.gate
          ? `<span class="chip gate">${node.gate} gate: ${node.gate === 'AND' ? 'all below together' : 'any one below'}</span>`
          : '';
        const root = node.isRootCause ? '<span class="chip ok">Root cause</span>' : '';
        const evidence = node.evidence
          ? `<div class="muted">Evidence: ${text(node.evidence)}</div>`
          : '';
        return `<li><div class="event ${node.type === FaultTreeNodeType.BASIC ? 'basic' : ''}"><div class="event-head"><span class="chip">${NODE_TYPE[node.type]}</span>${gate}${root}</div><div class="event-label">${text(node.label)}</div>${evidence}</div>${branch(node.id)}</li>`;
      })
      .join('')}</ul>`;
  };
  const tree = branch(null);
  return tree ? `<div class="tree">${tree}</div>` : '<p class="muted">No fault tree recorded.</p>';
}

function analysis(rca: RcaDetailDto): string {
  switch (rca.method) {
    case RcaMethod.FIVE_WHYS:
      return rca.whySteps.length
        ? `<ol class="whys">${rca.whySteps
            .map(
              (step) =>
                `<li><strong>${text(step.question)}</strong><div>${text(step.answer)}</div>${
                  step.evidence ? `<div class="muted">Evidence: ${text(step.evidence)}</div>` : ''
                }</li>`,
            )
            .join('')}</ol>`
        : '<p class="muted">No whys recorded.</p>';
    case RcaMethod.FISHBONE:
      return rca.fishboneCauses.length
        ? `<ul>${rca.fishboneCauses
            .map(
              (cause) =>
                `<li><strong>${CATEGORY[cause.category]}:</strong> ${text(cause.description)}${
                  cause.isRootCause ? ' <span class="chip ok">Root cause</span>' : ''
                }${cause.evidence ? `<div class="muted">Evidence: ${text(cause.evidence)}</div>` : ''}</li>`,
            )
            .join('')}</ul>`
        : '<p class="muted">No causes recorded.</p>';
    case RcaMethod.FAULT_TREE:
      return faultTree(rca);
  }
}

function aiAppendix(check: ReportAiCheck | null, dateTime: (value: Date) => string): string {
  if (!check) {
    return '';
  }
  const { suggestion } = check;
  const verdict = suggestion.verdict === 'READY_FOR_APPROVAL' ? 'Ready for approval' : 'Needs work';
  return `
<section class="appendix">
  <h2>Appendix: AI review</h2>
  <p class="note">Advice from the AI assistant, not a decision. Checked ${dateTime(check.checkedAt)} with ${text(suggestion.model)}. Score ${suggestion.score}/100, ${verdict}.</p>
  <table>
    <thead><tr><th class="w-result">Result</th><th>Criterion</th><th>Comment</th></tr></thead>
    <tbody>${suggestion.checks
      .map(
        (item) =>
          `<tr><td><span class="chip ${item.result.toLowerCase()}">${item.result}</span></td><td>${CRITERION[item.criterion]}</td><td>${text(item.comment)}</td></tr>`,
      )
      .join('')}</tbody>
  </table>
  ${
    suggestion.suggestions.length
      ? `<h3>What to fix</h3><ul>${suggestion.suggestions.map((item) => `<li>${text(item)}</li>`).join('')}</ul>`
      : ''
  }
</section>`;
}

/**
 * Standalone A4 report of one RCA for Gotenberg. It has its own small print
 * stylesheet because Gotenberg converts self-contained HTML; the Angular app
 * itself stays free of custom CSS.
 */
export function buildReportHtml(
  rca: RcaDetailDto,
  check: ReportAiCheck | null,
  generatedAt: Date,
  timeZone: string,
): string {
  const date = dateFormatter(timeZone, false);
  const dateTime = dateFormatter(timeZone, true);
  const { workOrder } = rca;
  const { asset } = workOrder;
  const approved = rca.status === RcaStatus.APPROVED || rca.status === RcaStatus.CLOSED;
  const codes = [
    rca.failureMode && `Mode ${rca.failureMode.code} ${rca.failureMode.label}`,
    rca.failureMechanism && `Mechanism ${rca.failureMechanism.code} ${rca.failureMechanism.label}`,
    rca.failureCause && `Cause ${rca.failureCause.code} ${rca.failureCause.label}`,
  ].filter((code): code is string => Boolean(code));

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(rca.number)} ${escapeHtml(rca.title)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font: 10pt/1.45 "Noto Sans", "DejaVu Sans", Arial, sans-serif; color: #1d2724; }
  header { border-bottom: 2px solid #1d2724; padding-bottom: 8pt; margin-bottom: 12pt; }
  .kicker { font-size: 8pt; letter-spacing: .08em; text-transform: uppercase; color: #0b7d58; margin: 0 0 2pt; }
  h1 { font-size: 17pt; line-height: 1.2; margin: 0 0 6pt; }
  h2 { font-size: 12.5pt; margin: 16pt 0 6pt; padding-bottom: 3pt; border-bottom: 1px solid #d5dfdb; break-after: avoid; }
  h3 { font-size: 10.5pt; margin: 10pt 0 4pt; break-after: avoid; }
  p { margin: 0 0 6pt; }
  .muted { color: #5b6a65; font-size: 9pt; }
  .lead { font-weight: 600; }
  dl { display: grid; grid-template-columns: 30mm 1fr; gap: 2pt 8pt; margin: 0 0 6pt; }
  dt { color: #5b6a65; }
  dd { margin: 0; }
  .meta { grid-template-columns: 24mm 1fr 24mm 1fr; }
  ul, ol { margin: 0 0 6pt; padding-left: 14pt; }
  li { margin-bottom: 4pt; break-inside: avoid; }
  .tree ul { list-style: none; margin: 0; padding-left: 7mm; }
  .tree > ul { padding-left: 0; }
  .tree li { position: relative; margin: 0; padding: 3pt 0 0 0; break-inside: auto; }
  .tree ul ul > li::before { content: ""; position: absolute; left: -4.5mm; top: 0; bottom: 0; border-left: 1px solid #9fb1ab; }
  .tree ul ul > li:last-child::before { bottom: auto; height: 12pt; }
  .tree ul ul > li::after { content: ""; position: absolute; left: -4.5mm; top: 12pt; width: 4mm; border-top: 1px solid #9fb1ab; }
  .event { border: 1px solid #c9d6d1; border-radius: 3pt; padding: 4pt 6pt; break-inside: avoid; }
  .event.basic { background: #f6f8f7; }
  .event-head { display: flex; flex-wrap: wrap; gap: 3pt; margin-bottom: 2pt; }
  .event-label { font-weight: 600; }
  .chip.gate { background: #fbefd5; color: #8a5a00; }
  table { width: 100%; border-collapse: collapse; margin: 0 0 6pt; }
  th, td { text-align: left; vertical-align: top; padding: 4pt 6pt 4pt 0; border-bottom: 1px solid #d5dfdb; }
  th { font-size: 8pt; text-transform: uppercase; letter-spacing: .05em; color: #5b6a65; }
  tr { break-inside: avoid; }
  .w-result { width: 18mm; }
  .chip { display: inline-block; padding: 0 5pt; border-radius: 3pt; font-size: 8pt; font-weight: 600; background: #eef2f1; }
  .chip.ok, .chip.pass { background: #dff3ea; color: #0b6b4c; }
  .chip.warn { background: #fbefd5; color: #8a5a00; }
  .chip.fail { background: #fbe1df; color: #a12a20; }
  section { break-inside: auto; }
  .appendix { margin-top: 18pt; }
  .nowrap { white-space: nowrap; }
  .note { background: #f2f5f4; border-left: 3px solid #0b7d58; padding: 5pt 8pt; }
  .summary { white-space: pre-line; }
</style>
</head>
<body>
<header>
  <p class="kicker">Root cause analysis report · ${text(rca.number)}</p>
  <h1>${text(rca.title)}</h1>
  <dl class="meta">
    <dt>Status</dt><dd>${STATUS[rca.status]}</dd>
    <dt>Method</dt><dd>${METHOD[rca.method]}</dd>
    <dt>Owner</dt><dd>${text(rca.owner.name)}</dd>
    <dt>Work order</dt><dd>${text(workOrder.number)}</dd>
    <dt>Asset</dt><dd>${text(asset.tag)} ${text(asset.name, '')}</dd>
    <dt>Location</dt><dd>${text(asset.location.building)}, ${text(asset.location.area)}</dd>
    <dt>Submitted</dt><dd>${date(rca.submittedAt)}</dd>
    <dt>Approved</dt><dd>${date(rca.approvedAt)}</dd>
  </dl>
  <p class="muted">Generated ${dateTime(generatedAt)}</p>
</header>

<section>
  <h2>1. Problem</h2>
  <p class="lead">${text(rca.problemStatement, 'No problem statement.')}</p>
  <dl>
    <dt>What</dt><dd>${text(rca.problemWhat)}</dd>
    <dt>Where</dt><dd>${text(rca.problemWhere)}</dd>
    <dt>When</dt><dd>${dateTime(rca.occurredAt)}</dd>
    <dt>Impact</dt><dd>${text(rca.impact)}</dd>
    <dt>People affected</dt><dd>${text(rca.peopleAffected)}</dd>
    <dt>Downtime</dt><dd>${rca.downtimeMinutes === null ? '–' : `${rca.downtimeMinutes} min`}</dd>
  </dl>
  ${
    rca.timelineEvents.length
      ? `<h3>Timeline</h3><table><thead><tr><th>When</th><th>Event</th><th>Source</th></tr></thead><tbody>${rca.timelineEvents
          .map(
            (event) =>
              `<tr><td class="nowrap">${dateTime(event.occurredAt)}</td><td>${text(event.description)}${
                event.attachments.length
                  ? `<div class="muted">Files: ${event.attachments.map((file) => text(file.fileName)).join(', ')}</div>`
                  : ''
              }</td><td>${text(event.source)}</td></tr>`,
          )
          .join('')}</tbody></table>`
      : ''
  }
</section>

<section>
  <h2>2. Analysis: ${METHOD[rca.method]}</h2>
  ${analysis(rca)}
</section>

<section>
  <h2>3. Root cause</h2>
  <p class="lead">${text(rca.rootCause, 'No root cause stated.')}</p>
  <dl>
    <dt>6M category</dt><dd>${rca.rootCauseCategory ? CATEGORY[rca.rootCauseCategory] : '–'}</dd>
    <dt>ISO 14224 codes</dt><dd>${codes.length ? codes.map((code) => text(code)).join('<br>') : '–'}</dd>
  </dl>
</section>

<section>
  <h2>4. Actions</h2>
  ${
    rca.actions.length
      ? `<table><thead><tr><th>Type</th><th>Action</th><th>Owner</th><th>Due</th><th>Status</th></tr></thead><tbody>${rca.actions
          .map(
            (action) =>
              `<tr><td>${ACTION_TYPE[action.type]}</td><td>${text(action.description)}${
                action.successCriterion
                  ? `<div class="muted">${text(action.successCriterion)}</div>`
                  : ''
              }</td><td>${text(action.owner.name)}</td><td class="nowrap">${date(action.dueDate)}</td><td>${ACTION_STATUS[action.status]}</td></tr>`,
          )
          .join('')}</tbody></table>`
      : '<p class="muted">No actions yet.</p>'
  }
</section>

<section>
  <h2>5. Verification</h2>
  <dl>
    <dt>Criteria</dt><dd>${text(rca.verificationCriteria)}</dd>
    <dt>Verify by</dt><dd>${date(rca.verifyBy)}</dd>
    <dt>Result</dt><dd>${text(rca.verificationResult, approved ? 'Not recorded yet.' : 'Recorded after approval.')}</dd>
    <dt>Verified on</dt><dd>${date(rca.verifiedAt)}</dd>
  </dl>
</section>

${
  rca.managerSummary
    ? `<section><h2>Summary for managers</h2><p class="summary">${text(rca.managerSummary)}</p></section>`
    : ''
}

${
  rca.reviews.length
    ? `<section><h2>Review history</h2><table><thead><tr><th>Date</th><th>Reviewer</th><th>Decision</th><th>Comments</th></tr></thead><tbody>${rca.reviews
        .map(
          (review) =>
            `<tr><td class="nowrap">${date(review.createdAt)}</td><td>${text(review.reviewer.name)}</td><td>${
              review.decision === 'APPROVED' ? 'Approved' : 'Changes requested'
            }</td><td>${text(review.comments)}</td></tr>`,
        )
        .join('')}</tbody></table></section>`
    : ''
}

${aiAppendix(check, dateTime)}
</body>
</html>`;
}

/** Page footer for Gotenberg: Chromium fills in the page numbers. */
export function buildFooterHtml(rcaNumber: string, title: string): string {
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
  body { margin: 0; width: 100%; font: 7.5pt "Noto Sans", "DejaVu Sans", Arial, sans-serif; color: #5b6a65; }
  .row { box-sizing: border-box; width: 100%; padding: 0 15mm; display: flex; justify-content: space-between; gap: 12pt; }
</style></head>
<body><div class="row"><span>${escapeHtml(rcaNumber)} · ${escapeHtml(title)}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div></body></html>`;
}
