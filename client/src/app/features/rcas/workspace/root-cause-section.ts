import { Component, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Select } from 'primeng/select';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import {
  AiAssistantService,
  FailureCodesSuggestionDto,
  FishboneCategory,
  SimilarCaseDto,
} from '../../../core/api';
import { AiStatusStore } from '../../../core/ai-status.store';
import { AiButton } from '../../../shared/ai-button';
import { AiDraft, createAiDraft, isEdited } from '../../../shared/ai-draft';
import { AiSuggestionCard } from '../../../shared/ai-suggestion-card';
import { AI_LEVEL, FISHBONE_CATEGORY, RCA_STATUS, optionsFrom } from '../../../shared/labels';
import { RcaWorkspaceStore } from './rca-workspace.store';

interface RootCauseForm {
  rootCause: string;
  rootCauseCategory: FishboneCategory | null;
  failureModeId: string | null;
  failureMechanismId: string | null;
  failureCauseId: string | null;
}

/** Selected code ids while the user reviews the AI's coding suggestion. */
interface CodeChoice {
  failureModeId: string;
  failureMechanismId: string;
  failureCauseId: string;
}

/** Step 4: confirmed root cause, 6M category and ISO 14224 failure codes. */
@Component({
  selector: 'app-root-cause-section',
  imports: [FormsModule, RouterLink, Button, Select, Tag, Textarea, AiButton, AiSuggestionCard],
  templateUrl: './root-cause-section.html',
})
export class RootCauseSection {
  protected readonly store = inject(RcaWorkspaceStore);
  private readonly aiApi = inject(AiAssistantService);
  private readonly aiStatus = inject(AiStatusStore);

  protected readonly categoryOptions = optionsFrom(FISHBONE_CATEGORY);
  protected readonly levels = AI_LEVEL;
  protected readonly rcaStatus = RCA_STATUS;

  protected readonly form = linkedSignal<RootCauseForm>(() => {
    const rca = this.store.rca();
    return {
      rootCause: rca?.rootCause ?? '',
      rootCauseCategory: rca?.rootCauseCategory ?? null,
      failureModeId: rca?.failureMode?.id ?? null,
      failureMechanismId: rca?.failureMechanism?.id ?? null,
      failureCauseId: rca?.failureCause?.id ?? null,
    };
  });

  protected readonly askingCodes = signal(false);
  protected readonly codeSuggestion = signal<{
    draft: AiDraft<CodeChoice>;
    detail: FailureCodesSuggestionDto;
  } | null>(null);

  protected readonly askingSimilar = signal(false);
  protected readonly similar = signal<{
    interactionId: string | null;
    candidateCount: number;
    cases: SimilarCaseDto[];
  } | null>(null);

  protected save(): void {
    const form = this.form();
    this.store
      .update(
        {
          rootCause: form.rootCause.trim() || null,
          rootCauseCategory: form.rootCauseCategory,
          failureModeId: form.failureModeId,
          failureMechanismId: form.failureMechanismId,
          failureCauseId: form.failureCauseId,
        },
        'Root cause saved',
      )
      .subscribe();
  }

  protected askCodes(): void {
    this.askingCodes.set(true);
    this.aiApi.suggestFailureCodes({ id: this.store.requireId() }).subscribe({
      next: ({ interactionId, suggestion }) => {
        const choice: CodeChoice = {
          failureModeId: suggestion.failureMode.code.id,
          failureMechanismId: suggestion.failureMechanism.code.id,
          failureCauseId: suggestion.failureCause.code.id,
        };
        this.codeSuggestion.set({
          draft: createAiDraft(interactionId, choice),
          detail: suggestion,
        });
        this.askingCodes.set(false);
      },
      error: () => this.askingCodes.set(false),
    });
  }

  protected acceptCodes(draft: AiDraft<CodeChoice>): void {
    this.form.update((form) => ({ ...form, ...draft.edit }));
    this.aiStatus.recordDecision(draft.interactionId, true, isEdited(draft));
    this.codeSuggestion.set(null);
    this.save();
  }

  protected discardCodes(draft: AiDraft<CodeChoice>): void {
    this.aiStatus.recordDecision(draft.interactionId, false);
    this.codeSuggestion.set(null);
  }

  protected findSimilar(): void {
    this.askingSimilar.set(true);
    this.aiApi.findSimilarCases({ id: this.store.requireId() }).subscribe({
      next: ({ interactionId, candidateCount, suggestion }) => {
        this.similar.set({ interactionId, candidateCount, cases: suggestion });
        this.askingSimilar.set(false);
      },
      error: () => this.askingSimilar.set(false),
    });
  }

  /** Similar cases are information only; closing the panel records whether they helped. */
  protected closeSimilar(useful: boolean): void {
    const similar = this.similar();
    this.aiStatus.recordDecision(similar?.interactionId ?? null, useful);
    this.similar.set(null);
  }
}
