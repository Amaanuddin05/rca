import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Card } from 'primeng/card';
import { Message } from 'primeng/message';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';
import { Textarea } from 'primeng/textarea';
import {
  RcaDetailDto,
  RcaStatus,
  RcaWorkflowService,
  RcasService,
  ReviewDecision,
  SavedQualityCheckDto,
} from '../../core/api';
import { AiStatusStore } from '../../core/ai-status.store';
import { CurrentUserStore } from '../../core/current-user.store';
import { FieldHelp } from '../../shared/field-help';
import { RCA_METHOD, RCA_STATUS } from '../../shared/labels';
import { QualityCheckPanel } from '../../shared/quality-check-panel';
import { RcaReportView } from '../../shared/rca-report-view';

/** Navigation state the report page passes when the reviewer copies AI suggestions */
export interface ReviewNavigationState {
  comments?: string;
}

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
    Skeleton,
    Tag,
    Textarea,
    QualityCheckPanel,
    RcaReportView,
  ],
  templateUrl: './review.page.html',
})
export class ReviewPage implements OnInit {
  private readonly rcasApi = inject(RcasService);
  private readonly workflowApi = inject(RcaWorkflowService);
  private readonly aiStatus = inject(AiStatusStore);
  private readonly router = inject(Router);
  protected readonly currentUser = inject(CurrentUserStore);

  /** Route parameter */
  readonly id = input.required<string>();

  protected readonly statusLabels = RCA_STATUS;
  protected readonly methodLabels = RCA_METHOD;

  protected readonly rca = signal<RcaDetailDto | null>(null);
  protected readonly quality = signal<SavedQualityCheckDto | null>(null);
  protected readonly comments = signal(
    (this.router.currentNavigation()?.extras.state as ReviewNavigationState | undefined)
      ?.comments ?? '',
  );
  /** Quality check run on this visit; its decision is logged with the review */
  protected readonly ranCheckId = signal<string | null>(null);
  protected readonly deciding = signal(false);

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

  ngOnInit(): void {
    this.rcasApi.getRca({ id: this.id() }).subscribe({
      next: (rca) => this.rca.set(rca),
      error: () => undefined,
    });
  }

  /** Adds the AI's fixes to the reviewer's comments. */
  protected appendComments(text: string): void {
    this.comments.update((current) => (current ? `${current}\n${text}` : text));
  }

  protected decide(approve: boolean): void {
    this.deciding.set(true);
    const ranCheckId = this.ranCheckId();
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
          this.aiStatus.recordDecision(ranCheckId, true);
          void this.router.navigate(['/review']);
        },
        error: () => this.deciding.set(false),
      });
  }
}
