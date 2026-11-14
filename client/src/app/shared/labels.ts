import {
  ActionStatus,
  ActionType,
  AiLevel,
  FaultTreeNodeType,
  FishboneCategory,
  QualityCriterion,
  QualityResult,
  RcaMethod,
  RcaStatus,
  WorkOrderPriority,
  WorkOrderStatus,
} from '../core/api';

/** PrimeNG tag severities */
export type Severity = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast';

export const RCA_STATUS: Record<RcaStatus, { label: string; severity: Severity }> = {
  DRAFT: { label: 'Draft', severity: 'secondary' },
  IN_REVIEW: { label: 'In review', severity: 'info' },
  APPROVED: { label: 'Approved', severity: 'success' },
  CLOSED: { label: 'Closed', severity: 'contrast' },
};

export const RCA_METHOD: Record<RcaMethod, string> = {
  FIVE_WHYS: '5 Whys',
  FISHBONE: 'Fishbone (6M)',
  FAULT_TREE: 'Fault tree',
};

export const WORK_ORDER_STATUS: Record<WorkOrderStatus, { label: string; severity: Severity }> = {
  OPEN: { label: 'Open', severity: 'info' },
  IN_PROGRESS: { label: 'In progress', severity: 'warn' },
  ON_HOLD: { label: 'On hold', severity: 'secondary' },
  COMPLETED: { label: 'Completed', severity: 'success' },
  CLOSED: { label: 'Closed', severity: 'contrast' },
};

export const PRIORITY: Record<WorkOrderPriority, { label: string; severity: Severity }> = {
  LOW: { label: 'Low', severity: 'secondary' },
  MEDIUM: { label: 'Medium', severity: 'info' },
  HIGH: { label: 'High', severity: 'warn' },
  CRITICAL: { label: 'Critical', severity: 'danger' },
};

export const FISHBONE_CATEGORY: Record<FishboneCategory, { label: string; hint: string }> = {
  MAN: { label: 'Man (people)', hint: 'Skills, training, staffing, instructions' },
  MACHINE: { label: 'Machine', hint: 'Equipment, tools, design of the asset' },
  METHOD: { label: 'Method', hint: 'Procedures, checklists, planning' },
  MATERIAL: { label: 'Material', hint: 'Parts, consumables, chemicals' },
  MEASUREMENT: { label: 'Measurement', hint: 'Inspections, sensors, alarms, data' },
  ENVIRONMENT: { label: 'Mother Nature', hint: 'Temperature, dust, water, surrounding works' },
};

export const FAULT_TREE_NODE_TYPE: Record<FaultTreeNodeType, string> = {
  TOP_EVENT: 'Top event',
  INTERMEDIATE: 'Intermediate event',
  BASIC: 'Basic event',
};

export const ACTION_TYPE: Record<ActionType, { label: string; severity: Severity }> = {
  CORRECTIVE: { label: 'Corrective', severity: 'warn' },
  PREVENTIVE: { label: 'Preventive', severity: 'success' },
};

export const ACTION_STATUS: Record<ActionStatus, { label: string; severity: Severity }> = {
  OPEN: { label: 'Open', severity: 'info' },
  IN_PROGRESS: { label: 'In progress', severity: 'warn' },
  DONE: { label: 'Done', severity: 'success' },
  CANCELLED: { label: 'Cancelled', severity: 'secondary' },
};

export const AI_LEVEL: Record<AiLevel, Severity> = {
  LOW: 'secondary',
  MEDIUM: 'info',
  HIGH: 'success',
};

export const QUALITY_RESULT: Record<QualityResult, { severity: Severity; icon: string }> = {
  PASS: { severity: 'success', icon: 'pi pi-check-circle' },
  WARN: { severity: 'warn', icon: 'pi pi-exclamation-triangle' },
  FAIL: { severity: 'danger', icon: 'pi pi-times-circle' },
};

export const QUALITY_CRITERION: Record<QualityCriterion, string> = {
  PROBLEM_DEFINED: 'Problem clearly defined',
  EVIDENCE_BACKED: 'Causes backed by evidence',
  CAUSAL_LOGIC: 'Analysis follows the method',
  PROCESS_NOT_PERSON: 'Root cause is a process, not a person',
  CODES_CONSISTENT: 'Failure codes match the evidence',
  PREVENTIVE_PER_ROOT_CAUSE: 'Preventive action for each root cause',
  ACTIONS_SMART: 'Actions specific, owned and dated',
  VERIFICATION_DEFINED: 'Effectiveness check defined',
};

/** Builds select options from a label map, keeping the enum order. */
export function optionsFrom<K extends string>(
  map: Record<K, string | { label: string }>,
): { label: string; value: K }[] {
  return (Object.keys(map) as K[]).map((value) => {
    const entry = map[value];
    return { value, label: typeof entry === 'string' ? entry : entry.label };
  });
}

/** Typed lookup for templates, where table row variables are untyped. */
export function lookup<K extends string, V>(map: Record<K, V>, key: K): V {
  return map[key];
}
