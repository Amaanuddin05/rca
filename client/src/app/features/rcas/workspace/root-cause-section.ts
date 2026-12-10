import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Select } from 'primeng/select';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import {
  AiAssistantService,
  AiSourceDto,
  FailureCodeDto,
  FailureCodesSuggestionDto,
  FishboneCategory,
  SimilarCaseDto,
} from '../../../core/api';
import { AiStatusStore } from '../../../core/ai-status.store';
import { AiButton } from '../../../shared/ai-button';
import { AiDraft, createAiDraft, isEdited } from '../../../shared/ai-draft';
import { AiSources } from '../../../shared/ai-sources';
import { AiSuggestionCard } from '../../../shared/ai-suggestion-card';
import { AI_LEVEL, FISHBONE_CATEGORY, RCA_STATUS, optionsFrom } from '../../../shared/labels';
import { RcaWorkspaceStore } from './rca-workspace.store';
import { rootCauseFromAnalysis } from './root-cause-prefill';
import { FieldHelp, FieldHelpTopic } from '../../../shared/field-help';

interface RootCauseForm {
  rootCause: string;
  rootCauseCategory: FishboneCategory | null;
  failureModeId: string | null;
  failureMechanismId: string | null;
  failureCauseId: string | null;
}

/** Category and code ids while the user reviews the AI's coding suggestion. */
interface CodeChoice {
  rootCauseCategory: FishboneCategory;
  failureModeId: string;
  failureMechanismId: string;
  failureCauseId: string;
}

type CodeKey = 'failureModeId' | 'failureMechanismId' | 'failureCauseId';

/** One ISO 14224 code field: where it is stored and where the AI's reason is */
interface CodeField {
  key: CodeKey;
  reasonKey: 'failureMode' | 'failureMechanism' | 'failureCause';
  label: string;
  hint: string;
  options: FailureCodeDto[];
  help: FieldHelpTopic;
}

/** Step 4: confirmed root cause, 6M category and ISO 14224 failure codes. */
@Component({
  selector: 'app-root-cause-section',
  imports: [
    FieldHelp,
    NgTemplateOutlet,
    FormsModule,
    RouterLink,
    Button,
    Message,
    Select,
    Tag,
    Textarea,
    AiButton,
    AiSuggestionCard,
    AiSources,
  ],
  templateUrl: './root-cause-section.html',
})
export class RootCauseSection {
  protected readonly store = inject(RcaWorkspaceStore);
  private readonly aiApi = inject(AiAssistantService);
  private readonly aiStatus = inject(AiStatusStore);

  protected readonly categoryOptions = optionsFrom(FISHBONE_CATEGORY);
  protected readonly categories = FISHBONE_CATEGORY;

  /** Root cause offered from the analysis while none has been saved yet */
  protected readonly prefill = computed(() => {
    const rca = this.store.rca();
    if (!rca || !this.store.editable() || rca.rootCause?.trim()) return null;
    return rootCauseFromAnalysis(rca);
  });

  /** Fishbone root causes in more than one 6M category: the user picks the main one */
  protected readonly contributingCategories = computed(() => {
    const rca = this.store.rca();
    const categories = rca ? (rootCauseFromAnalysis(rca)?.categories ?? []) : [];
    return categories.length > 1 ? categories : [];
  });

  protected readonly codeFields = computed<CodeField[]>(() => {
    const codes = this.store.codesByType();
    return [
      {
        key: 'failureModeId',
        reasonKey: 'failureMode',
        label: 'Failure mode',
        hint: 'How the failure showed',
        options: codes.modes,
        help: 'failureMode',
      },
      {
        key: 'failureMechanismId',
        reasonKey: 'failureMechanism',
        label: 'Failure mechanism',
        hint: 'What physically happened',
        options: codes.mechanisms,
        help: 'failureMechanism',
      },
      {
        key: 'failureCauseId',
        reasonKey: 'failureCause',
        label: 'Failure cause',
        hint: 'Why it was allowed to happen',
        options: codes.causes,
        help: 'failureCause',
      },
    ];
  });
  protected readonly levels = AI_LEVEL;
  protected readonly rcaStatus = RCA_STATUS;

  protected readonly form = linkedSignal<RootCauseForm>(() => {
    const rca = this.store.rca();
    const prefill = this.prefill();
    return {
      // prefill is only set while no root cause has been saved
      rootCause: prefill?.rootCause ?? rca?.rootCause ?? '',
      rootCauseCategory: rca?.rootCauseCategory ?? prefill?.category ?? null,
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
    /** Other records Claude relied on, beyond the cases listed */
    otherSources: AiSourceDto[];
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
          rootCauseCategory: suggestion.rootCauseCategory.category,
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
      next: ({ interactionId, candidateCount, suggestion, sources }) => {
        const listed = new Set(suggestion.map((item) => item.rcaId));
        this.similar.set({
          interactionId,
          candidateCount,
          cases: suggestion,
          otherSources: sources.filter((source) => !listed.has(source.id)),
        });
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
