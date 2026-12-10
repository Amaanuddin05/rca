import { Component, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import {
  AiAssistantService,
  NextWhySuggestionDto,
  RcaAnalysisService,
  WhyStepInputDto,
} from '../../../core/api';
import { AiStatusStore } from '../../../core/ai-status.store';
import { AiButton } from '../../../shared/ai-button';
import { AiDraft, createAiDraft, isEdited } from '../../../shared/ai-draft';
import { AiSuggestionCard } from '../../../shared/ai-suggestion-card';
import { RcaWorkspaceStore } from './rca-workspace.store';
import { FieldHelp } from '../../../shared/field-help';

interface EditableWhy {
  question: string;
  answer: string;
  evidence: string;
}

/** 5 Whys: ask why until a fixable process cause is reached. */
@Component({
  selector: 'app-five-whys-section',
  imports: [
    FieldHelp,
    FormsModule,
    Button,
    InputText,
    Textarea,
    Tag,
    Message,
    AiButton,
    AiSuggestionCard,
  ],
  templateUrl: './five-whys-section.html',
})
export class FiveWhysSection {
  protected readonly store = inject(RcaWorkspaceStore);
  private readonly analysisApi = inject(RcaAnalysisService);
  private readonly aiApi = inject(AiAssistantService);
  private readonly aiStatus = inject(AiStatusStore);

  /** Local editable copy of the chain; reset whenever the saved RCA changes. */
  protected readonly steps = linkedSignal<EditableWhy[]>(() =>
    (this.store.rca()?.whySteps ?? []).map((step) => ({
      question: step.question,
      answer: step.answer,
      evidence: step.evidence ?? '',
    })),
  );
  protected readonly dirty = signal(false);
  protected readonly asking = signal(false);
  protected readonly suggestion = signal<AiDraft<NextWhySuggestionDto> | null>(null);

  protected addStep(): void {
    const previous = this.steps().at(-1);
    const question = previous?.answer
      ? `Why ${lowerFirst(previous.answer.replace(/\.$/, ''))}?`
      : 'Why did it happen?';
    this.steps.update((steps) => [...steps, { question, answer: '', evidence: '' }]);
    this.dirty.set(true);
  }

  protected removeStep(index: number): void {
    this.steps.update((steps) => steps.filter((_, position) => position !== index));
    this.dirty.set(true);
  }

  protected save(): void {
    const steps: WhyStepInputDto[] = this.steps()
      .filter((step) => step.question.trim())
      .map((step) => ({
        question: step.question.trim(),
        answer: step.answer.trim(),
        evidence: step.evidence.trim() || null,
      }));
    this.store
      .save(
        this.analysisApi.replaceWhySteps({
          id: this.store.requireId(),
          replaceWhyStepsDto: { steps },
        }),
        '5 Whys saved',
      )
      .subscribe(() => this.dirty.set(false));
  }

  protected askAi(): void {
    this.asking.set(true);
    this.aiApi.suggestNextWhy({ id: this.store.requireId() }).subscribe({
      next: ({ interactionId, suggestion, sources }) => {
        this.suggestion.set(createAiDraft(interactionId, suggestion, sources));
        this.asking.set(false);
      },
      error: () => this.asking.set(false),
    });
  }

  protected accept(draft: AiDraft<NextWhySuggestionDto>): void {
    this.steps.update((steps) => [
      ...steps,
      {
        question: draft.edit.question,
        answer: draft.edit.answerHypothesis,
        evidence: draft.edit.evidenceToCheck,
      },
    ]);
    this.aiStatus.recordDecision(draft.interactionId, true, isEdited(draft));
    this.suggestion.set(null);
    this.save();
  }

  protected discard(draft: AiDraft<NextWhySuggestionDto>): void {
    this.aiStatus.recordDecision(draft.interactionId, false);
    this.suggestion.set(null);
  }
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
