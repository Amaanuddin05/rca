import { ActionType, RcaMethod } from '../generated/prisma/enums';
import { checkReadiness, RcaStep, ReadinessInput } from './rca-readiness';

const messages = (input: ReadinessInput) => checkReadiness(input).map((issue) => issue.message);

const completeFiveWhys: ReadinessInput = {
  method: RcaMethod.FIVE_WHYS,
  problemStatement: 'On 4 March at 10:15 AHU-03 stopped.',
  rootCause: 'PM checklist templates are not reviewed against manufacturer manuals.',
  rootCauseCategory: 'METHOD',
  failureModeId: 'mode',
  failureMechanismId: 'mechanism',
  failureCauseId: 'cause',
  verificationCriteria: 'No belt-related trips in 6 months',
  whySteps: [{ answer: 'Belt snapped' }, { answer: 'Worn' }, { answer: 'Not inspected' }],
  fishboneCauses: [],
  faultTreeNodes: [],
  actions: [{ type: ActionType.CORRECTIVE }, { type: ActionType.PREVENTIVE }],
};

describe('checkReadiness', () => {
  it('accepts a complete 5 Whys RCA', () => {
    expect(checkReadiness(completeFiveWhys)).toEqual([]);
  });

  it('requires a preventive action, not only a repair', () => {
    const issues = checkReadiness({
      ...completeFiveWhys,
      actions: [{ type: ActionType.CORRECTIVE }],
    });
    expect(issues).toEqual([
      { step: RcaStep.ACTIONS, message: 'Add at least one preventive action for the root cause.' },
    ]);
  });

  it('requires a deep enough why chain', () => {
    const issues = messages({
      ...completeFiveWhys,
      whySteps: [{ answer: 'Belt snapped' }, { answer: '  ' }],
    });
    expect(issues).toContain('Answer at least 3 whys in the 5 Whys chain.');
  });

  it('requires a marked root cause for fishbone and fault tree', () => {
    expect(
      messages({ ...completeFiveWhys, method: RcaMethod.FISHBONE, fishboneCauses: [] }),
    ).toContain('Mark at least one fishbone cause as the confirmed root cause.');

    const faultTreeIssues = messages({
      ...completeFiveWhys,
      method: RcaMethod.FAULT_TREE,
      faultTreeNodes: [{ parentId: 'x', isRootCause: false }],
    });
    expect(faultTreeIssues).toContain('Add a top event to the fault tree.');
    expect(faultTreeIssues).toContain(
      'Mark at least one fault tree event as a confirmed root cause.',
    );
  });

  it('lists every missing item on an empty draft', () => {
    const issues = checkReadiness({
      ...completeFiveWhys,
      problemStatement: null,
      rootCause: null,
      rootCauseCategory: null,
      failureModeId: null,
      verificationCriteria: '',
      whySteps: [],
      actions: [],
    });
    expect(issues).toHaveLength(8);
    expect(issues.map((issue) => issue.step)).toEqual([
      RcaStep.PROBLEM,
      RcaStep.ANALYSIS,
      RcaStep.ROOT_CAUSE,
      RcaStep.ROOT_CAUSE,
      RcaStep.ROOT_CAUSE,
      RcaStep.ACTIONS,
      RcaStep.ACTIONS,
      RcaStep.VERIFICATION,
    ]);
  });

  it('checks only the chosen analysis method', () => {
    const issues = messages({ ...completeFiveWhys, fishboneCauses: [], faultTreeNodes: [] });
    expect(issues).toEqual([]);
  });
});
