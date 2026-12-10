import { z } from 'zod';
import { ActionType, AiFeature } from '../../generated/prisma/enums';
import { PromptDefinition } from './prompt-definition';

export const actionsPrompt: PromptDefinition = {
  feature: AiFeature.ACTIONS,
  version: 'actions@2',
  modelTier: 'default',
  effort: 'medium',
  maxTokens: 6000,
  instructions: `Task: suggest corrective and preventive actions (CAPA) for this RCA.
- Include the corrective action for the direct cause. If the technician notes show it is already done, still list it and set alreadyDone to true.
- Include at least one preventive action for every root cause, extending the fix to all similar assets, templates and procedures where the same gap can exist. Use the asset counts given in the input when they matter.
- Skip actions that already exist in the RCA.
- Check earlier RCAs on this asset and on its equipment class. Do not repeat an action whose verification shows it did not work; suggest a stronger one instead. If an earlier RCA fixed the same gap on one unit only, extend the fix to the rest.
- description: specific and measurable, starting with a verb.
- successCriterion: how we will know the action is done and effective.
- ownerUserId: pick the most suitable person from <people> by job title.
- dueInDays: a realistic number of days from today (quick fixes 1 to 14, checklist or procedure changes 14 to 30, site-wide inspections 30 to 60, reviews of all templates or contracts 60 to 120).
Suggest at most six actions.`,
};

export function buildActionsSchema(userIds: [string, ...string[]]) {
  return z.object({
    actions: z.array(
      z.object({
        type: z.enum(ActionType),
        description: z.string(),
        successCriterion: z.string(),
        ownerUserId: z.enum(userIds),
        dueInDays: z.number().int(),
        alreadyDone: z.boolean(),
      }),
    ),
  });
}
export type ActionsOutput = z.infer<ReturnType<typeof buildActionsSchema>>;
