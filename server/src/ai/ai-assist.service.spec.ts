import { allowedMatches, describeTargetEvent, suggestedDueDate } from './ai-assist.service';
import { RcaDetailDto } from '../rca/dto/rca.dto';

describe('suggestedDueDate', () => {
  const today = new Date('2026-11-20T10:00:00Z');

  it('dates an action the technician already did at the work order completion', () => {
    expect(suggestedDueDate(true, 7, today, '2026-03-04T07:45:00Z')).toEqual(
      new Date('2026-03-04T07:45:00Z'),
    );
  });

  it('counts open actions forward from today, never into the past', () => {
    expect(suggestedDueDate(false, 14, today, '2026-03-04T07:45:00Z')).toEqual(
      new Date('2026-12-04T10:00:00Z'),
    );
    expect(suggestedDueDate(false, -3, today, null)).toEqual(today);
  });
});

describe('describeTargetEvent', () => {
  const node = (id: string, parentId: string | null, gate: 'AND' | 'OR' | null) =>
    ({
      id,
      parentId,
      gate,
      type: 'INTERMEDIATE',
      label: id,
      evidence: null,
      isRootCause: false,
    }) as RcaDetailDto['faultTreeNodes'][number];

  it('tells Claude the existing gate when the event already has children', () => {
    const target = node('battery', 'top', 'AND');
    const rca = {
      faultTreeNodes: [target, node('charger', 'battery', null), node('alarm', 'battery', null)],
    } as RcaDetailDto;
    expect(describeTargetEvent(rca, target)).toBe(
      '<target_event existing_children="2" existing_gate="AND">battery</target_event>',
    );
  });

  it('leaves the gate open for an event without children', () => {
    const target = node('battery', 'top', 'OR');
    expect(describeTargetEvent({ faultTreeNodes: [target] } as RcaDetailDto, target)).toBe(
      '<target_event existing_children="0">battery</target_event>',
    );
  });
});

describe('allowedMatches', () => {
  const match = (rcaNumber: string, reason = 'r') => ({ rcaNumber, reason });

  it('keeps the first match per RCA that Claude was shown, in order', () => {
    const kept = allowedMatches(
      [
        match('RCA-0003'),
        match('rca-0001', 'first'),
        match('RCA-0001', 'again'),
        match('RCA-0099'),
        match('x'),
      ],
      new Set([1, 3]),
    );
    expect([...kept]).toEqual([
      [3, match('RCA-0003')],
      [1, match('rca-0001', 'first')],
    ]);
  });
});
