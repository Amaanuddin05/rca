import { Component, computed, input } from '@angular/core';
import { Tooltip } from 'primeng/tooltip';

/** What each RCA form field asks for, shown behind the "?" next to its label */
export const FIELD_HELP = {
  problemWhat:
    'The symptom as observed: what stopped, failed or went wrong. Describe it; do not explain the cause yet.',
  impact: 'Who and what was affected and how badly: people, comfort, safety, cost, other systems.',
  where: 'Asset tag, building and area where the failure happened.',
  when: 'When the failure started, not when it was reported. Alarm logs often show the real start.',
  people: 'Roughly how many people were affected. Leave empty if unknown.',
  downtime: 'How long the asset or service was out of action, in minutes.',
  problemStatement:
    'One or two sentences combining what, where, when and impact. No cause and no repair.',
  eventTime: 'When this event happened.',
  eventDescription: 'One fact, such as an alarm, a finding on site or an action taken.',
  eventSource: 'How you know it: BMS alarm log, technician notes, photo, interview…',
  whyQuestion:
    'Ask why the previous answer happened. The first question is about the problem itself.',
  whyAnswer:
    'The cause found for this why. It becomes the next question. Stop at a gap you can fix, never at a person.',
  aiWhyAnswer:
    "The assistant's guess at the answer. Treat it as a hypothesis until evidence confirms it.",
  evidence: 'What proves this: a record, photo, reading or document.',
  evidenceToCheck:
    "What to check on site to confirm the assistant's hypothesis before you accept it.",
  fishboneCause:
    'A possible cause in this 6M category. Mark it as root cause only once evidence confirms it.',
  faultEvent: "An event that leads to the one above it, for example 'Battery voltage low'.",
  rootCause:
    'The process, design or organisational gap that allowed the failure. Fixing it should stop the failure coming back.',
  category:
    'The 6M group of the root cause: Man, Machine, Method, Material, Measurement or Mother Nature. Pick the main one.',
  failureMode:
    'ISO 14224: how the failure showed itself, for example breakdown or abnormal reading.',
  failureMechanism:
    'ISO 14224: what physically happened to the part, for example wear or looseness.',
  failureCause:
    'ISO 14224: why the failure was allowed to happen, for example a maintenance or documentation gap.',
  actionDescription: 'What will be done, specific enough that someone else could do it.',
  successCriterion:
    'How you will know this action worked, for example belt tension in range at the next 3 inspections.',
  actionOwner: 'The one person responsible for getting it done.',
  dueDate: 'When the action must be done. For work already done, the date it was done.',
  actionStatus: 'Open, in progress, done or cancelled.',
  verificationCriteria:
    'What must be true later to prove the actions worked, for example no belt trips on any AHU for 6 months.',
  verifyBy:
    'When to check. Leave enough time for the failure to have come back if the fix did not work.',
  verificationResult: 'What you found when you checked. Needed before the RCA can be closed.',
  verifiedAt: 'The date you did the check.',
  headline: 'One line a manager can read on its own.',
  summary: 'Short summary for managers: problem, root cause, actions and how they will be checked.',
  reviewComments: 'What the owner should change, or why you approve. Required when sending back.',
} as const;

export type FieldHelpTopic = keyof typeof FIELD_HELP;

/** "?" icon placed inside a form label; shows what the field needs on hover or keyboard focus. */
@Component({
  selector: 'app-field-help',
  imports: [Tooltip],
  template: `<i
    class="pi pi-question-circle ml-1 cursor-help align-middle text-xs text-muted-color"
    [pTooltip]="text()"
    tooltipPosition="top"
    tooltipEvent="both"
    tabindex="0"
    role="img"
    [attr.aria-label]="'Help: ' + text()"
  ></i>`,
})
export class FieldHelp {
  readonly topic = input.required<FieldHelpTopic>();
  protected readonly text = computed(() => FIELD_HELP[this.topic()]);
}
