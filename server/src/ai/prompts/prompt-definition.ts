import { AiFeature } from '../../generated/prisma/enums';

export type ModelTier = 'default' | 'reasoning';
export type Effort = 'low' | 'medium' | 'high';

/**
 * One versioned prompt. The instructions are sent as the second system block,
 * after the shared, cached RCA knowledge block.
 */
export interface PromptDefinition {
  feature: AiFeature;
  /** Bump when the instructions or schema change, e.g. problem-statement@2 */
  version: string;
  modelTier: ModelTier;
  effort: Effort;
  maxTokens: number;
  instructions: string;
}
