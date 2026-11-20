import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { DatePicker } from 'primeng/datepicker';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { AiAssistantService, ManagerSummarySuggestionDto, RcaStatus } from '../../../core/api';
import { AiStatusStore } from '../../../core/ai-status.store';
import { AiButton } from '../../../shared/ai-button';
import { AiDraft, createAiDraft, isEdited, toDate } from '../../../shared/ai-draft';
import { AiSuggestionCard } from '../../../shared/ai-suggestion-card';
import { RcaWorkspaceStore } from './rca-workspace.store';
import { FieldHelp } from '../../../shared/field-help';

interface VerificationForm {
  verificationCriteria: string;
  verifyBy: Date | null;
  verifiedAt: Date | null;
  verificationResult: string;
}

/** Step 6: verification of effectiveness and a summary for managers. */
@Component({
  selector: 'app-verification-section',
  imports: [
    FieldHelp,
    FormsModule,
    Button,
    DatePicker,
    InputText,
    Textarea,
    AiButton,
    AiSuggestionCard,
  ],
  templateUrl: './verification-section.html',
})
export class VerificationSection {
  protected readonly store = inject(RcaWorkspaceStore);
  private readonly aiApi = inject(AiAssistantService);
  private readonly aiStatus = inject(AiStatusStore);

  /**
   * The result is what the check found, so it can only be recorded once the RCA
   * is approved and its actions have had time to work. The server enforces the same.
   */
  protected readonly resultEditable = computed(
    () => this.store.rca()?.status === RcaStatus.Approved,
  );
  protected readonly verificationEditable = computed(
    () => this.store.editable() || this.resultEditable(),
  );
  protected readonly summaryEditable = computed(
    () => this.store.rca()?.status !== RcaStatus.Closed,
  );

  protected readonly form = linkedSignal<VerificationForm>(() => {
    const rca = this.store.rca();
    return {
      verificationCriteria: rca?.verificationCriteria ?? '',
      verifyBy: toDate(rca?.verifyBy),
      verifiedAt: toDate(rca?.verifiedAt),
      verificationResult: rca?.verificationResult ?? '',
    };
  });
  protected readonly summary = linkedSignal(() => this.store.rca()?.managerSummary ?? '');

  protected readonly asking = signal(false);
  protected readonly suggestion = signal<AiDraft<ManagerSummarySuggestionDto> | null>(null);

  protected saveVerification(): void {
    const form = this.form();
    // Send only the fields this status allows: the plan while drafting, the result after approval.
    const patch = this.resultEditable()
      ? {
          verifiedAt: form.verifiedAt?.toISOString() ?? null,
          verificationResult: form.verificationResult.trim() || null,
        }
      : {
          verificationCriteria: form.verificationCriteria.trim() || null,
          verifyBy: form.verifyBy?.toISOString() ?? null,
        };
    this.store.update(patch, 'Verification saved').subscribe();
  }

  protected saveSummary(): void {
    this.store
      .update({ managerSummary: this.summary().trim() || null }, 'Summary saved')
      .subscribe();
  }

  protected askAi(): void {
    this.asking.set(true);
    this.aiApi.suggestManagerSummary({ id: this.store.requireId() }).subscribe({
      next: ({ interactionId, suggestion }) => {
        this.suggestion.set(createAiDraft(interactionId, suggestion));
        this.asking.set(false);
      },
      error: () => this.asking.set(false),
    });
  }

  protected accept(draft: AiDraft<ManagerSummarySuggestionDto>): void {
    this.summary.set(`${draft.edit.headline}\n\n${draft.edit.summary}`);
    this.aiStatus.recordDecision(draft.interactionId, true, isEdited(draft));
    this.suggestion.set(null);
    this.saveSummary();
  }

  protected discard(draft: AiDraft<ManagerSummarySuggestionDto>): void {
    this.aiStatus.recordDecision(draft.interactionId, false);
    this.suggestion.set(null);
  }
}
