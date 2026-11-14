import { z } from 'zod';
import { AiFeature } from '../../generated/prisma/enums';
import { PromptDefinition } from './prompt-definition';

export const problemStatementPrompt: PromptDefinition = {
  feature: AiFeature.PROBLEM_STATEMENT,
  version: 'problem-statement@1',
  modelTier: 'default',
  effort: 'low',
  maxTokens: 4000,
  instructions: `Task: draft the problem description of the RCA from the work order, the technician notes and the timeline.
- what: the symptom and the failure as observed, without guessing the cause.
- where: asset tag, building and area.
- occurredAt: when the failure started, as an ISO 8601 date-time with offset, taken from the input; null if unknown.
- impact: who and what was affected and for how long (people, downtime, safety, cost).
- peopleAffected and downtimeMinutes: numbers only if they are stated in the input, otherwise null.
- problemStatement: one or two sentences combining what, where, when and impact, for example "On 4 March at 10:15, AHU-03 stopped, leaving Level 2 (about 120 staff) without cooling for 3 hours." Do not include the cause or the repair.`,
};

export const problemStatementSchema = z.object({
  what: z.string(),
  where: z.string(),
  occurredAt: z.string().nullable(),
  impact: z.string(),
  peopleAffected: z.number().int().nullable(),
  downtimeMinutes: z.number().int().nullable(),
  problemStatement: z.string(),
});
export type ProblemStatementOutput = z.infer<typeof problemStatementSchema>;
