import { Component, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { AiAssistantService, AssistField, ProblemStatementSuggestionDto } from '../../../core/api';
import { AiStatusStore } from '../../../core/ai-status.store';
import { AiButton } from '../../../shared/ai-button';
import { AiFillButton } from '../../../shared/ai-fill-button';
import { AiDraft, createAiDraft, isEdited, toDate } from '../../../shared/ai-draft';
import { AiSuggestionCard } from '../../../shared/ai-suggestion-card';
import { RcaWorkspaceStore } from './rca-workspace.store';
import { FieldHelp } from '../../../shared/field-help';

interface ProblemForm {
  problemWhat: string;
  problemWhere: string;
  occurredAt: Date | null;
  impact: string;
  peopleAffected: number | null;
  downtimeMinutes: number | null;
  problemStatement: string;
}

/** Form property behind each box the AI can write */
const FIELD_KEY = {
  [AssistField.ProblemWhat]: 'problemWhat',
  [AssistField.Impact]: 'impact',
  [AssistField.ProblemStatement]: 'problemStatement',
} as const satisfies Record<AssistField, keyof ProblemForm>;

function toProblemPatch(form: ProblemForm) {
  return {
    problemWhat: form.problemWhat || null,
    problemWhere: form.problemWhere || null,
    occurredAt: form.occurredAt?.toISOString() ?? null,
    impact: form.impact || null,
    peopleAffected: form.peopleAffected,
    downtimeMinutes: form.downtimeMinutes,
    problemStatement: form.problemStatement || null,
  };
}

/** Step 1: describe the problem (what, where, when, how big, impact). */
@Component({
  selector: 'app-problem-section',
  imports: [
    FieldHelp,
    FormsModule,
    Button,
    InputText,
    Textarea,
    DatePicker,
    InputNumber,
    AiButton,
    AiFillButton,
    AiSuggestionCard,
  ],
  templateUrl: './problem-section.html',
})
export class ProblemSection {
  protected readonly store = inject(RcaWorkspaceStore);
  private readonly aiApi = inject(AiAssistantService);
  private readonly aiStatus = inject(AiStatusStore);

  protected readonly form = linkedSignal<ProblemForm>(() => {
    const rca = this.store.rca();
    return {
      problemWhat: rca?.problemWhat ?? '',
      problemWhere: rca?.problemWhere ?? '',
      occurredAt: toDate(rca?.occurredAt),
      impact: rca?.impact ?? '',
      peopleAffected: rca?.peopleAffected ?? null,
      downtimeMinutes: rca?.downtimeMinutes ?? null,
      problemStatement: rca?.problemStatement ?? '',
    };
  });
  protected readonly asking = signal(false);
  protected readonly suggestion = signal<AiDraft<ProblemStatementSuggestionDto> | null>(null);
  protected readonly suggestedOccurredAt = signal<Date | null>(null);

  protected readonly fields = AssistField;
  /** Box the AI is writing right now, if any */
  protected readonly filling = signal<AssistField | null>(null);
  /** AI text put into each box since the last save, to log whether the user kept it */
  private readonly aiFills = new Map<AssistField, { interactionId: string; text: string }>();

  protected save(): void {
    this.store.update(toProblemPatch(this.form())).subscribe(() => this.recordFieldDecisions());
  }

  /**
   * Writes one box with AI from the other boxes as they are on screen, saved or
   * not. Only that box changes, and nothing is saved until the user saves.
   */
  protected fillField(field: AssistField): void {
    this.filling.set(field);
    this.aiApi
      .suggestFieldText({
        id: this.store.requireId(),
        fieldAssistRequestDto: { field, draft: toProblemPatch(this.form()) },
      })
      .subscribe({
        next: ({ interactionId, suggestion }) => {
          const replaced = this.aiFills.get(field);
          if (replaced) {
            this.aiStatus.recordDecision(replaced.interactionId, false);
          }
          this.aiFills.set(field, { interactionId, text: suggestion.text });
          this.form.update((form) => ({ ...form, [FIELD_KEY[field]]: suggestion.text }));
          this.filling.set(null);
        },
        error: () => this.filling.set(null),
      });
  }

  /** After a save: kept text counts as accepted (edited if changed), a cleared box as rejected. */
  private recordFieldDecisions(): void {
    const form = this.form();
    for (const [field, fill] of this.aiFills) {
      const saved = form[FIELD_KEY[field]].trim();
      this.aiStatus.recordDecision(fill.interactionId, saved !== '', saved !== fill.text.trim());
    }
    this.aiFills.clear();
  }

  protected askAi(): void {
    this.asking.set(true);
    this.aiApi.suggestProblemStatement({ id: this.store.requireId() }).subscribe({
      next: ({ interactionId, suggestion }) => {
        this.suggestion.set(createAiDraft(interactionId, suggestion));
        this.suggestedOccurredAt.set(toDate(suggestion.occurredAt));
        this.asking.set(false);
      },
      error: () => this.asking.set(false),
    });
  }

  /** Copies the reviewed suggestion into the form and saves it. */
  protected accept(draft: AiDraft<ProblemStatementSuggestionDto>): void {
    draft.edit.occurredAt = this.suggestedOccurredAt()?.toISOString() ?? null;
    const { edit } = draft;
    this.form.set({
      problemWhat: edit.what,
      problemWhere: edit.where,
      occurredAt: toDate(edit.occurredAt),
      impact: edit.impact,
      peopleAffected: edit.peopleAffected,
      downtimeMinutes: edit.downtimeMinutes,
      problemStatement: edit.problemStatement,
    });
    this.aiStatus.recordDecision(draft.interactionId, true, isEdited(draft));
    this.suggestion.set(null);
    this.save();
  }

  protected discard(draft: AiDraft<ProblemStatementSuggestionDto>): void {
    this.aiStatus.recordDecision(draft.interactionId, false);
    this.suggestion.set(null);
  }
}
