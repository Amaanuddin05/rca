import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Message } from 'primeng/message';
import { SelectButton } from 'primeng/selectbutton';
import { Tag } from 'primeng/tag';
import {
  AiAssistantService,
  MethodRecommendationSuggestionDto,
  RcaMethod,
} from '../../../core/api';
import { AiStatusStore } from '../../../core/ai-status.store';
import { AiButton } from '../../../shared/ai-button';
import { AiDraft, createAiDraft } from '../../../shared/ai-draft';
import { AiSuggestionCard } from '../../../shared/ai-suggestion-card';
import { AI_LEVEL, RCA_METHOD, optionsFrom } from '../../../shared/labels';
import { FaultTreeSection } from './fault-tree-section';
import { FishboneSection } from './fishbone-section';
import { FiveWhysSection } from './five-whys-section';
import { RcaWorkspaceStore } from './rca-workspace.store';

/** Step 3: analyse causes with the chosen method. */
@Component({
  selector: 'app-analysis-section',
  imports: [
    FormsModule,
    SelectButton,
    Tag,
    Message,
    AiButton,
    AiSuggestionCard,
    FiveWhysSection,
    FishboneSection,
    FaultTreeSection,
  ],
  template: `
    <div class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="m-0 text-lg font-semibold">Cause analysis</h2>
          <p class="m-0 text-sm text-muted-color">
            Use one method. 5 Whys for a single failure chain, fishbone when several factors may
            contribute, fault tree for safety-critical or redundant systems.
          </p>
        </div>
        @if (store.editable()) {
          <app-ai-button label="Recommend a method" [loading]="asking()" (ask)="askAi()" />
        }
      </div>

      @if (suggestion(); as draft) {
        @let keepsMethod = draft.edit.method === store.rca()?.method;
        <app-ai-suggestion-card
          heading="Method recommendation"
          [acceptLabel]="keepsMethod ? 'OK' : 'Use ' + methods[draft.edit.method]"
          [showDiscard]="!keepsMethod"
          (accept)="accept(draft)"
          (discard)="discard(draft)"
        >
          <div class="flex flex-col gap-2">
            @if (keepsMethod) {
              <p-message severity="success" icon="pi pi-check-circle">
                {{ methods[draft.edit.method] }} fits this case, keep going.
              </p-message>
            }
            <div class="flex flex-wrap items-center gap-2">
              <p-selectbutton
                [options]="methodOptions"
                optionLabel="label"
                optionValue="value"
                [(ngModel)]="draft.edit.method"
                ariaLabel="Method"
              />
              <p-tag
                [value]="'Complexity ' + draft.original.complexity.toLowerCase()"
                [severity]="levels[draft.original.complexity]"
              />
            </div>
            <p class="m-0">{{ draft.original.reason }}</p>
            @if (draft.original.escalationNote) {
              <p-message severity="warn" icon="pi pi-users">{{
                draft.original.escalationNote
              }}</p-message>
            }
          </div>
        </app-ai-suggestion-card>
      }

      @if (store.rca(); as rca) {
        <div class="flex flex-wrap items-center gap-3">
          <span id="method-label" class="text-sm font-medium">Method (pick one):</span>
          <p-selectbutton
            [options]="methodOptions"
            optionLabel="label"
            optionValue="value"
            [ngModel]="rca.method"
            (ngModelChange)="setMethod($event)"
            [disabled]="!store.editable()"
            [allowEmpty]="false"
            ariaLabelledBy="method-label"
          />
          @if (store.editable()) {
            <small class="text-muted-color">Switching keeps the work done in each method.</small>
          }
        </div>
        @switch (rca.method) {
          @case ('FIVE_WHYS') {
            <app-five-whys-section />
          }
          @case ('FISHBONE') {
            <app-fishbone-section />
          }
          @case ('FAULT_TREE') {
            <app-fault-tree-section />
          }
        }
      }
    </div>
  `,
})
export class AnalysisSection {
  protected readonly store = inject(RcaWorkspaceStore);
  private readonly aiApi = inject(AiAssistantService);
  private readonly aiStatus = inject(AiStatusStore);

  protected readonly methods = RCA_METHOD;
  protected readonly methodOptions = optionsFrom(RCA_METHOD);
  protected readonly levels = AI_LEVEL;
  protected readonly asking = signal(false);
  protected readonly suggestion = signal<AiDraft<MethodRecommendationSuggestionDto> | null>(null);

  protected setMethod(method: RcaMethod): void {
    this.store.update({ method }, 'Method changed').subscribe();
  }

  protected askAi(): void {
    this.asking.set(true);
    this.aiApi.suggestMethod({ id: this.store.requireId() }).subscribe({
      next: ({ interactionId, suggestion }) => {
        this.suggestion.set(createAiDraft(interactionId, suggestion));
        this.asking.set(false);
      },
      error: () => this.asking.set(false),
    });
  }

  protected accept(draft: AiDraft<MethodRecommendationSuggestionDto>): void {
    this.aiStatus.recordDecision(
      draft.interactionId,
      true,
      draft.edit.method !== draft.original.method,
    );
    this.suggestion.set(null);
    // Saving the same method again would only show a misleading "Method changed".
    if (draft.edit.method !== this.store.rca()?.method) {
      this.setMethod(draft.edit.method);
    }
  }

  protected discard(draft: AiDraft<MethodRecommendationSuggestionDto>): void {
    this.aiStatus.recordDecision(draft.interactionId, false);
    this.suggestion.set(null);
  }
}
