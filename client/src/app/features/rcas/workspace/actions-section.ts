import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Checkbox } from 'primeng/checkbox';
import { DatePicker } from 'primeng/datepicker';
import { Dialog } from 'primeng/dialog';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import { Observable, concat, last } from 'rxjs';
import {
  ActionStatus,
  ActionType,
  AiAssistantService,
  CapaActionDto,
  RcaActionsService,
  RcaDetailDto,
} from '../../../core/api';
import { AiStatusStore } from '../../../core/ai-status.store';
import { CurrentUserStore } from '../../../core/current-user.store';
import { AiButton } from '../../../shared/ai-button';
import { AiDraft, createAiDraft, isEdited } from '../../../shared/ai-draft';
import { AiSuggestionCard } from '../../../shared/ai-suggestion-card';
import { ACTION_STATUS, ACTION_TYPE, lookup, optionsFrom } from '../../../shared/labels';
import { RcaWorkspaceStore } from './rca-workspace.store';
import { FieldHelp } from '../../../shared/field-help';

interface ActionForm {
  id: string | null;
  type: ActionType;
  description: string;
  successCriterion: string;
  ownerId: string | null;
  dueDate: Date | null;
  status: ActionStatus;
}

interface SuggestedAction {
  selected: boolean;
  type: ActionType;
  description: string;
  successCriterion: string;
  ownerId: string;
  dueDate: Date;
  alreadyDone: boolean;
}

/** Step 5: corrective and preventive actions (CAPA) with owner and due date. */
@Component({
  selector: 'app-actions-section',
  imports: [
    FieldHelp,
    DatePipe,
    FormsModule,
    TableModule,
    Button,
    Checkbox,
    DatePicker,
    Dialog,
    Select,
    SelectButton,
    Tag,
    Textarea,
    AiButton,
    AiSuggestionCard,
  ],
  templateUrl: './actions-section.html',
})
export class ActionsSection {
  protected readonly store = inject(RcaWorkspaceStore);
  protected readonly currentUser = inject(CurrentUserStore);
  private readonly actionsApi = inject(RcaActionsService);
  private readonly aiApi = inject(AiAssistantService);
  private readonly aiStatus = inject(AiStatusStore);

  protected readonly lookup = lookup;
  protected readonly corrective = ActionType.Corrective;
  protected readonly preventive = ActionType.Preventive;
  protected readonly typeLabels = ACTION_TYPE;
  protected readonly statusLabels = ACTION_STATUS;
  protected readonly typeOptions = optionsFrom(ACTION_TYPE);
  protected readonly statusOptions = optionsFrom(ACTION_STATUS);

  protected readonly form = signal<ActionForm | null>(null);
  protected readonly asking = signal(false);
  protected readonly suggestion = signal<AiDraft<SuggestedAction[]> | null>(null);

  protected openNew(type: ActionType): void {
    this.form.set({
      id: null,
      type,
      description: '',
      successCriterion: '',
      ownerId: null,
      dueDate: null,
      status: ActionStatus.Open,
    });
  }

  protected openEdit(action: CapaActionDto): void {
    this.form.set({
      id: action.id,
      type: action.type,
      description: action.description,
      successCriterion: action.successCriterion ?? '',
      ownerId: action.owner.id,
      dueDate: new Date(action.dueDate),
      status: action.status,
    });
  }

  protected saveForm(form: ActionForm): void {
    if (!form.ownerId || !form.dueDate) return;
    const body = {
      type: form.type,
      description: form.description.trim(),
      successCriterion: form.successCriterion.trim() || null,
      ownerId: form.ownerId,
      dueDate: form.dueDate.toISOString(),
      status: form.status,
    };
    const id = this.store.requireId();
    const request: Observable<RcaDetailDto> = form.id
      ? this.actionsApi.updateAction({ id, actionId: form.id, updateCapaActionDto: body })
      : this.actionsApi.addAction({ id, createCapaActionDto: body });
    this.store
      .save(request, form.id ? 'Action updated' : 'Action added')
      .subscribe(() => this.form.set(null));
  }

  protected setStatus(action: CapaActionDto, status: ActionStatus): void {
    this.store
      .save(
        this.actionsApi.updateAction({
          id: this.store.requireId(),
          actionId: action.id,
          updateCapaActionDto: { status },
        }),
        'Status updated',
      )
      .subscribe();
  }

  protected remove(action: CapaActionDto): void {
    this.store
      .save(
        this.actionsApi.deleteAction({ id: this.store.requireId(), actionId: action.id }),
        'Action removed',
      )
      .subscribe();
  }

  protected askAi(): void {
    this.asking.set(true);
    this.aiApi.suggestActions({ id: this.store.requireId() }).subscribe({
      next: ({ interactionId, suggestion, sources }) => {
        const actions: SuggestedAction[] = suggestion.map((action) => ({
          selected: true,
          type: action.type,
          description: action.description,
          successCriterion: action.successCriterion,
          ownerId: action.owner.id,
          dueDate: new Date(action.dueDate),
          alreadyDone: action.alreadyDone,
        }));
        this.suggestion.set(createAiDraft(interactionId, actions, sources));
        this.asking.set(false);
      },
      error: () => this.asking.set(false),
    });
  }

  protected accept(draft: AiDraft<SuggestedAction[]>): void {
    const selected = draft.edit.filter((action) => action.selected && action.description.trim());
    if (selected.length === 0) {
      this.discard(draft);
      return;
    }
    const id = this.store.requireId();
    const requests = selected.map((action) =>
      this.actionsApi.addAction({
        id,
        createCapaActionDto: {
          type: action.type,
          description: action.description.trim(),
          successCriterion: action.successCriterion.trim() || null,
          ownerId: action.ownerId,
          dueDate: action.dueDate.toISOString(),
          status: action.alreadyDone ? ActionStatus.Done : ActionStatus.Open,
          // An action already done is recorded as done on its date, not today.
          completedAt: action.alreadyDone ? action.dueDate.toISOString() : undefined,
        },
      }),
    );
    this.store
      .save(concat(...requests).pipe(last()), `${selected.length} actions added`)
      .subscribe();
    this.aiStatus.recordDecision(draft.interactionId, true, isEdited(draft));
    this.suggestion.set(null);
  }

  protected discard(draft: AiDraft<SuggestedAction[]>): void {
    this.aiStatus.recordDecision(draft.interactionId, false);
    this.suggestion.set(null);
  }
}
