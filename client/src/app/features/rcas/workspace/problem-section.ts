import { Component, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { AiAssistantService, ProblemStatementSuggestionDto } from '../../../core/api';
import { AiStatusStore } from '../../../core/ai-status.store';
import { AiButton } from '../../../shared/ai-button';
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

  protected save(): void {
    const form = this.form();
    this.store
      .update({
        problemWhat: form.problemWhat || null,
        problemWhere: form.problemWhere || null,
        occurredAt: form.occurredAt?.toISOString() ?? null,
        impact: form.impact || null,
        peopleAffected: form.peopleAffected,
        downtimeMinutes: form.downtimeMinutes,
        problemStatement: form.problemStatement || null,
      })
      .subscribe();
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
