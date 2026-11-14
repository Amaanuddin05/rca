import { z } from 'zod';
import { AiFeature } from '../../generated/prisma/enums';
import { PromptDefinition } from './prompt-definition';

export const similarCasesPrompt: PromptDefinition = {
  feature: AiFeature.SIMILAR_CASES,
  version: 'similar-cases@1',
  modelTier: 'default',
  effort: 'low',
  maxTokens: 4000,
  instructions: `Task: compare the current RCA with earlier RCAs found by text search, listed in <candidates>.
Return only candidates that are genuinely related (same failure mechanism, same kind of asset, or the same process gap). For each:
- similarity: HIGH, MEDIUM or LOW.
- reason: what the two cases share, in one sentence.
- sharedRootCause: true if the earlier root cause is the same gap or closely related.
- lesson: what the earlier case teaches for this one, for example a preventive action that was applied too narrowly.
Order from most to least similar. Return an empty list if none are related.`,
};

export function buildSimilarCasesSchema(candidateIds: [string, ...string[]]) {
  return z.object({
    matches: z.array(
      z.object({
        rcaId: z.enum(candidateIds),
        similarity: z.enum(['HIGH', 'MEDIUM', 'LOW']),
        reason: z.string(),
        sharedRootCause: z.boolean(),
        lesson: z.string(),
      }),
    ),
  });
}
export type SimilarCasesOutput = z.infer<ReturnType<typeof buildSimilarCasesSchema>>;
