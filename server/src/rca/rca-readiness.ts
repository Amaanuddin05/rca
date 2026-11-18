import { ActionType, RcaMethod } from '../generated/prisma/enums';

export interface ReadinessInput {
  method: RcaMethod;
  problemStatement: string | null;
  rootCause: string | null;
  rootCauseCategory: string | null;
  failureModeId: string | null;
  failureMechanismId: string | null;
  failureCauseId: string | null;
  verificationCriteria: string | null;
  whySteps: { answer: string }[];
  fishboneCauses: { isRootCause: boolean }[];
  faultTreeNodes: { parentId: string | null; isRootCause: boolean }[];
  actions: { type: ActionType }[];
}

/** The RCA step (workspace tab) where a missing item is completed */
export enum RcaStep {
  PROBLEM = 'PROBLEM',
  ANALYSIS = 'ANALYSIS',
  ROOT_CAUSE = 'ROOT_CAUSE',
  ACTIONS = 'ACTIONS',
  VERIFICATION = 'VERIFICATION',
}

export interface ReadinessIssue {
  step: RcaStep;
  message: string;
}

/** Minimum depth of a 5 Whys chain before it can reach a process cause. */
export const MIN_WHY_STEPS = 3;

const isBlank = (value: string | null): boolean => !value || value.trim().length === 0;

/**
 * Checks that an RCA covers every step of the RCA process (ISO 9001 10.2 and
 * 8D) before it goes to review. Returns what is missing, in step order.
 * Only the chosen analysis method is checked.
 */
export function checkReadiness(rca: ReadinessInput): ReadinessIssue[] {
  const issues: ReadinessIssue[] = [];
  const missing = (step: RcaStep, message: string) => issues.push({ step, message });

  if (isBlank(rca.problemStatement)) {
    missing(RcaStep.PROBLEM, 'Write a problem statement (what, where, when, impact).');
  }

  switch (rca.method) {
    case RcaMethod.FIVE_WHYS: {
      const answered = rca.whySteps.filter((step) => !isBlank(step.answer)).length;
      if (answered < MIN_WHY_STEPS) {
        missing(RcaStep.ANALYSIS, `Answer at least ${MIN_WHY_STEPS} whys in the 5 Whys chain.`);
      }
      break;
    }
    case RcaMethod.FISHBONE:
      if (!rca.fishboneCauses.some((cause) => cause.isRootCause)) {
        missing(RcaStep.ANALYSIS, 'Mark at least one fishbone cause as the confirmed root cause.');
      }
      break;
    case RcaMethod.FAULT_TREE:
      if (!rca.faultTreeNodes.some((node) => node.parentId === null)) {
        missing(RcaStep.ANALYSIS, 'Add a top event to the fault tree.');
      }
      if (!rca.faultTreeNodes.some((node) => node.isRootCause)) {
        missing(RcaStep.ANALYSIS, 'Mark at least one fault tree event as a confirmed root cause.');
      }
      break;
  }

  if (isBlank(rca.rootCause)) {
    missing(RcaStep.ROOT_CAUSE, 'State the confirmed root cause.');
  }
  if (!rca.rootCauseCategory) {
    missing(RcaStep.ROOT_CAUSE, 'Choose a 6M category for the root cause.');
  }
  if (!rca.failureModeId || !rca.failureMechanismId || !rca.failureCauseId) {
    missing(RcaStep.ROOT_CAUSE, 'Select failure mode, failure mechanism and failure cause codes.');
  }
  if (!rca.actions.some((action) => action.type === ActionType.CORRECTIVE)) {
    missing(RcaStep.ACTIONS, 'Add at least one corrective action.');
  }
  if (!rca.actions.some((action) => action.type === ActionType.PREVENTIVE)) {
    missing(RcaStep.ACTIONS, 'Add at least one preventive action for the root cause.');
  }
  if (isBlank(rca.verificationCriteria)) {
    missing(RcaStep.VERIFICATION, 'Define how the effectiveness of the actions will be verified.');
  }
  return issues;
}
