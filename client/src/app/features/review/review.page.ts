import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { ProgressBar } from 'primeng/progressbar';
import { Skeleton } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import {
  AiAssistantService,
  QualityCheckSuggestionDto,
  RcaDetailDto,
  RcaStatus,
  RcaWorkflowService,
  RcasService,
  ReviewDecision,
} from '../../core/api';
import { AiStatusStore } from '../../core/ai-status.store';
import { CurrentUserStore } from '../../core/current-user.store';
import { injectAttachmentUrl } from '../../shared/attachments';
import { AiButton } from '../../shared/ai-button';
import { formatFaultTree } from '../../shared/fault-tree-text';
import {
  ACTION_STATUS,
  ACTION_TYPE,
  FISHBONE_CATEGORY,
  QUALITY_CRITERION,
  QUALITY_RESULT,
  RCA_METHOD,
  RCA_STATUS,
  lookup,
} from '../../shared/labels';
import { FieldHelp } from '../../shared/field-help';

/**
 * Independent review: the full RCA read-only, an AI quality check on the
 * reasoning model, then approve or send back with comments.
 */
@Component({
  selector: 'app-review-page',
  imports: [
    FieldHelp,
    DatePipe,
    FormsModule,
    RouterLink,
    Button,
    Card,
    Message,
    ProgressBar,
    Skeleton,
    TableModule,
    Tag,
    Textarea,
    AiButton,
  ],
  templateUrl: './review.page.html',
})
export class ReviewPage implements OnInit {
  private readonly rcasApi = inject(RcasService);
  private readonly workflowApi = inject(RcaWorkflowService);
  private readonly aiApi = inject(AiAssistantService);
  private readonly aiStatus = inject(AiStatusStore);
  private readonly router = inject(Router);
  protected readonly currentUser = inject(CurrentUserStore);
  protected readonly attachmentUrl = injectAttachmentUrl();

  /** Route parameter */
  readonly id = input.required<string>();

  protected readonly lookup = lookup;
  protected readonly statusLabels = RCA_STATUS;
  protected readonly methodLabels = RCA_METHOD;
  protected readonly categoryLabels = FISHBONE_CATEGORY;
  protected readonly actionTypes = ACTION_TYPE;
  protected readonly actionStatuses = ACTION_STATUS;
  protected readonly criteria = QUALITY_CRITERION;
  protected readonly results = QUALITY_RESULT;
  /** Tailwind indentation per fault tree depth */
  private readonly indent = ['pl-0', 'pl-6', 'pl-12', 'pl-18', 'pl-24'];

  protected readonly rca = signal<RcaDetailDto | null>(null);
  protected readonly checking = signal(false);
  protected readonly quality = signal<{
    interactionId: string;
    result: QualityCheckSuggestionDto;
  } | null>(null);
  protected readonly comments = signal('');
  protected readonly deciding = signal(false);

  protected readonly faultTreeText = computed(() => {
    const rca = this.rca();
    return rca ? formatFaultTree(rca.faultTreeNodes) : [];
  });
  protected readonly canDecide = computed(() => {
    const rca = this.rca();
    const user = this.currentUser.user();
    return (
      rca?.status === RcaStatus.InReview &&
      this.currentUser.canReview() &&
      user !== null &&
      user.id !== rca.owner.id
    );
  });
  protected readonly decisionHint = computed(() => {
    const rca = this.rca();
    if (!rca || rca.status !== RcaStatus.InReview) return 'This RCA is not waiting for review.';
    if (!this.currentUser.canReview()) return 'Only reviewers and managers can approve.';
    if (this.currentUser.user()?.id === rca.owner.id)
      return 'The owner cannot review their own RCA.';
    return '';
  });

  protected indentFor(depth: number): string {
    return this.indent[Math.min(depth, this.indent.length - 1)];
  }

  ngOnInit(): void {
    this.rcasApi.getRca({ id: this.id() }).subscribe({
      next: (rca) => this.rca.set(rca),
      error: () => undefined,
    });
  }

  protected runQualityCheck(): void {
    this.checking.set(true);
    this.aiApi.runQualityCheck({ id: this.id() }).subscribe({
      next: ({ interactionId, suggestion }) => {
        this.quality.set({ interactionId, result: suggestion });
        this.checking.set(false);
      },
      error: () => this.checking.set(false),
    });
  }

  /** Copies the AI's improvement suggestions into the reviewer's comments. */
  protected useSuggestions(): void {
    const quality = this.quality();
    if (!quality) return;
    const text = quality.result.suggestions.map((suggestion) => `- ${suggestion}`).join('\n');
    this.comments.update((current) => (current ? `${current}\n${text}` : text));
  }

  protected decide(approve: boolean): void {
    this.deciding.set(true);
    const quality = this.quality();
    this.workflowApi
      .reviewRca({
        id: this.id(),
        createReviewDto: {
          reviewerId: this.currentUser.requireUserId(),
          decision: approve ? ReviewDecision.Approved : ReviewDecision.ChangesRequested,
          comments: this.comments().trim() || undefined,
        },
      })
      .subscribe({
        next: () => {
          // The quality check counts as used when the reviewer decides with it in view.
          this.aiStatus.recordDecision(quality?.interactionId ?? null, true);
          void this.router.navigate(['/review']);
        },
        error: () => this.deciding.set(false),
      });
  }
}
