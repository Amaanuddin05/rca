import { RcaDetailDto } from '../rca/dto/rca.dto';
import { ProblemDraftDto } from './dto/ai.dto';
import { AssistField, FIELD_GUIDANCE } from './prompts/field-assist.prompt';

/** RCA property behind each assisted box */
export const FIELD_PROPERTY = {
  PROBLEM_WHAT: 'problemWhat',
  IMPACT: 'impact',
  PROBLEM_STATEMENT: 'problemStatement',
} as const satisfies Record<AssistField, keyof ProblemDraftDto & keyof RcaDetailDto>;

/**
 * The saved RCA with the user's unsaved Problem tab values on top, so the
 * assistant works from what is on screen. A missing value keeps the saved one.
 */
export function withProblemDraft(rca: RcaDetailDto, draft: ProblemDraftDto): RcaDetailDto {
  const merged = { ...rca };
  for (const key of Object.keys(draft) as (keyof ProblemDraftDto)[]) {
    if (draft[key] !== undefined) {
      Object.assign(merged, { [key]: draft[key] });
    }
  }
  return merged;
}

/** The target box, its guidance and its current text, added after the RCA context */
export function fieldAssistBlock(field: AssistField, currentText: string | null): string {
  const { label, guidance } = FIELD_GUIDANCE[field];
  return `<target_field name="${label}">
<guidance>${guidance}</guidance>
<current_text>${currentText?.trim() || '(empty)'}</current_text>
</target_field>`;
}
