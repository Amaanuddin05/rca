import { z } from 'zod';
import { AiFeature } from '../../generated/prisma/enums';
import { PromptDefinition } from './prompt-definition';

/** Fixed quality criteria. The UI shows one row per criterion. */
export const QUALITY_CRITERIA = [
  'PROBLEM_DEFINED',
  'EVIDENCE_BACKED',
  'CAUSAL_LOGIC',
  'PROCESS_NOT_PERSON',
  'CODES_CONSISTENT',
  'PREVENTIVE_PER_ROOT_CAUSE',
  'ACTIONS_SMART',
  'VERIFICATION_DEFINED',
] as const;

export const qualityCheckPrompt: PromptDefinition = {
  feature: AiFeature.QUALITY_CHECK,
  version: 'quality-check@1',
  modelTier: 'reasoning',
  effort: 'high',
  maxTokens: 12000,
  instructions: `Task: review the complete RCA as an independent quality reviewer, against the RCA process, ISO 9001 clause 10.2 and the rules of the chosen method. Assess each criterion exactly once:
- PROBLEM_DEFINED: the problem statement covers what, where, when and impact, and does not contain the cause.
- EVIDENCE_BACKED: every cause in the analysis is supported by evidence, not opinion.
- CAUSAL_LOGIC: the analysis follows the method's rules (each why follows from the previous answer; fishbone causes are in the right 6M category; fault tree gates are logically correct) and it leads to the stated root cause.
- PROCESS_NOT_PERSON: the root cause is a process, design or organisational gap, not a person to blame and not just the direct physical cause.
- CODES_CONSISTENT: failure mode, mechanism and cause codes match the evidence and the root cause.
- PREVENTIVE_PER_ROOT_CAUSE: each root cause has at least one preventive action that removes it, including on similar assets.
- ACTIONS_SMART: actions are specific, measurable, owned and have realistic due dates.
- VERIFICATION_DEFINED: there is a measurable effectiveness check with a time frame.
result is PASS, WARN (acceptable but could be better) or FAIL. comment explains the finding in one or two sentences and quotes the weak text when relevant.
Then give an overall score from 0 to 100, a verdict (READY_FOR_APPROVAL or NEEDS_WORK; NEEDS_WORK if any criterion FAILs) and up to five concrete improvement suggestions.`,
};

export const qualityCheckSchema = z.object({
  checks: z.array(
    z.object({
      criterion: z.enum(QUALITY_CRITERIA),
      result: z.enum(['PASS', 'WARN', 'FAIL']),
      comment: z.string(),
    }),
  ),
  score: z.number().int(),
  verdict: z.enum(['READY_FOR_APPROVAL', 'NEEDS_WORK']),
  suggestions: z.array(z.string()),
});
export type QualityCheckOutput = z.infer<typeof qualityCheckSchema>;
