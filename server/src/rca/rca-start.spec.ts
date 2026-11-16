import { WorkOrderStatus } from '../generated/prisma/enums';
import { rcaStartBlocker } from './rca-start';

describe('rcaStartBlocker', () => {
  it('blocks an RCA on a work order that has not started', () => {
    expect(rcaStartBlocker({ number: 'WO-1078', status: WorkOrderStatus.OPEN })).toContain(
      'WO-1078 has not been started',
    );
  });

  it.each([
    WorkOrderStatus.IN_PROGRESS,
    WorkOrderStatus.ON_HOLD,
    WorkOrderStatus.COMPLETED,
    WorkOrderStatus.CLOSED,
  ])('allows an RCA on a %s work order', (status) => {
    expect(rcaStartBlocker({ number: 'WO-1042', status })).toBeNull();
  });
});
