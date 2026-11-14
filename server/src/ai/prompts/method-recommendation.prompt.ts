import { z } from 'zod';
import { AiFeature, RcaMethod } from '../../generated/prisma/enums';
import { PromptDefinition } from './prompt-definition';

export const methodRecommendationPrompt: PromptDefinition = {
  feature: AiFeature.METHOD_RECOMMENDATION,
  version: 'method-recommendation@1',
  modelTier: 'default',
  effort: 'low',
  maxTokens: 3000,
  instructions: `Task: recommend which analysis method fits this case: FIVE_WHYS, FISHBONE or FAULT_TREE.
Judge by severity (priority, safety, people affected, downtime), complexity (one failure chain or several contributing factors), redundancy or standby systems involved, and whether the failure is recurring.
- reason: two or three sentences that refer to facts of this case.
- complexity: LOW, MEDIUM or HIGH.
- escalationNote: if the case is severe, recurring across assets or needs a cross-functional team, say in one sentence that an 8D team approach is advisable; otherwise null.`,
};

export const methodRecommendationSchema = z.object({
  method: z.enum([RcaMethod.FIVE_WHYS, RcaMethod.FISHBONE, RcaMethod.FAULT_TREE]),
  complexity: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  reason: z.string(),
  escalationNote: z.string().nullable(),
});
export type MethodRecommendationOutput = z.infer<typeof methodRecommendationSchema>;
