import { z } from 'zod';
import {
  AiFeature,
  FaultTreeGate,
  FaultTreeNodeType,
  FishboneCategory,
} from '../../generated/prisma/enums';
import { PromptDefinition } from './prompt-definition';

export const nextWhyPrompt: PromptDefinition = {
  feature: AiFeature.NEXT_WHY,
  version: 'next-why@2',
  modelTier: 'default',
  effort: 'medium',
  maxTokens: 4000,
  instructions: `Task: propose the next step of the 5 Whys chain.
- question: the next "Why ...?" question, built from the last answer in the chain (or from the problem statement when the chain is empty).
- answerHypothesis: the most likely answer based on the evidence in the input. It is a hypothesis the user must confirm.
- evidenceToCheck: what record, reading, photo or inspection would confirm or reject the hypothesis.
- reachesRootCause: true only if the hypothesis is a fixable process, design or organisational gap and asking "why?" again would leave the organisation's control or would blame a person.
- reasoning: one or two sentences explaining the link to the previous answer.
- If this asset or a similar asset failed the same way before, use that history as evidence and mention it in reasoning.`,
};

export const nextWhySchema = z.object({
  question: z.string(),
  answerHypothesis: z.string(),
  evidenceToCheck: z.string(),
  reachesRootCause: z.boolean(),
  reasoning: z.string(),
});
export type NextWhyOutput = z.infer<typeof nextWhySchema>;

export const fishboneCausesPrompt: PromptDefinition = {
  feature: AiFeature.FISHBONE_CAUSES,
  version: 'fishbone-causes@2',
  modelTier: 'default',
  effort: 'medium',
  maxTokens: 6000,
  instructions: `Task: suggest possible causes for the fishbone diagram, grouped by the 6M categories.
- Give at most two causes per category and only categories that are plausible for this case. Skip causes that are already in the diagram.
- description: a specific possible cause for this asset and event, not a generic phrase.
- evidenceToCheck: how to confirm or reject it.
- likelihood: LOW, MEDIUM or HIGH, based on the evidence given. A cause confirmed in an earlier failure of this asset or a similar asset is more likely; mention it in evidenceToCheck.
Causes in the MAN category must describe a system condition (training, staffing, instructions), never blame an individual.`,
};

export const fishboneCausesSchema = z.object({
  causes: z.array(
    z.object({
      category: z.enum(FishboneCategory),
      description: z.string(),
      evidenceToCheck: z.string(),
      likelihood: z.enum(['LOW', 'MEDIUM', 'HIGH']),
    }),
  ),
});
export type FishboneCausesOutput = z.infer<typeof fishboneCausesSchema>;

export const faultTreeEventsPrompt: PromptDefinition = {
  feature: AiFeature.FAULT_TREE_EVENTS,
  version: 'fault-tree-events@3',
  modelTier: 'default',
  effort: 'medium',
  maxTokens: 5000,
  instructions: `Task: develop one event of the fault tree. The event to develop is given in <target_event>.
- Propose the lower-level events that can cause the target event, between two and four of them, and skip events that already exist under it.
- gate: AND if all events below the target must occur together to cause it, OR if any one is enough.
- If <target_event> already has child events, the new events join them under the existing gate: return that same gate and propose only events that fit it. If you think the existing gate is wrong, say so in gateReason instead of changing it.
- gateReason: one sentence explaining the gate.
- Prefer events that the history of this asset or similar assets shows can happen.
- For each event: type INTERMEDIATE if it should be developed further, BASIC if it is a root-level event (a component failure, human action or process gap that is not broken down further); evidenceToCheck says how to confirm it.`,
};

export const faultTreeEventsSchema = z.object({
  gate: z.enum(FaultTreeGate),
  gateReason: z.string(),
  events: z.array(
    z.object({
      label: z.string(),
      type: z.enum([FaultTreeNodeType.INTERMEDIATE, FaultTreeNodeType.BASIC]),
      evidenceToCheck: z.string(),
    }),
  ),
});
export type FaultTreeEventsOutput = z.infer<typeof faultTreeEventsSchema>;
