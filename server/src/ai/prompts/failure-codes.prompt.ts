import { z } from 'zod';
import { AiFeature, FishboneCategory } from '../../generated/prisma/enums';
import { PromptDefinition } from './prompt-definition';

export const failureCodesPrompt: PromptDefinition = {
  feature: AiFeature.FAILURE_CODES,
  version: 'failure-codes@2',
  modelTier: 'default',
  effort: 'low',
  maxTokens: 3000,
  instructions: `Task: classify the confirmed root cause of this RCA.
1. 6M category: choose the one category that best describes the root cause, using the root cause text and the analysis. If several fishbone causes are confirmed root causes in different categories, choose the category of the cause the corrective and preventive actions must mainly address, and name the other categories in the reason as contributing.
2. ISO 14224 style failure codes: pick exactly one failure mode, one failure mechanism and one failure cause from the codes allowed for this equipment class, listed in <allowed_codes>. Base the mode on what was observed, the mechanism on what physically happened and the cause on the confirmed root cause (a gap in maintenance planning or documentation is maintenance-related or documentation error, not expected wear and tear).
Give a one-sentence reason for each choice and an overall confidence of LOW, MEDIUM or HIGH.`,
};

const CATEGORIES = Object.values(FishboneCategory) as [FishboneCategory, ...FishboneCategory[]];

/** The enum lists come from the code list for the asset's class, so Claude cannot invent codes. */
export function buildFailureCodesSchema(codes: {
  modes: [string, ...string[]];
  mechanisms: [string, ...string[]];
  causes: [string, ...string[]];
}) {
  return z.object({
    rootCauseCategory: z.enum(CATEGORIES),
    rootCauseCategoryReason: z.string(),
    failureModeCode: z.enum(codes.modes),
    failureModeReason: z.string(),
    failureMechanismCode: z.enum(codes.mechanisms),
    failureMechanismReason: z.string(),
    failureCauseCode: z.enum(codes.causes),
    failureCauseReason: z.string(),
    confidence: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  });
}
export type FailureCodesOutput = z.infer<ReturnType<typeof buildFailureCodesSchema>>;
