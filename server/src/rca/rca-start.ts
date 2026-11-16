import { WorkOrderStatus } from '../generated/prisma/enums';

/**
 * Why an RCA cannot be started for a work order yet, or null when it can.
 * Work that has not started gives nothing to analyse. In-progress and on-hold
 * work orders are allowed so evidence can be saved before it is lost.
 */
export function rcaStartBlocker(workOrder: {
  number: string;
  status: WorkOrderStatus;
}): string | null {
  if (workOrder.status === WorkOrderStatus.OPEN) {
    return `Work order ${workOrder.number} has not been started yet, so there is nothing to analyse. Start an RCA once work is under way.`;
  }
  return null;
}
