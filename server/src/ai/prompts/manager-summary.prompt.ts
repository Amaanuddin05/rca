import { z } from 'zod';
import { AiFeature } from '../../generated/prisma/enums';
import { PromptDefinition } from './prompt-definition';

export const managerSummaryPrompt: PromptDefinition = {
  feature: AiFeature.MANAGER_SUMMARY,
  version: 'manager-summary@1',
  modelTier: 'default',
  effort: 'low',
  maxTokens: 3000,
  instructions: `Task: write a short plain-language summary of this RCA for managers who are not maintenance specialists.
- headline: one line, at most 15 words.
- summary: 80 to 130 words covering what happened and its impact, the root cause, what has been fixed, what will prevent it recurring (with owners and dates) and how success will be checked. Avoid jargon and failure codes.`,
};

export const managerSummarySchema = z.object({
  headline: z.string(),
  summary: z.string(),
});
export type ManagerSummaryOutput = z.infer<typeof managerSummarySchema>;
