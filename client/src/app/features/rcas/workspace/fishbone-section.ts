import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { Dialog } from 'primeng/dialog';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { concat, last } from 'rxjs';
import {
  AiAssistantService,
  FishboneCategory,
  FishboneCauseDto,
  FishboneCauseSuggestionDto,
  RcaAnalysisService,
} from '../../../core/api';
import { AiStatusStore } from '../../../core/ai-status.store';
import { AiButton } from '../../../shared/ai-button';
import { AiDraft, createAiDraft, isEdited } from '../../../shared/ai-draft';
import { AiSuggestionCard } from '../../../shared/ai-suggestion-card';
import { AI_LEVEL, FISHBONE_CATEGORY } from '../../../shared/labels';
import { FishboneCategoryCard } from './fishbone-category-card';
import { RcaWorkspaceStore } from './rca-workspace.store';
import { FieldHelp } from '../../../shared/field-help';

type SelectableSuggestion = FishboneCauseSuggestionDto & { selected: boolean };

const TOP_ROW = [FishboneCategory.Man, FishboneCategory.Machine, FishboneCategory.Method];
const BOTTOM_ROW = [
  FishboneCategory.Material,
  FishboneCategory.Measurement,
  FishboneCategory.Environment,
];

/** Ishikawa diagram with the 6M categories. */
@Component({
  selector: 'app-fishbone-section',
  imports: [
    FieldHelp,
    FormsModule,
    Button,
    Checkbox,
    Dialog,
    Tag,
    Textarea,
    AiButton,
    AiSuggestionCard,
    FishboneCategoryCard,
  ],
  templateUrl: './fishbone-section.html',
})
export class FishboneSection {
  protected readonly store = inject(RcaWorkspaceStore);
  private readonly analysisApi = inject(RcaAnalysisService);
  private readonly aiApi = inject(AiAssistantService);
  private readonly aiStatus = inject(AiStatusStore);

  protected readonly categories = FISHBONE_CATEGORY;
  protected readonly levels = AI_LEVEL;
  protected readonly topRow = TOP_ROW;
  protected readonly bottomRow = BOTTOM_ROW;

  protected readonly causesByCategory = computed(() => {
    const causes = this.store.rca()?.fishboneCauses ?? [];
    const grouped = {} as Record<FishboneCategory, FishboneCauseDto[]>;
    for (const category of [...TOP_ROW, ...BOTTOM_ROW]) {
      grouped[category] = causes.filter((cause) => cause.category === category);
    }
    return grouped;
  });

  protected readonly dialogCategory = signal<FishboneCategory | null>(null);
  protected newDescription = '';
  protected newEvidence = '';

  protected readonly asking = signal(false);
  protected readonly suggestion = signal<AiDraft<SelectableSuggestion[]> | null>(null);

  protected openAdd(category: FishboneCategory): void {
    this.newDescription = '';
    this.newEvidence = '';
    this.dialogCategory.set(category);
  }

  protected add(): void {
    const category = this.dialogCategory();
    if (!category) return;
    this.store
      .save(
        this.analysisApi.addFishboneCause({
          id: this.store.requireId(),
          createFishboneCauseDto: {
            category,
            description: this.newDescription.trim(),
            evidence: this.newEvidence.trim() || null,
          },
        }),
        'Cause added',
      )
      .subscribe(() => this.dialogCategory.set(null));
  }

  protected toggleRootCause(cause: FishboneCauseDto, isRootCause: boolean): void {
    this.store
      .save(
        this.analysisApi.updateFishboneCause({
          id: this.store.requireId(),
          causeId: cause.id,
          updateFishboneCauseDto: { isRootCause },
        }),
        isRootCause ? 'Marked as root cause' : 'Root cause mark removed',
      )
      .subscribe();
  }

  protected remove(cause: FishboneCauseDto): void {
    this.store
      .save(
        this.analysisApi.deleteFishboneCause({ id: this.store.requireId(), causeId: cause.id }),
        'Cause removed',
      )
      .subscribe();
  }

  protected askAi(): void {
    this.asking.set(true);
    this.aiApi.suggestFishboneCauses({ id: this.store.requireId() }).subscribe({
      next: ({ interactionId, suggestion, sources }) => {
        const selectable = suggestion.map((cause) => ({
          ...cause,
          selected: cause.likelihood !== 'LOW',
        }));
        this.suggestion.set(createAiDraft(interactionId, selectable, sources));
        this.asking.set(false);
      },
      error: () => this.asking.set(false),
    });
  }

  /** Adds the selected (and possibly edited) causes one after another. */
  protected accept(draft: AiDraft<SelectableSuggestion[]>): void {
    const selected = draft.edit.filter((cause) => cause.selected && cause.description.trim());
    if (selected.length === 0) {
      this.discard(draft);
      return;
    }
    const id = this.store.requireId();
    const requests = selected.map((cause) =>
      this.analysisApi.addFishboneCause({
        id,
        createFishboneCauseDto: {
          category: cause.category,
          description: cause.description.trim(),
          evidence: `To check: ${cause.evidenceToCheck}`,
        },
      }),
    );
    this.store
      .save(concat(...requests).pipe(last()), `${selected.length} causes added`)
      .subscribe();
    this.aiStatus.recordDecision(draft.interactionId, true, isEdited(draft));
    this.suggestion.set(null);
  }

  protected discard(draft: AiDraft<SelectableSuggestion[]>): void {
    this.aiStatus.recordDecision(draft.interactionId, false);
    this.suggestion.set(null);
  }
}
