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

/** Minimum depth of a 5 Whys chain before it can reach a process cause. */
export const MIN_WHY_STEPS = 3;

const isBlank = (value: string | null): boolean => !value || value.trim().length === 0;

/**
 * Checks that an RCA covers every step of the RCA process (ISO 9001 10.2 and
 * 8D) before it goes to review. Returns the list of missing items.
 */
export function checkReadiness(rca: ReadinessInput): string[] {
  const issues: string[] = [];

  if (isBlank(rca.problemStatement)) {
    issues.push('Write a problem statement (what, where, when, impact).');
  }

  switch (rca.method) {
    case RcaMethod.FIVE_WHYS: {
      const answered = rca.whySteps.filter((step) => !isBlank(step.answer)).length;
      if (answered < MIN_WHY_STEPS) {
        issues.push(`Answer at least ${MIN_WHY_STEPS} whys in the 5 Whys chain.`);
      }
      break;
    }
    case RcaMethod.FISHBONE:
      if (!rca.fishboneCauses.some((cause) => cause.isRootCause)) {
        issues.push('Mark at least one fishbone cause as the confirmed root cause.');
      }
      break;
    case RcaMethod.FAULT_TREE:
      if (!rca.faultTreeNodes.some((node) => node.parentId === null)) {
        issues.push('Add a top event to the fault tree.');
      }
      if (!rca.faultTreeNodes.some((node) => node.isRootCause)) {
        issues.push('Mark at least one fault tree event as a confirmed root cause.');
      }
      break;
  }

  if (isBlank(rca.rootCause)) {
    issues.push('State the confirmed root cause.');
  }
  if (!rca.rootCauseCategory) {
    issues.push('Choose a 6M category for the root cause.');
  }
  if (!rca.failureModeId || !rca.failureMechanismId || !rca.failureCauseId) {
    issues.push('Select failure mode, failure mechanism and failure cause codes.');
  }
  if (!rca.actions.some((action) => action.type === ActionType.CORRECTIVE)) {
    issues.push('Add at least one corrective action.');
  }
  if (!rca.actions.some((action) => action.type === ActionType.PREVENTIVE)) {
    issues.push('Add at least one preventive action for the root cause.');
  }
  if (isBlank(rca.verificationCriteria)) {
    issues.push('Define how the effectiveness of the actions will be verified.');
  }
  return issues;
}
