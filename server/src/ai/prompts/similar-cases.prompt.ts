import { z } from 'zod';
import { AiFeature } from '../../generated/prisma/enums';
import { PromptDefinition } from './prompt-definition';

export const similarCasesPrompt: PromptDefinition = {
  feature: AiFeature.SIMILAR_CASES,
  version: 'similar-cases@2',
  modelTier: 'default',
  effort: 'low',
  maxTokens: 4000,
  instructions: `Task: compare the current RCA with earlier RCAs.
<candidates> lists earlier RCAs found by a text search. You can also search with other words, and open an RCA with get_rca to compare its actions and whether they worked.
Return only RCAs that are genuinely related (same failure mechanism, same kind of asset, or the same process gap). For each:
- rcaNumber: the number of a candidate or of an RCA returned by a tool, for example RCA-0001.
- similarity: HIGH, MEDIUM or LOW.
- reason: what the two cases share, in one sentence.
- sharedRootCause: true if the earlier root cause is the same gap or closely related.
- lesson: what the earlier case teaches for this one, for example a preventive action that was applied too narrowly or did not work.
Order from most to least similar. Return an empty list if none are related.`,
};

export const similarCasesSchema = z.object({
  matches: z.array(
    z.object({
      rcaNumber: z.string(),
      similarity: z.enum(['HIGH', 'MEDIUM', 'LOW']),
      reason: z.string(),
      sharedRootCause: z.boolean(),
      lesson: z.string(),
    }),
  ),
});
export type SimilarCasesOutput = z.infer<typeof similarCasesSchema>;
