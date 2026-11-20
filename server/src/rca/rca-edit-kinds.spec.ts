import { RcaStatus } from '../generated/prisma/enums';
import { EDITABLE_STATUSES } from './rca-access.service';
import { editKindsFor } from './rca.service';

describe('editKindsFor', () => {
  it('treats criteria and verify-by as the verification plan', () => {
    expect(
      editKindsFor({ verificationCriteria: 'No trips in 6 months', verifyBy: new Date() }),
    ).toEqual(['verificationPlan']);
  });

  it('treats result and verified-on as the verification result', () => {
    expect(editKindsFor({ verificationResult: 'No trips', verifiedAt: new Date() })).toEqual([
      'verificationResult',
    ]);
  });

  it('reports every kind a mixed change contains', () => {
    expect(
      editKindsFor({
        problemWhat: 'AHU stopped',
        verificationCriteria: 'x',
        verificationResult: 'y',
      }),
    ).toEqual(['content', 'verificationPlan', 'verificationResult']);
  });
});

describe('verification edit rules', () => {
  it('lets the plan change only while drafting', () => {
    expect(EDITABLE_STATUSES.verificationPlan).toEqual([RcaStatus.DRAFT]);
  });

  it('lets the result be recorded only after approval', () => {
    expect(EDITABLE_STATUSES.verificationResult).toEqual([RcaStatus.APPROVED]);
  });
});
