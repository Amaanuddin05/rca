import { z } from 'zod';
import { AiFeature } from '../../generated/prisma/enums';
import { PromptDefinition } from './prompt-definition';

/** Text boxes the assistant can write on its own, one at a time. */
export const ASSIST_FIELDS = ['PROBLEM_WHAT', 'IMPACT', 'PROBLEM_STATEMENT'] as const;
export type AssistField = (typeof ASSIST_FIELDS)[number];

/** What a good value looks like for each box. Adding a box means one entry here. */
export const FIELD_GUIDANCE: Record<AssistField, { label: string; guidance: string }> = {
  PROBLEM_WHAT: {
    label: 'What happened',
    guidance:
      'The symptom and the failure as observed: what stopped, failed or was reported, on which asset. One or two sentences. Do not guess the cause and do not describe the repair.',
  },
  IMPACT: {
    label: 'Impact',
    guidance:
      'Who and what was affected and for how long: people, areas, downtime, safety, cost or service. Use only numbers stated in the input. One or two sentences.',
  },
  PROBLEM_STATEMENT: {
    label: 'Problem statement',
    guidance:
      'One or two sentences combining what happened, where, when and the impact, for example "On 4 March at 10:15, AHU-03 stopped, leaving Level 2 (about 120 staff) without cooling for 3 hours." Do not include the cause or the repair.',
  },
};

export const fieldAssistPrompt: PromptDefinition = {
  feature: AiFeature.FIELD_ASSIST,
  version: 'field-assist@1',
  modelTier: 'default',
  effort: 'low',
  maxTokens: 2000,
  instructions: `Task: write the text for one field of the RCA, named in <target_field>, following its <guidance>.
- Use the other fields the user has already filled in (<problem>) together with the work order and timeline. They take priority over the work order where they differ, because the user has checked them.
- If <current_text> is not empty, improve that draft: keep its facts and meaning, fix gaps and wording, and do not add facts that are not in the input.
- Write only the value for this field, in plain sentences, without a label, quotes or markdown.`,
};

export const fieldAssistSchema = z.object({
  text: z.string(),
});
export type FieldAssistOutput = z.infer<typeof fieldAssistSchema>;
