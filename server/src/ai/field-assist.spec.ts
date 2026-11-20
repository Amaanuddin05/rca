import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { RcaDetailDto } from '../rca/dto/rca.dto';
import { FieldAssistRequestDto } from './dto/ai.dto';
import { fieldAssistBlock, withProblemDraft } from './field-assist';

const saved = {
  problemWhat: 'AHU-03 stopped',
  impact: 'Level 2 hot',
  problemStatement: null,
  peopleAffected: null,
} as unknown as RcaDetailDto;

describe('withProblemDraft', () => {
  it('puts unsaved values on top of the saved RCA', () => {
    const merged = withProblemDraft(saved, {
      impact: 'About 120 staff without cooling for 3 hours',
    });
    expect(merged.impact).toBe('About 120 staff without cooling for 3 hours');
    expect(merged.problemWhat).toBe('AHU-03 stopped');
  });

  it('keeps saved values the draft leaves out and clears ones set to null', () => {
    const merged = withProblemDraft(saved, { problemWhat: null, peopleAffected: 120 });
    expect(merged.problemWhat).toBeNull();
    expect(merged.peopleAffected).toBe(120);
    expect(saved.problemWhat).toBe('AHU-03 stopped');
  });
});

describe('fieldAssistBlock', () => {
  it('names the field, its guidance and the current text', () => {
    const block = fieldAssistBlock('PROBLEM_STATEMENT', '  ');
    expect(block).toContain('<target_field name="Problem statement">');
    expect(block).toContain('Do not include the cause');
    expect(block).toContain('<current_text>(empty)</current_text>');
  });
});

describe('FieldAssistRequestDto', () => {
  const errors = (body: unknown) =>
    validateSync(plainToInstance(FieldAssistRequestDto, body), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

  it('accepts a known field with the Problem tab draft', () => {
    expect(
      errors({ field: 'IMPACT', draft: { problemWhat: 'AHU stopped', peopleAffected: 120 } }),
    ).toHaveLength(0);
  });

  it('rejects a field the assistant does not write', () => {
    expect(errors({ field: 'ROOT_CAUSE', draft: {} })).not.toHaveLength(0);
  });

  it('rejects draft values of the wrong type or fields outside the Problem tab', () => {
    expect(errors({ field: 'IMPACT', draft: { peopleAffected: 'many' } })).not.toHaveLength(0);
    expect(errors({ field: 'IMPACT', draft: { rootCause: 'x' } })).not.toHaveLength(0);
  });
});
